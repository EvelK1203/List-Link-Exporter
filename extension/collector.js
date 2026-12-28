import { buildPageList, collectPageLinks, detectPagePattern, makeLinkFilter, resolvePage } from "./links.js";
import { downloadUrlList, mp4Address } from "./media.js";
import { setupMediaScan } from "./media-scan.js";

const addon = globalThis.browser ?? globalThis.chrome;
const params = new URL(location.href).searchParams;
const sourceId = Number(params.get("source"));
const $ = (id) => document.getElementById(id);
const urls = new Set();
let busy = false;
let mediaBusy = false;
let stopRequested = false;
let sourceOrigin = params.get("origin") ?? "";
let sourceAddress = "";
let resumeScan = false;

class SourceAccessError extends Error {}

function readSourceAddress() {
  return location.href;
}

async function readListingPage(address, origin, media = false) {
  if (location.origin !== origin) {
    return { error: "The source tab changed sites. Reopen the exporter from the listing.", stop: true };
  }

  const here = new URL(location.href);
  here.hash = "";
  let root = document;
  let base = document.baseURI;
  let final = here.href;

  if (address !== here.href) {
    try {
      const response = await fetch(address, {
        credentials: "same-origin",
        mode: "same-origin",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        if (media) void response.body?.cancel().catch(() => {});
        return { error: `HTTP ${response.status}`, stop: [401, 403, 429].includes(response.status) };
      }
      const type = response.headers.get("content-type") ?? "";
      if (media) {
        const finalAddress = new URL(response.url || address);
        const names = [finalAddress.pathname, finalAddress.searchParams.get("file") ?? ""];
        const declaredMp4 = /^video\/mp4(?:\s*;|$)/i.test(type);
        const binaryMp4 = /^(?:application\/octet-stream(?:\s*;|$)|$)/i.test(type) &&
          names.some((name) => /\.mp4$/i.test(name));
        if (declaredMp4 || binaryMp4) {
          void response.body?.cancel().catch(() => {});
          return { direct: finalAddress.href };
        }
      }
      if (type && !/^(text\/html|application\/xhtml\+xml)(\s*;|$)/i.test(type)) {
        if (media) void response.body?.cancel().catch(() => {});
        return { error: "Expected an HTML listing page." };
      }

      const markup = await response.text();
      if (media) return { markup, final: response.url };

      // Keep fetched markup inert, including any scripts and resource references.
      const template = document.createElement("template");
      template.innerHTML = markup;
      root = template.content;
      final = response.url;
      base = final;
      const baseHref = root.querySelector("base[href]")?.getAttribute("href");
      if (baseHref) {
        try {
          base = new URL(baseHref, final).href;
        } catch {
          // Resolve ordinary links relative to the response URL if <base> is invalid.
        }
      }
    } catch (error) {
      return { error: error.name === "TimeoutError" ? "Request timed out." : "Page could not be loaded." };
    }
  }

  if (media) {
    const liveSources = Array.from(document.querySelectorAll("video"), (video) => video.currentSrc).filter(Boolean);
    return { markup: document.documentElement.outerHTML, final, liveSources };
  }
  const hrefs = Array.from(root.querySelectorAll("a[href], area[href]"), (link) => link.getAttribute("href"));
  return { hrefs, base, final };
}

async function runInSource(func, args = []) {
  let result;
  try {
    [result] = await addon.scripting.executeScript({ target: { tabId: sourceId }, func, args });
  } catch (error) {
    throw new SourceAccessError("Firefox couldn’t read the listing tab. Allow access here, or click the exporter icon from the listing tab again.", { cause: error });
  }
  if (result?.error || result?.result === undefined) {
    throw new Error("The source page could not be read. Try reopening the exporter from the listing.");
  }
  return result.result;
}

async function refreshSource() {
  const address = await runInSource(readSourceAddress);
  const url = new URL(address);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("Open a website listing, then click the Link List Exporter toolbar icon.");
  }
  if (sourceOrigin && url.origin !== sourceOrigin) {
    throw new Error("The source tab has changed sites. Open the exporter from the listing tab again.");
  }
  sourceOrigin = url.origin;
  sourceAddress = url.href;
  $("source").textContent = `Source tab · ${url.hostname}${url.pathname}`;
  updateScanButtons();
  return url;
}

