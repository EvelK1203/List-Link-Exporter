import { downloadUrlList, mp4FromNetworkEntry } from "./media.js";

const $ = (id) => document.getElementById(id);
const captured = new Set();

function render() {
  $("capture-output").value = [...captured].join("\n");
  $("capture-count").textContent = `${captured.size} MP4 ${captured.size === 1 ? "URL" : "URLs"}`;
  $("save-capture").disabled = !captured.size;
  $("copy-capture").disabled = !captured.size;
}

function addEntry(entry) {
  const url = mp4FromNetworkEntry(entry);
  if (!url || captured.has(url)) return false;
  captured.add(url);
  return true;
}

async function readNetwork() {
  try {
    const before = captured.size;
    const log = await browser.devtools.network.getHAR();
    for (const entry of log.entries ?? log.log?.entries ?? []) addEntry(entry);
    if (captured.size !== before) render();
    const added = captured.size - before;
    $("capture-status").textContent = added
      ? `${added} new MP4 ${added === 1 ? "URL" : "URLs"} added.`
      : "Play the video with Firefox Network Monitor open to check for new MP4 requests.";
  } catch {
    $("capture-status").textContent = "Open Firefox’s Network tab and play the video before reading its request log.";
  }
}

browser.devtools.network.onRequestFinished.addListener((entry) => {
  if (!addEntry(entry)) return;
  render();
  $("capture-status").textContent = "MP4 request captured.";
});
$("read-network").addEventListener("click", readNetwork);
$("save-capture").addEventListener("click", () => downloadUrlList(captured, "playback-mp4-links.txt"));
$("copy-capture").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("capture-output").value);
    $("capture-status").textContent = "Copied the MP4 URLs.";
  } catch {
    $("capture-output").select();
    $("capture-status").textContent = "MP4 URLs selected. Press Ctrl+C to copy.";
  }
});
await readNetwork();
