# Link List Exporter user guide

This guide describes version 1.2.0 of the Firefox extension.

## Install or update

1. Download [link-list-exporter-firefox-1.2.0.zip](releases/link-list-exporter-firefox-1.2.0.zip).
2. Open Firefox 140 or later and enter `about:debugging` in the address bar.
3. Select **This Firefox**. If another version of Link List Exporter is loaded, select **Remove** beside it.
4. Select **Load Temporary Add-on**, then choose the ZIP. You can also extract the ZIP and choose the extracted `manifest.json`.
5. Open a listing page in Firefox and click **Link List Exporter** in the Extensions menu. Keep that source tab open while the exporter tab works.

Firefox removes this temporary add-on when it restarts. Save the text files you want to keep before closing the exporter tab.

## Collect item links

1. Open a listing page on the site you want to scan.
2. In the exporter, select **Pages to scan** and **Links to keep**.
3. Select **Scan pages**. Review **Collected links**, then choose **Save .txt** or **Copy**.

Each scan adds unique URLs to the current list in discovery order. The listing scan keeps links on the same origin as your source tab. Protected or logged-in pages depend on the Firefox session in that tab.

### Pages to scan

| Setting | How to use it |
| --- | --- |
| **Open page** | Scans the listing as it appears in the source tab. |
| **Paste listing URLs** | Takes one listing URL per line. Use pages from the same site. |
| **Numbered pages** | Generates listing URLs from a page pattern and a range. |
| **Page URL or pattern** | Enter a sample such as `https://example.com/library/2/?sort=new` or a template such as `https://example.com/library/{page}/?sort=new`. |
| **Detect page number** | Fills in `{page}` for a recognized pagination number. Use the first listing page as the source tab when the page number is part of the path. |
| **First page** and **Last page** | Set the inclusive range. Enter `2` to `14` to scan pages 2 through 14. |
| **Include the open page first** | Adds the source page before the numbered range. Use this when page 1 has its own address. |
| **Stop** | Ends the listing scan after the current page check. The URLs already found remain available. |

Keep sort and filter parameters in the sample URL. If the detector cannot tell which number changes, put `{page}` in that position yourself. Listing scans support up to 250 pages in a batch.

For **Load More** or infinite scroll, load additional items in the source tab, then use **Open page** again. Repeat as needed. If Firefox has lost temporary tab access, click the toolbar icon from the listing tab again.

### Links to keep

| Setting | How to use it |
| --- | --- |
| **Match an example URL** | Paste a link to one item. For example, `https://example.com/videos/123/example/` matches other links with the same path shape. The item number and final segment can vary. |
| **URL contains text** | Keep URLs that contain the text you enter, such as `/watch/`. |
| **All links on this site** | Collect all same-origin links found on the scanned page. |
| **Save .txt** | Download the collected item URLs as plain text, one per line. |
| **Copy** | Copy the item URL list to the clipboard. |
| **Clear** | Empty the collected item URL list. Export any links you want to keep first. |

## Resolve MP4 URLs

Choose **Resolve MP4 batch** after collecting your video page links. Firefox asks for optional access to the required site and media hosts. The exporter checks page markup first. When a video needs its player, it reuses a single muted Firefox tab and attempts playback automatically. It normally waits up to 20 seconds per player before moving on, then closes the playback tab.

| Setting | How to use it |
| --- | --- |
| **Find MP4s** | Scan page markup and available player sources. An empty collected list tells it to check the open source page. |
| **Resolve MP4 batch** | Process the collected pages, using the player when needed to resolve an MP4. An empty list uses the open source page. |
| **Batch media hosts** | Review the additional HTTPS hostnames for player network capture. Enter comma-separated hostnames such as `cdn.example.com`. A pattern such as `*.example.com` covers its subdomains. |
| **Hoster links** | Review embedded player links that the page scan finds. Select the hosts you want to inspect. |
| **Scan selected hosters** | Scan the selected embedded player pages for MP4 addresses after Firefox grants access. |
| **Stop** | Stop the MP4 operation and keep the results already found. |
| **Save MP4 links** | Download a deduplicated MP4 address list with the original query strings. |
| **Save unresolved links** | Export video pages still unresolved after a batch, including pages left unscanned when stopped. |

If an embedded player requires interaction, open the player normally and use **Enable playback capture**. On the video tab, press **Ctrl+Shift+E** on Windows or Linux to open Firefox’s **Network** panel, then start playback. Switch to **MP4 Links** in Developer Tools. Use **Read Network log** to check again, **Copy** to copy the captured addresses, or **Save MP4 links** to export them.

A host can expire signed URLs or require the original browsing session. A player that delivers only HLS or DASH segments may have no standalone MP4. If the batch finds nothing, confirm that the item page plays in Firefox, check the player and CDN host settings, and retry from the original source tab.

## Tab access and permissions

- **Allow access to this site** restores scanning when Firefox drops temporary access after a reload or navigation.
- **Go to listing tab** returns to the source so you can click the extension icon again.
- **Resolve MP4 batch** uses optional network observation for the job’s playback tab and the approved hosts.
- **Enable playback capture** lets the Developer Tools panel read the inspected tab’s network log.
- You can manage optional site permissions from Firefox’s Add-ons Manager at `about:addons`.
