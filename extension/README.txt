Link List Exporter 1.2.0 for Firefox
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
- Numbered pages accepts a numbered listing URL or a pattern with {page}.
  Open page 1 and paste the address of page 2 into Page URL or pattern. Click
  Detect page number to preview the pattern, or let Scan pages detect it.
  Examples include /videos/2/?by=post_date when the open page is /videos/,
  /listing/page/2/, and /listing?page=2. The detector preserves sorting and
  other query parameters. If the number is unclear, enter {page} manually.
  Set the first and last page numbers to scan. Leave Include the open page
  first checked if the current listing should come before that range.
- Open page can be repeated for sites with Load More, infinite scroll or
  pagination that only works in the live page. Load the next set of items in
  the same source tab, then click the add-on icon again and run another scan.
  Successful scans add to the list in the same collector tab.
- Save .txt writes one unique URL per line. Copy puts the current list on the
  clipboard. The list is kept in the collector tab until that tab is closed.

Finding MP4 links
To process a list automatically, collect your video page URLs and select
Resolve MP4 batch. Approve the Firefox prompt once for the selected hosts.
The batch checks page markup first. For an unresolved page it reuses one
muted Firefox tab and tries the normal player. It moves on after a timeout
and closes the playback tab when it finishes. Save MP4 links exports the
results. Save unresolved links exports pages that still need attention.

Batch media hosts contains the CDN to watch for the final MP4 response.
CamWhores and SupJav start with the CDN hostnames seen in the examples.
For other players you can add HTTPS hostnames separated by commas. If you
have already selected hosts in Hoster links, the batch checks their frames
where Firefox grants access. Players requiring manual interaction or serving
only HLS/DASH can remain unresolved.

1. Collect the video page links, then click Find MP4s. With an empty list,
   the button scans the open page, including the active video source. Some
   players set that source when you press Play. Save MP4 links exports the
   results as text.
2. If the scan finds an embedded player, expand Hoster links. Select the
   hosts you want to scan and approve access to those hosts in Firefox.
3. When a player provides its MP4 URL during playback, click Enable playback
   capture. On the video page, open Firefox Network Monitor with Ctrl+Shift+E,
   select the hoster and play the video. Switch to MP4 Links in Developer
   Tools and click Read Network log if you need to refresh the results.
   The panel collects MP4 requests across videos played in that browser tab.
   Click Save MP4 links to export the playback results.

MP4 output includes the full URL and query string, including URLs with
a filename such as file=clip.mp4. A hoster may expire links or require the
original browser session. HLS and DASH can deliver a stream as segments.
The MP4 export is for individual media file URLs.

Restoring access after navigating or reloading
- If Firefox loses access to the listing tab, click Allow access to this site
  and approve the Firefox prompt. This permission is optional and covers the
  listing site's hostname. Firefox lets you revoke it from about:addons.
- To use access for the current page only, click Go to listing tab, then click
  Link List Exporter in Firefox's toolbar and scan again.

The add-on reads the listing pages you open or specify, using your existing
site session for same-origin requests. It keeps the list inside Firefox and
exports the link addresses as plain text.
