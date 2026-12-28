export function webAddress(value, base) {
  if (!value || !URL.canParse(value, base)) return "";
  const url = new URL(value, base);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return "";
  url.hash = "";
  return url.href;
}

export function mimeType(value) {
  return (value ?? "").split(";", 1)[0].trim().toLowerCase();
}

export function mp4Address(value, base, type = "") {
  if (/^function\/\d+\//i.test(value?.trim() ?? "")) return "";
  const address = webAddress(value, base);
  if (!address) return "";
  const { pathname, searchParams } = new URL(address);
  const names = [pathname, searchParams.get("file") ?? ""];
  if (names.some((name) => /\.(?:m3u8|mpd|m4s|ts)$/i.test(name))) return "";
  if (names.some((name) => /(?:^|\/)(?:init|initialization)(?:[-_.][\w.-]+)?\.mp4$/i.test(name))) return "";
  const mime = mimeType(type);
  const hasMp4Name = names.some((name) => /\.mp4$/i.test(name));
  return mime === "video/mp4" || (["", "application/octet-stream"].includes(mime) && hasMp4Name)
    ? address
    : "";
}

export function mediaFromMarkup(markup, pageAddress, liveSources = []) {
  const template = document.createElement("template");
  template.innerHTML = markup;
  const root = template.content;
  const base = webAddress(root.querySelector("base[href]")?.getAttribute("href"), pageAddress) || pageAddress;
  const media = new Set();
  const hosters = new Set();

  function add(value, type = "", hoster = false) {
    if (!value?.trim()) return;
    const address = mp4Address(value, base, type);
    if (address) {
      media.add(address);
    } else if (hoster) {
      const player = webAddress(value, base);
      if (player && player !== pageAddress && !/\.(?:m3u8|mpd|m4s|ts)$/i.test(new URL(player).pathname)) {
        hosters.add(player);
      }
    }
  }

  for (const source of liveSources) add(source);
  for (const node of root.querySelectorAll("video, video source")) {
    const type = node.getAttribute("type") ?? "";
    add(node.getAttribute("src"), type);
    add(node.getAttribute("data-src"), type);
  }

  const meta = (property) => root.querySelector(`meta[property="${property}"], meta[name="${property}"]`)?.getAttribute("content");
  for (const property of ["og:video", "og:video:url", "og:video:secure_url"]) {
    const type = mimeType(meta("og:video:type") ?? "");
    add(meta(property), type, type === "text/html");
  }
  add(meta("twitter:player:stream"), meta("twitter:player:stream:content_type"));
  add(meta("twitter:player"), "", true);

  const playerLinks = [
    "iframe[src]", "iframe[data-src]", "iframe[data-lazy-src]",
    "[data-embed-url]", "[data-hoster-url]", "a[data-hoster][href]",
    "a[data-embed][href]", "[class*='hoster' i] a[href]",
    "[id*='hoster' i] a[href]", "a[href*='.mp4' i]",
    "a[href*='?file=']", "a[href*='&file=']",
  ].join(", ");
  for (const node of root.querySelectorAll(playerLinks)) {
    const player = node.matches("iframe, [data-embed-url], [data-hoster-url], [data-hoster], [data-embed], [class*='hoster' i] a, [id*='hoster' i] a");
    for (const attr of ["src", "data-src", "data-lazy-src", "data-embed-url", "data-hoster-url", "href"]) {
      add(node.getAttribute(attr), "", player);
    }
  }

  for (const script of root.querySelectorAll("script:not([src])")) {
    // Read literal player source values without evaluating script or player code.
    const sources = /\b(?:file|src|contentUrl|video_url|video_alt_url|mp4Url)["']?\s*:\s*(["'])((?:\\.|(?!\1)[^\\\r\n])*)\1/gi;
    for (const [, quote, value] of script.textContent.matchAll(sources)) {
      let address = value.replaceAll("\\/", "/");
      if (quote === '"') {
        try {
          address = JSON.parse('"' + value + '"');
        } catch {
          // Non-JSON player literals can still contain ordinary URL characters.
        }
      }
      add(address);
    }
  }
  return { media, hosters };
}

export function mp4FromNetworkEntry({ request, response }) {
  if (!request || ![200, 206].includes(response?.status)) return "";
  if (request.method && request.method !== "GET") return "";
  const header = response.headers?.find(({ name }) => name.toLowerCase() === "content-type");
  return mp4Address(request.url, undefined, header?.value || response.content?.mimeType || "");
}

export function downloadUrlList(urls, filename) {
  const link = document.createElement("a");
  const file = new Blob([[...urls].join("\n") + "\n"], { type: "text/plain;charset=utf-8" });
  const address = URL.createObjectURL(file);
  link.href = address;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 30000);
}
