export const maxPages = 250;

export function resolvePage(value, base) {
  let url;
  try {
    url = new URL(value, base);
  } catch {
    throw new Error(`Invalid page URL: ${value}`);
  }
  if (!isWebLink(url, new URL(base).origin)) {
    throw new Error(`Use listing pages from the open site's origin: ${value}`);
  }
  url.hash = "";
  return url.href;
}

function isWebLink(url, origin) {
  return (url.protocol === "https:" || url.protocol === "http:") &&
    url.origin === origin && !url.username && !url.password;
}

export function detectPagePattern(value, base) {
  if (value.includes("{page}")) return value;
  if (!value) throw new Error("Paste a numbered listing page URL, such as the address of page 2.");

  const url = new URL(resolvePage(value, base));
  const sourcePath = new URL(base).pathname.replace(/\/$/, "");
  const targetPath = url.pathname.replace(/\/$/, "");
  const numericTail = /\/([1-9]\d*)(?=\/?$)/;
  const pathNumber = numericTail.exec(url.pathname);
  const listingPath = pathNumber ? url.pathname.slice(0, pathNumber.index) : null;
  const matchesOpenListing = sourcePath === listingPath ||
    (sourcePath !== targetPath && sourcePath.replace(numericTail, "") === listingPath);
  const namedPage = /\/paged?(?:\/|[-_])?([1-9]\d*)(?=\/?$)/i.exec(url.pathname);
  const pathPage = namedPage ?? (matchesOpenListing ? pathNumber : null);

  const pageKeys = new Set(["page", "paged", "pg", "p", "pagenum", "pageno", "pagenumber"]);
  const queryParts = url.search.slice(1).split("&");
  const pageParameters = queryParts.flatMap((part, index) => {
    const [[name, number] = []] = new URLSearchParams(part);
    if (!name || !pageKeys.has(name.toLowerCase().replace(/[-_]/g, ""))) return [];
    return [{ part, index, number }];
  });
  const queryPage = pageParameters.find(({ number }) => /^[1-9]\d*$/.test(number));

  if (queryPage && (pathPage || pageParameters.length > 1)) {
    throw new Error("More than one page number is possible. Replace the intended number with {page}.");
  }
  if (queryPage) {
    queryParts[queryPage.index] = queryPage.part.slice(0, queryPage.part.indexOf("=") + 1) + "{page}";
    return `${url.origin}${url.pathname}?${queryParts.join("&")}`;
  }
  if (pathPage) {
    const end = pathPage.index + pathPage[0].length;
    const start = end - pathPage[1].length;
    return `${url.origin}${url.pathname.slice(0, start)}{page}${url.pathname.slice(end)}${url.search}`;
  }
  throw new Error("Page number unclear. Open the first listing page for comparison or insert {page} where the number goes.");
}

export function buildPageList({ mode, pasted, template, first, last, includeOpen }, base) {
  const current = resolvePage(base, base);
  if (mode === "open") return [current];

  let addresses;
  if (mode === "paste") {
    addresses = pasted.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (!addresses.length) throw new Error("Paste a listing page URL on each line.");
  } else {
    if (!template.includes("{page}")) throw new Error("Put {page} in the URL where the page number goes.");
    if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 1 || last < first) {
      throw new Error("Enter a valid first and last page number.");
    }
    if (last - first + 1 > maxPages) throw new Error(`Enter up to ${maxPages} numbered pages per scan.`);
    addresses = Array.from({ length: last - first + 1 }, (_, i) =>
      template.replaceAll("{page}", String(first + i))
    );
    if (includeOpen) addresses.unshift(current);
  }

  const pages = [...new Set(addresses.map((line) => resolvePage(line, base)))];
  if (pages.length > maxPages) throw new Error(`Enter up to ${maxPages} listing URLs per scan.`);
  return pages;
}

export function makeLinkFilter(mode, value, base) {
  if (mode === "all") return () => true;
  if (!value) throw new Error("Enter a link example or text to match.");
  if (mode === "contains") {
    const needle = value.toLowerCase();
    return (link) => link.href.toLowerCase().includes(needle);
  }

  const example = new URL(resolvePage(value, base));
  const pathParts = (url) => url.pathname.slice(1).replace(/\/$/, "").split("/");
  const exampleParts = pathParts(example);
  const keys = [...new Set(example.searchParams.keys())];
  const hasQuery = keys.length > 0;
  if (example.pathname === "/" && !hasQuery) {
    throw new Error("Use an individual item link as the example.");
  }

  return (link) => {
    const parts = pathParts(link);
    if (parts.length !== exampleParts.length || !keys.every((key) => link.searchParams.has(key))) {
      return false;
    }
    return exampleParts.every((part, index) => {
      if (/^\d+$/.test(part)) return /^\d+$/.test(parts[index]);
      if (!hasQuery && index === exampleParts.length - 1) return Boolean(parts[index]);
      return part === parts[index];
    });
  };
}

export function collectPageLinks({ hrefs, base, origin, matches, excluded }) {
  const urls = new Set();
  for (const href of hrefs) {
    if (!href.trim() || href.trimStart().startsWith("#")) continue;
    let url;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (!isWebLink(url, origin)) continue;
    url.hash = "";
    if (!excluded.has(url.href) && matches(url)) urls.add(url.href);
  }
  return urls;
}
