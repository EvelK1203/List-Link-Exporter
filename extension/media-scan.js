import { downloadUrlList, mediaFromMarkup, mimeType, mp4Address } from "./media.js";

async function readHoster(address) {
  try {
    const response = await fetch(address, {
      credentials: "include",
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    const type = mimeType(response.headers.get("content-type") ?? "");
    if (response.ok && type === "video/mp4") {
      void response.body?.cancel().catch(() => {});
      return { direct: response.url || address };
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

export function setupMediaScan({ addon, getPages, readItem, listingBusy, onBusyChange }) {
  const $ = (id) => document.getElementById(id);
  const results = new Set();
  const hosterGroups = new Map();
  let active = false;
  let stopping = false;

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

  async function scan(pages, reader, discoverHosters) {
    let checked = 0;
    let unsuccessful = 0;
    const before = results.size;
    stopping = false;
    $("mp4-warnings").replaceChildren();
    $("mp4-warnings").hidden = true;
    for (const address of pages) {
      if (stopping) break;
      $("mp4-status").textContent = `Checking URL ${checked + 1} of ${pages.length}…`;
      const response = await reader(address);
      checked++;
      if (response.error) {
        unsuccessful++;
        warn(address, response.error);
        if (response.stop) break;
        continue;
      }

      if (response.direct) {
        const direct = mp4Address(response.direct, address, "video/mp4");
        if (direct) results.add(direct);
      } else {
        const { media, hosters } = mediaFromMarkup(response.markup, response.final);
        if (!media.size && !(discoverHosters && hosters.size)) unsuccessful++;
        for (const link of media) results.add(link);
        if (discoverHosters) {
          for (const hoster of hosters) addHoster(hoster);
        }
      }
      renderResults();
    }
    const unscanned = pages.length - checked;
    const added = results.size - before;
    const summary = [`${added} new MP4 ${added === 1 ? "URL" : "URLs"} from ${checked} checked.`];
    if (unsuccessful) summary.push(`${unsuccessful} ${unsuccessful === 1 ? "page had" : "pages had"} no MP4 results.`);
    if (unscanned) summary.push(`${unscanned} left unscanned.`);
    if (hosterGroups.size && discoverHosters) summary.push("Review the hoster links below.");
    $("mp4-status").textContent = summary.join(" ");
  }

  async function runScan(pages, reader, discoverHosters) {
    setActive(true);
    try {
      await scan(pages, reader, discoverHosters);
    } catch (error) {
      $("mp4-status").textContent = error.message;
    } finally {
      setActive(false);
    }
  }

  $("find-mp4").addEventListener("click", async () => {
    if (active || listingBusy()) return;
    const pages = getPages();
    if (!pages.length) return;
    await runScan(pages, readItem, true);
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
    $("stop-mp4").disabled = true;
    $("mp4-status").textContent = "Stopping after the current URL…";
  });

  $("save-mp4").addEventListener("click", () => downloadUrlList(results, "mp4-links.txt"));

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
