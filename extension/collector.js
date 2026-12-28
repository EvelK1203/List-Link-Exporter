import { buildPageList, collectPageLinks, makeLinkFilter } from "./links.js";

const addon = globalThis.browser ?? globalThis.chrome;
const sourceId = Number(new URL(location.href).searchParams.get("source"));
const $ = (id) => document.getElementById(id);
const urls = new Set();
let busy = false;
let stopRequested = false;
let sourceHostname = "";

function readSourceAddress() {
  return location.href;
}

async function readListingPage(address, origin) {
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
        return { error: `HTTP ${response.status}`, stop: [401, 403, 429].includes(response.status) };
      }
      const type = response.headers.get("content-type") ?? "";
      if (type && !/^(text\/html|application\/xhtml\+xml)(\s*;|$)/i.test(type)) {
        return { error: "Expected an HTML listing page." };
      }

      // Keep fetched markup inert, including any scripts and resource references.
      const template = document.createElement("template");
      template.innerHTML = await response.text();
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

  const hrefs = Array.from(root.querySelectorAll("a[href], area[href]"), (link) => link.getAttribute("href"));
  return { hrefs, base, final };
}

async function runInSource(func, args = []) {
  let result;
  try {
    [result] = await addon.scripting.executeScript({ target: { tabId: sourceId }, func, args });
  } catch {
    throw new Error("Open the listing tab and click the Link List Exporter toolbar icon again to grant access.");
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
  sourceHostname = url.hostname;
  $("source").textContent = `Source tab · ${url.hostname}${url.pathname}`;
  return url;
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
  $("scan").disabled = value;
  $("stop").hidden = !value;
  $("stop").disabled = false;
}

$("page-mode").addEventListener("change", renderOptions);
$("link-mode").addEventListener("change", renderOptions);

$("scan-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  stopRequested = false;
  setBusy(true);
  $("warnings").replaceChildren();
  $("warnings").hidden = true;
  $("status").textContent = "Reading the source tab…";

  try {
    const source = await refreshSource();
    const matches = makeLinkFilter($("link-mode").value, $("match").value.trim(), source.href);
    const pages = buildPageList({
      mode: $("page-mode").value,
      pasted: $("pages").value,
      template: $("template").value.trim(),
      first: $("first").valueAsNumber,
      last: $("last").valueAsNumber,
      includeOpen: $("include-open").checked,
    }, source.href);

    source.hash = "";
    const excluded = new Set([source.href, ...pages]);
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
    $("status").textContent = error.message;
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
  const download = document.createElement("a");
  const file = new Blob([`${$("output").value}\n`], { type: "text/plain;charset=utf-8" });
  const address = URL.createObjectURL(file);
  download.href = address;
  download.download = `${sourceHostname || "collected"}-urls.txt`;
  download.click();
  setTimeout(() => URL.revokeObjectURL(address), 30000);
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
  $("status").textContent = error.message;
}
$("scan").disabled = false;
