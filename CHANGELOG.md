# Changelog

## 1.2.0

- Added **Resolve MP4 batch** to scan markup and automatically try unresolved players in a reusable muted Firefox tab.
- Added scoped CDN capture and a separate export for unresolved video pages.
- Prefills the batch CDN host for the supported examples and lets users supply additional HTTPS hostnames.

## 1.1.1

- Recognizes MP4 filenames in URLs such as `remote_control.php?file=clip.mp4` and preserves signed query strings.
- Reads the active video source when scanning the currently open video page.

## 1.1.0

- Added **Find MP4s**, embedded hoster discovery and a text export for direct MP4 links.
- Added a Firefox Developer Tools panel for capturing MP4 network requests during playback.

## 1.0.2

- Detects the page number in a sample listing URL and converts it to `{page}`.
- Preserves sorting and other query parameters during numbered scans.

## 1.0.1

- Added site-specific permission recovery when Firefox loses access to the listing tab.
- Validates that the example item URL points to an item rather than one of the listing pages being scanned.

## 1.0.0

- Initial Firefox release by EvelK.
- Scans the open page, pasted listing URLs and numbered page ranges.
- Filters matching links and exports a deduplicated text list.
