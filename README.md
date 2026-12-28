# List-Link-Exporter

**Link List Exporter** is a Firefox extension by EvelK. It collects links from website listings, exports deduplicated text lists and can resolve direct MP4 addresses from video pages in batches.

## Install

Use Firefox 140 or later. Download the ZIP for the version you want, open `about:debugging` → **This Firefox** → **Load Temporary Add-on**, and select the ZIP. This temporary add-on needs to be loaded again after Firefox restarts. See the [user guide](USER-GUIDE.md) for installation, settings and examples.

## Release archive

| Version | Main change | Original Firefox ZIP |
| --- | --- | --- |
| 1.2.0 | Automated MP4 batch resolver with one muted playback tab and an unresolved-page export | [ZIP](releases/link-list-exporter-firefox-1.2.0.zip) |
| 1.1.1 | MP4 filenames in query parameters and detection of the active video source | [ZIP](releases/link-list-exporter-firefox-1.1.1.zip) |
| 1.1.0 | MP4 scanning, hoster selection and a Firefox Developer Tools capture panel | [ZIP](releases/link-list-exporter-firefox-1.1.0.zip) |
| 1.0.2 | Automatic page-number detection from a sample listing URL | [ZIP](releases/link-list-exporter-firefox-1.0.2.zip) |
| 1.0.1 | Listing-tab access recovery and validation of the example item URL | [ZIP](releases/link-list-exporter-firefox-1.0.1.zip) |
| 1.0.0 | Initial listing scan, link filters and text export | [ZIP](releases/link-list-exporter-firefox-1.0.0.zip) |

See the [changelog](CHANGELOG.md) for version details and [SHA-256 checksums](releases/SHA256SUMS.txt) for the archived ZIPs. The [extension directory](extension/) contains the current source and can be loaded in Firefox by selecting its `manifest.json`.
