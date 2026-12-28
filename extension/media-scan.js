import { downloadUrlList, mediaFromMarkup, mimeType, mp4Address } from "./media.js";
import { batchPermissions, createBatchPlayer } from "./batch-player.js";

async function readHoster(address) {
  try {
    const response = await fetch(address, {
      credentials: "include",
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    const type = mimeType(response.headers.get("content-type") ?? "");
    const direct = response.ok && mp4Address(response.url || address, address, type);
    if (direct) {
      void response.body?.cancel().catch(() => {});
      return { direct };
    }
    if (!response.ok || (type && !["text/html", "application/xhtml+xml"].includes(type))) {
      void response.body?.cancel().catch(() => {});
      if (response.type === "opaqueredirect") return { error: "Redirected. Open the player in Firefox." };
      const error = response.ok ? "Expected a player page or an MP4 response." : `HTTP ${response.status}`;
      return { error, stop: response.status === 429 };
    }
    return { markup: await response.text(), final: response.url || address };
  } catch (error) {
    return { error: error.name === "TimeoutError" ? "Request timed out." : "Hoster page could not be loaded." };
  }
}

export function setupMediaScan({ addon, sourceId, getSourceOrigin, getPages, readItem, listingBusy, onBusyChange }) {
  const $ = (id) => document.getElementById(id);
  const results = new Set();
  const hosterGroups = new Map();
  const unresolved = new Set();
  let active = false;
  let stopping = false;
  let batchAbort;

  const hostname = getSourceOrigin() ? new URL(getSourceOrigin()).hostname : "";
  if (hostname === "camwhores.tv" || hostname.endsWith(".camwhores.tv")) {
    $("batch-media-hosts").value = "*.woopeedoopcmwhrs.xyz";
  }
  if (hostname === "supjav.com" || hostname.endsWith(".supjav.com")) {
    $("batch-media-hosts").value = "*.tapecontent.net";
  }

  function renderResults() {
    $("mp4-output").value = [...results].join("\n");
    $("mp4-count").textContent = `${results.size} MP4 ${results.size === 1 ? "URL" : "URLs"}`;
    $("save-mp4").disabled = !results.size;
  }

  function addHoster(address) {
    const url = new URL(address);
    const pattern = `${url.protocol}//${url.hostname}/*`;
    let group = hosterGroups.get(pattern);
    if (!group) {
      const row = document.createElement("li");
      const label = document.createElement("label");
      label.className = "check";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      const title = document.createElement("span");
      label.append(checkbox, title);
      const links = document.createElement("ul");
      row.append(label, links);
      $("hoster-list").append(row);
      group = { checkbox, title, links, urls: new Set() };
      hosterGroups.set(pattern, group);
    }
    if (group.urls.has(address)) return;
    group.urls.add(address);
    group.title.textContent = `${url.host} (${group.urls.size})`;
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = address;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = url.pathname + url.search;
    item.append(link);
    group.links.append(item);
    $("hoster-options").hidden = false;
  }

  function setActive(value) {
    active = value;
    if (value) stopping = false;
    $("stop-mp4").hidden = !value;
    $("stop-mp4").disabled = false;
    $("hoster-controls").disabled = value;
    onBusyChange(value);
  }

  function warn(address, message) {
    const url = new URL(address);
    const row = document.createElement("li");
    row.textContent = `${url.host}${url.pathname} · ${message}`;
    $("mp4-warnings").append(row);
    $("mp4-warnings").hidden = false;
  }

  async function scan(pages, reader, discoverHosters, player = null) {
    let checked = 0;
    let unsuccessful = 0;
    const before = results.size;
    $("mp4-warnings").replaceChildren();
    $("mp4-warnings").hidden = true;
    for (const address of pages) {
      if (stopping) break;
      $("mp4-status").textContent = `Checking URL ${checked + 1} of ${pages.length}…`;
      const response = await reader(address);
      if (stopping) break;
      checked++;
      if (response.error && (!player || response.stop)) {
        unsuccessful++;
        warn(address, response.error);
        if (response.stop) break;
        continue;
      }

      let media = new Set();
      let hosters = new Set();
      if (response.direct) {
        const direct = mp4Address(response.direct, address, "video/mp4");
        media = new Set(direct ? [direct] : []);
      } else if (response.markup !== undefined) {
        ({ media, hosters } = mediaFromMarkup(response.markup, response.final, response.liveSources));
      }
      if (discoverHosters) {
        for (const hoster of hosters) addHoster(hoster);
      }
      let stopAfterPage = false;
      if (player && !media.size) {
        $("mp4-status").textContent = `Loading player ${checked} of ${pages.length}…`;
        const playback = await player.read(address);
        if (playback.stopped) {
          checked--;
          break;
        }
        for (const link of playback.media ?? []) media.add(link);
        if (playback.error) warn(address, playback.error);
        stopAfterPage = playback.stop;
      }
      if (media.size) {
        for (const link of media) results.add(link);
        if (player) unresolved.delete(address);
      } else if (player || !(discoverHosters && hosters.size)) unsuccessful++;
      renderResults();
      if (stopAfterPage) break;
    }
    const unscanned = pages.length - checked;
    const added = results.size - before;
    const summary = [`${added} new MP4 ${added === 1 ? "URL" : "URLs"} from ${checked} checked.`];
    if (unsuccessful) summary.push(`${unsuccessful} ${unsuccessful === 1 ? "page had" : "pages had"} no MP4 results.`);
    if (unscanned) summary.push(`${unscanned} left unscanned.`);
    if (hosterGroups.size && discoverHosters) summary.push("Review the hoster links below.");
    $("mp4-status").textContent = summary.join(" ");
  }

  $("find-mp4").addEventListener("click", async () => {
    if (active || listingBusy()) return;
    setActive(true);
    try {
      const pages = await getPages();
      if (pages.length) await scan(pages, readItem, true);
    } catch (error) {
      $("mp4-status").textContent = error.message;
    } finally {
      setActive(false);
    }
  });

  $("resolve-mp4-batch").addEventListener("click", async () => {
    if (active || listingBusy()) return;
    const origin = getSourceOrigin();
    if (!origin) return;
    setActive(true);
    $("stop-mp4").hidden = true;
    let player;
    const closePlayer = () => {
      batchAbort?.abort();
      void player?.close().catch(() => {});
    };
    try {
      const selectedHosts = [...hosterGroups.values()].filter((group) => group.checkbox.checked);
      const hosterOrigins = selectedHosts.flatMap((group) => [...group.urls].map((url) => new URL(url).origin));
      const { frameOrigins, origins, permissions } = batchPermissions(origin, $("batch-media-hosts").value, hosterOrigins);
      if (!(await addon.permissions.request({ origins, permissions }))) {
        $("mp4-status").textContent = "Firefox access declined. Use Find MP4s to scan page markup.";
        return;
      }

      const pages = await getPages();
      if (!pages.length) return;
      batchAbort = new AbortController();
      player = createBatchPlayer({ addon, sourceId, origins, frameOrigins, signal: batchAbort.signal });
      window.addEventListener("pagehide", closePlayer, { once: true });
      unresolved.clear();
      for (const address of pages) unresolved.add(address);
      $("save-unresolved").hidden = true;
      $("stop-mp4").hidden = false;
      await scan(pages, readItem, true, player);
    } catch (error) {
      $("mp4-status").textContent = error.message;
    } finally {
      window.removeEventListener("pagehide", closePlayer);
      await player?.close().catch(() => {});
      batchAbort = undefined;
      $("save-unresolved").hidden = !unresolved.size;
      setActive(false);
    }
  });

  $("scan-hosters").addEventListener("click", async () => {
    if (active || listingBusy()) return;
    const selected = [...hosterGroups].filter(([, group]) => group.checkbox.checked);
    if (!selected.length) {
      $("mp4-status").textContent = "Select the hosters to scan.";
      return;
    }
    setActive(true);
    $("stop-mp4").hidden = true;
    try {
      const allowed = await addon.permissions.request({ origins: selected.map(([pattern]) => pattern) });
      if (allowed) {
        const addresses = selected.flatMap(([, group]) => [...group.urls]);
        $("stop-mp4").hidden = false;
        await scan(addresses, readHoster, false);
      } else {
        $("mp4-status").textContent = "Hoster scan canceled. You can open a player link in Firefox.";
      }
    } catch (error) {
      $("mp4-status").textContent = error.message;
    } finally {
      setActive(false);
    }
  });

  $("stop-mp4").addEventListener("click", () => {
    stopping = true;
    batchAbort?.abort();
    $("stop-mp4").disabled = true;
    $("mp4-status").textContent = "Stopping after the current URL…";
  });

  $("save-mp4").addEventListener("click", () => downloadUrlList(results, "mp4-links.txt"));
  $("save-unresolved").addEventListener("click", () => downloadUrlList(unresolved, "unresolved-video-pages.txt"));

  $("enable-capture").addEventListener("click", async () => {
    try {
      const allowed = await addon.permissions.request({ permissions: ["devtools"] });
      if (allowed) {
        $("enable-capture").hidden = true;
        $("capture-instructions").hidden = false;
      }
    } catch (error) {
      $("mp4-status").textContent = error.message;
    }
  });
}
