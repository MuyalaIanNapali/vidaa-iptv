# VIDAA IPTV (HTML5)

A lightweight browser-based IPTV interface for testing on a Hisense VIDAA TV. It loads the public iptv-org M3U playlist, parses channel names/groups/logos, supports search and category filtering, and plays selected URLs through HTML5 video with an HLS.js fallback.

## Important compatibility notes

- This is an HTML5 web application, **not an Android APK** and not a signed/native VIDAA package.
- GitHub Pages hosting makes it available as a website. It does not automatically install it into the TV's VIDAA home screen.
- VIDAA browser capabilities vary by TV model and firmware. Test on the actual TV.
- Some playlist entries may be offline, geo-restricted, blocked by their provider, or use codecs/protocols unsupported by the TV.
- The iptv-org playlist aggregates publicly listed streams. Inclusion does not guarantee that a stream is authorised in every territory. Use streams you are entitled to watch.
- HLS.js requires Media Source Extensions (MSE). If the TV supports native HLS but not MSE, the app uses the browser's native video path. If neither works, that stream will not play in this browser.

## Files

- `index.html` – application layout and script loading
- `css/style.css` – TV-friendly dark interface
- `js/m3u-parser.js` – M3U `#EXTINF` parser
- `js/app.js` – playlist loading, categories, search, remote keys and playback

## Deploy to GitHub Pages

1. Create a GitHub repository, for example `vidaa-iptv`.
2. Upload the contents of this folder to the repository root. `index.html` must be at the root.
3. Open repository **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch `main` and folder `/ (root)`, then Save.
6. Wait for GitHub Pages to publish. The site URL will look like:
   `https://YOUR-USERNAME.github.io/vidaa-iptv/`
7. Open that HTTPS URL on a computer first, then on the Hisense TV browser if it has one.

## Test on a computer first

1. Open the deployed URL in a modern browser.
2. Confirm the playlist loads and the category counts appear.
3. Search for a channel name.
4. Select a channel and test playback.
5. Test arrow keys, Enter, Escape/Backspace and `F` for full screen.
6. Open browser Developer Tools → Console if the playlist fails; inspect network and media errors.

For local testing, run a static server from this folder, e.g.:
`python -m http.server 8000`
Then open `http://localhost:8000/`. Do not use `file://` because browser fetch restrictions can block playlist loading.

## Test on the Hisense VIDAA TV

1. Connect the TV to the internet.
2. Open its built-in browser, if available.
3. Enter the published GitHub Pages HTTPS address.
4. Wait for the channel list to load.
5. Use the remote arrows to move through channels and OK/Enter to play.
6. Try several different channels; one failing stream does not mean the whole app is broken.
7. Test the full-screen button and the TV's Back key.

If the TV has no browser or the browser cannot run this page, this GitHub Pages deployment cannot by itself install a native VIDAA app. You would need the relevant VIDAA developer/partner distribution route or use an external streaming device.

## Troubleshooting

### Playlist does not load
- Check internet access and TV date/time.
- Try the page on a computer/mobile on the same network.
- Check whether the TV browser supports `fetch()` and cross-origin requests.
- The playlist is large; older TVs may run out of memory or take a long time to parse it.

### A channel does not play
- Try another channel.
- The stream may be offline, geo-restricted, or require a format/codec the TV does not support.
- Some streams use formats other than HLS. HLS.js does not make every format playable.
- Autoplay may be blocked; press Play on the video controls.

### Logos are missing
- Some playlist entries do not provide a logo.
- The logo host may block external image requests or be unavailable.

## Customisation

The playlist URL is defined at the top of `js/app.js` as `PLAYLIST_URL`. Replace it with another M3U URL only if you have permission to use that playlist.


## V2 playback diagnostics

This version adds a **Playback diagnostics** panel below the player and a Retry button.

When a channel fails:
1. Open **Playback diagnostics** below the video.
2. Copy the full diagnostic text (or take a screenshot).
3. Share it when reporting a failed channel.

For HLS.js playback, diagnostics include the HLS error type, detail, fatal flag, and HTTP status when the browser exposes one. For native playback, diagnostics include the browser MediaError code, `networkState`, and `readyState`.

Important: browsers deliberately hide some cross-origin/network details. A diagnostic may say that the source is unsupported or the request failed without exposing the server's exact response. This app does not bypass CORS, authentication, geo-restrictions, or broadcaster access controls.

## Self-host on an old Android phone

1. Install Termux and Termux:Boot from F-Droid, and open each once.
2. In Termux: `pkg install nginx openssh rsync curl cronie termux-services`, add your public key to `~/.ssh/authorized_keys`, then run `sshd`.
3. On the laptop: `server/deploy.sh <phone-ip>` (uses `~/.ssh/iptv_phone`; set `IPTV_KEY` for another key).
4. Open `http://<phone-ip>:8080/` on the TV.

The phone caches the playlist every 6 hours. If the local copy is missing, the app loads the public playlist. Reserve the phone's IP address on your router so it does not change.