function fillPagePattern(base) {
  const input = $("template");
  const pattern = detectPagePattern(input.value.trim(), base);
  input.value = pattern;
  return pattern;
}

function showError(error, retry = false) {
  const canRestore = error instanceof SourceAccessError;
  resumeScan = canRestore && retry;
  $("status").textContent = error.message;
  $("source-recovery").hidden = !canRestore;
  $("allow-site").hidden = !sourceOrigin;
  if (error.cause) console.warn(error.cause);
}

function renderOptions() {
  const pageMode = $("page-mode").value;
  $("paste-options").hidden = pageMode !== "paste";
  $("numbered-options").hidden = pageMode !== "numbered";

  const linkMode = $("link-mode").value;
  $("match-options").hidden = linkMode === "all";
  const contains = linkMode === "contains";
  $("match-label").textContent = contains ? "Text to find in the URL" : "Example item URL";
  $("match").placeholder = contains ? "/videos/" : "https://example.com/videos/123/item/";
  $("match-hint").textContent = contains
    ? "Matches text anywhere in the full URL, ignoring case."
    : "Matches the same path structure, allowing the item number and final path segment to vary.";
}

function renderResults() {
  const size = urls.size;
  $("output").value = [...urls].join("\n");
  $("count").textContent = `${size.toLocaleString()} ${size === 1 ? "URL" : "URLs"}`;
  for (const id of ["save", "copy", "clear"]) $(id).disabled = !size;
  updateScanButtons();
}

function updateScanButtons() {
  $("scan").disabled = busy || mediaBusy;
  $("find-mp4").disabled = busy || mediaBusy || (!urls.size && !sourceAddress);
  $("resolve-mp4-batch").disabled = $("find-mp4").disabled;
}

function addWarning(address, warning) {
  const entry = document.createElement("li");
  const url = new URL(address);
  entry.textContent = `${url.pathname}${url.search} · ${warning}`;
  $("warnings").append(entry);
  $("warnings").hidden = false;
}

function setBusy(value) {
  busy = value;
  $("settings").disabled = value;
  updateScanButtons();
  $("stop").hidden = !value;
  $("stop").disabled = false;
}

$("page-mode").addEventListener("change", renderOptions);
$("link-mode").addEventListener("change", renderOptions);

$("detect-page").addEventListener("click", async () => {
  try {
    fillPagePattern(sourceAddress || (await refreshSource()).href);
    $("status").textContent = "Page pattern ready. Confirm your page range and scan.";
  } catch (error) {
    showError(error);
  }
});

$("allow-site").addEventListener("click", async () => {
  if (busy || !sourceOrigin) return;
  const { protocol, hostname } = new URL(sourceOrigin);
  $("allow-site").disabled = true;
  try {
    const allowed = await addon.permissions.request({ origins: [`${protocol}//${hostname}/*`] });
    if (!allowed) {
      $("status").textContent = "To use temporary access, go to the listing tab and click the exporter icon there.";
      return;
    }
    if (resumeScan) {
      $("scan-form").requestSubmit();
      return;
    }
    await refreshSource();
    $("source-recovery").hidden = true;
    $("status").textContent = "Access restored. Choose your settings and scan the listing.";
  } catch (error) {
    showError(new SourceAccessError("Firefox couldn’t restore access. Go to the listing tab and click the exporter icon there.", { cause: error }), resumeScan);
  } finally {
    $("allow-site").disabled = false;
  }
});

$("open-source").addEventListener("click", async () => {
  try {
    const tab = await addon.tabs.update(sourceId, { active: true });
    await addon.windows.update(tab.windowId, { focused: true });
  } catch {
    $("status").textContent = "The listing tab is unavailable. Open the listing and click the exporter icon again.";
  }
});

