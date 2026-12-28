import { mp4Address, mp4FromNetworkEntry, webAddress } from "./media.js";

const pageTimeout = 20000;
const pollDelay = 500;
const responseGrace = 1500;

function samePage(left, right) {
  if (!URL.canParse(left) || !URL.canParse(right)) return false;
  const a = new URL(left);
  const b = new URL(right);
  return a.origin === b.origin && a.search === b.search &&
    a.pathname.replace(/\/$/, "") === b.pathname.replace(/\/$/, "");
}

export function batchPermissions(origin, extraHosts, hosterOrigins) {
  const frameOrigins = [...new Set([origin, ...hosterOrigins])];
  const patterns = frameOrigins.map((address) => {
    const { protocol, hostname } = new URL(address);
    return `${protocol}//${hostname}/*`;
  });
  for (const host of extraHosts.trim().toLowerCase().split(/[\s,]+/).filter(Boolean)) {
    if (!/^(?:\*\.)?[a-z\d](?:[a-z\d-]*[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]*[a-z\d])?)*$/.test(host)) {
      throw new Error(`Enter just the media hostname, such as cdn.example.com. Check ${host}.`);
    }
    patterns.push(`https://${host}/*`);
  }
  return { frameOrigins, origins: [...new Set(patterns)], permissions: ["webRequest"] };
}

// This function runs in Firefox's isolated script world for the player tab.
export function inspectPlayer(allowedOrigins) {
  if (!allowedOrigins.includes(location.origin)) return null;
  const visibleArea = (node) => {
    const bounds = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return style.display !== "none" && style.visibility !== "hidden" ? bounds.width * bounds.height : 0;
  };

  const players = [...document.querySelectorAll("video")];
  const video = players.sort((left, right) => visibleArea(right) - visibleArea(left))[0];
  const state = globalThis.linkListBatchPlayback ??= {
    attempted: new WeakMap(), clicked: false, blocked: false,
  };

  const current = video ? video.currentSrc || video.getAttribute("src") || "" : "";
  if (video?.paused && state.attempted.get(video) !== current) {
    state.attempted.set(video, current);
    video.muted = true;
    void video.play().catch((error) => {
      if (error.name === "NotAllowedError") state.blocked = true;
    });
  }
  if (!state.clicked && (!video || !current)) {
    const selector = [
      ".vjs-big-play-button", ".jw-display-icon-container .jw-icon-display",
      ".plyr__control--overlaid", ".mejs__overlay-button", ".fp-play",
      ".kt-player [aria-label='Play' i]",
    ].join(", ");
    const play = [...document.querySelectorAll(selector)].find((node) => {
      const href = node.closest("a[href]")?.getAttribute("href");
      return (!href || href === "#") && !node.disabled && visibleArea(node) > 0;
    });
    if (play) {
      state.clicked = true;
      play.click();
    }
  }

  const sources = video ? [
    { address: video.currentSrc },
    { address: video.getAttribute("src"), type: video.getAttribute("type") },
    ...[...video.querySelectorAll("source[src]")].map((source) => ({
      address: source.getAttribute("src"), type: source.getAttribute("type"),
    })),
  ] : [];
  return { address: location.href, base: document.baseURI, sources, blocked: state.blocked };
}

export function createBatchPlayer({ addon, sourceId, origins, frameOrigins, signal }) {
  let tabId;
  let job;
  const requests = addon.webRequest.onHeadersReceived;

  function onHeaders(details) {
    if (!job || details.tabId !== tabId) return;
    if (details.type === "main_frame" && [401, 403, 429].includes(details.statusCode) &&
        samePage(details.url, job.address)) {
      job.denied = details.statusCode;
    }
    const address = mp4FromNetworkEntry({
      request: { url: details.url, method: details.method },
      response: { status: details.statusCode, headers: details.responseHeaders },
    });
    if (!address) return;
    const documentAddress = details.documentUrl || details.originUrl;
    if (documentAddress) {
      job.responses.set(address, { documentAddress, frameId: details.frameId });
    }
  }

  async function read(address) {
    if (signal.aborted) return { stopped: true };
    try {
      const firstPage = tabId === undefined;
      if (firstPage) {
        const tab = await addon.tabs.duplicate(sourceId, { active: false });
        tabId = tab.id;
        requests.addListener(onHeaders, { urls: origins, tabId }, ["responseHeaders"]);
        await addon.tabs.update(tabId, { muted: true });
      }
      if (signal.aborted) return { stopped: true };

      job = { address, responses: new Map(), denied: 0 };
      await addon.tabs.update(tabId, firstPage ? { url: address, active: true } : { url: address });
      const deadline = Date.now() + pageTimeout;
      let sourceFoundAt;
      let sources = [];
      let playbackBlocked = false;

      while (!signal.aborted && Date.now() < deadline) {
        if (job.denied) return { error: `HTTP ${job.denied}`, stop: true };
        const tab = await addon.tabs.get(tabId);
        const tabAddress = webAddress(tab.url);
        if (tabAddress && samePage(tabAddress, address)) {
          const frames = await addon.scripting.executeScript({
            target: { tabId, allFrames: true },
            injectImmediately: true,
            func: inspectPlayer,
            args: [frameOrigins],
          }).catch(() => []);
          const currentFrames = new Map(frames.filter((frame) => frame.result).map((frame) => [frame.frameId, frame.result]));
          const top = currentFrames.get(0);
          if (!top || samePage(top.address, address)) {
            const network = [...job.responses].filter(([, response]) => {
              const frame = currentFrames.get(response.frameId);
              const expected = frame?.address ?? (response.frameId <= 0 ? address : "");
              return samePage(response.documentAddress, expected);
            }).map(([link]) => link);
            if (network.length) return { media: network };

            sources = [...currentFrames.values()].flatMap((frame) => frame.sources
              .map((source) => mp4Address(source.address, frame.base, source.type))
              .filter(Boolean));
            playbackBlocked ||= [...currentFrames.values()].some((frame) => frame.blocked);
            if (sources.length) {
              sourceFoundAt ??= Date.now();
              if (Date.now() - sourceFoundAt >= responseGrace) return { media: sources };
            }
          }
        }
        await new Promise((resolve) => setTimeout(resolve, pollDelay));
      }
      if (signal.aborted) return { stopped: true };
      if (sources.length) return { media: sources };
      return { error: playbackBlocked
        ? "Firefox blocked automatic playback."
        : "No MP4 resolved within 20 seconds." };
    } catch (error) {
      if (signal.aborted) return { stopped: true };
      return { error: `Playback tab unavailable. ${error.message}`, stop: true };
    } finally {
      job = undefined;
      if (tabId !== undefined && !signal.aborted) {
        // Release the player so it stops loading media while the next page is checked.
        await addon.tabs.update(tabId, { url: "about:blank" }).catch(() => {});
      }
    }
  }

  async function close() {
    requests.removeListener(onHeaders);
    const playbackTab = tabId;
    tabId = undefined;
    if (playbackTab !== undefined) await addon.tabs.remove(playbackTab).catch(() => {});
  }

  return { read, close };
}
