Link List Exporter 1.0.1 for Firefox
EvelK

Temporary installation
1. Open about:debugging in Firefox.
2. Select This Firefox, then Load Temporary Add-on.
3. Select the ZIP file. If you extract it first, you can select manifest.json
   from the extracted folder instead.
4. On a site listing page, click Link List Exporter in the Extensions menu.
   Firefox removes this unsigned add-on when it restarts. Load the ZIP again
   to use it after a restart. To update an older temporary version, select
   Remove for that version before loading the new ZIP.

Collecting links
- Match an example URL takes a single item link. For /videos/123/example/, it
  matches the /videos/ section with another numeric ID and final path segment.
  For links like /watch?v=abc, it matches the path and the query parameter name.
- URL contains text keeps links that include a word, path or query fragment.
- Open page reads the page as displayed, including links loaded by scripts.
- Paste listing URLs scans the supplied pages one by one on the open site.
- Numbered pages substitutes {page} in the URL pattern. For a collection whose
  first page ends in /videos/ and others end in /videos/2/, etc., open page 1,
  type the full listing URL with {page}/ appended, use the range 2 to 11, and
  leave Include the open page first checked.
- Open page can be repeated for sites with Load More, infinite scroll or
  pagination that only works in the live page. Load the next set of items in
  the same source tab, then click the add-on icon again and run another scan.
  Successful scans add to the list in the same collector tab.
- Save .txt writes one unique URL per line. Copy puts the current list on the
  clipboard. The list is kept in the collector tab until that tab is closed.

Restoring access after navigating or reloading
- If Firefox loses access to the listing tab, click Allow access to this site
  and approve the Firefox prompt. This permission is optional and covers the
  listing site's hostname. Firefox lets you revoke it from about:addons.
- To use access for the current page only, click Go to listing tab, then click
  Link List Exporter in Firefox's toolbar and scan again.

The add-on reads the listing pages you open or specify, using your existing
site session for same-origin requests. It keeps the list inside Firefox and
exports the link addresses as plain text.