$("scan-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy || mediaBusy) return;
  stopRequested = false;
  setBusy(true);
  $("source-recovery").hidden = true;
  $("warnings").replaceChildren();
  $("warnings").hidden = true;
  $("status").textContent = "Reading the source tab…";

  try {
    const source = await refreshSource();
    const mode = $("page-mode").value;
    const linkMode = $("link-mode").value;
    const example = $("match").value.trim();
    const matches = makeLinkFilter(linkMode, example, source.href);
    const pages = buildPageList({
      mode,
      pasted: $("pages").value,
      template: mode === "numbered" ? fillPagePattern(source.href) : "",
      first: $("first").valueAsNumber,
      last: $("last").valueAsNumber,
      includeOpen: $("include-open").checked,
    }, source.href);

    source.hash = "";
    const excluded = new Set([source.href, ...pages]);
    if (linkMode === "example" && excluded.has(resolvePage(example, source.href))) {
      throw new Error("The example points to a listing page. Paste the link to one individual item, such as a video thumbnail link.");
    }
    let added = 0;
    let scanned = 0;
    let failed = 0;

    for (const address of pages) {
      if (stopRequested) break;
      $("status").textContent = `Scanning page ${scanned + failed + 1} of ${pages.length}…`;
      const page = await runInSource(readListingPage, [address, source.origin]);
      if (page.error) {
        failed++;
        addWarning(address, page.error);
        if (page.stop) {
          stopRequested = true;
          break;
        }
        continue;
      }

      scanned++;
      excluded.add(page.final);
      const matchesOnPage = collectPageLinks({ ...page, origin: source.origin, matches, excluded });
      if (!matchesOnPage.size) addWarning(address, "No matching links found on this page.");
      for (const link of matchesOnPage) {
        if (urls.has(link)) continue;
        urls.add(link);
        added++;
      }
      renderResults();
    }

    const pending = pages.length - scanned - failed;
    $("status").textContent = [
      `${added} new ${added === 1 ? "URL" : "URLs"} added from ${scanned} ${scanned === 1 ? "page" : "pages"}.`,
      failed ? `${failed} ${failed === 1 ? "page" : "pages"} failed.` : "",
      pending ? `${pending} ${pending === 1 ? "page was" : "pages were"} left unscanned.` : "",
    ].filter(Boolean).join(" ");
  } catch (error) {
    showError(error, true);
  } finally {
    setBusy(false);
  }
});

$("stop").addEventListener("click", () => {
  stopRequested = true;
  $("stop").disabled = true;
  $("status").textContent = "Stopping after the current page…";
});

$("save").addEventListener("click", () => {
  const hostname = sourceOrigin ? new URL(sourceOrigin).hostname : "collected";
  downloadUrlList(urls, `${hostname}-urls.txt`);
});

$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("output").value);
    if (!busy) $("status").textContent = "Copied the URL list.";
  } catch {
    $("output").select();
    if (!busy) $("status").textContent = "URL list selected. Press Ctrl+C to copy.";
  }
});

$("clear").addEventListener("click", () => {
  urls.clear();
  renderResults();
  if (!busy) $("status").textContent = "Cleared the URL list.";
});

renderOptions();
try {
  await refreshSource();
} catch (error) {
  $("source").textContent = "Source tab unavailable.";
  showError(error);
}
updateScanButtons();
setupMediaScan({
  addon,
  sourceId,
  getSourceOrigin: () => sourceOrigin,
  async getPages() {
    if (urls.size) return [...urls];
    try {
      const source = await refreshSource();
      source.hash = "";
      return [source.href];
    } catch (error) {
      showError(error);
      throw error;
    }
  },
  async readItem(address) {
    const direct = mp4Address(address, address);
    if (direct) return { direct };
    try {
      return await runInSource(readListingPage, [address, sourceOrigin, true]);
    } catch (error) {
      showError(error);
      return { error: error.message, stop: true };
    }
  },
  listingBusy: () => busy,
  onBusyChange(value) {
    mediaBusy = value;
    updateScanButtons();
  },
});
