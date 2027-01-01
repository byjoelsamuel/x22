<p align="center">
  <img src="web/public/icons/icon-192.png" width="96" alt="x22 icon" />
</p>

<h1 align="center">x22</h1>

<p align="center">
  A music player with a 10-band EQ, IEM tuning and a dithered pastel look, for Android, Windows, Samsung TVs and the browser.
</p>

<p align="center">
  <a href="https://github.com/byjoelsamuel/x22/releases/latest/download/x22-android.apk">
    <img alt="Download for Android" src="https://img.shields.io/badge/Download-Android%20APK-c9b8f0?style=for-the-badge&logo=android&logoColor=1a1626&labelColor=fff1ba" />
  </a>
  <a href="https://github.com/byjoelsamuel/x22/releases/latest/download/x22-windows.exe">
    <img alt="Download for Windows" src="https://img.shields.io/badge/Download-Windows-bfe3d0?style=for-the-badge&labelColor=fff1ba" />
  </a>
  <a href="tv/README.md">
    <img alt="Get it on a Samsung TV" src="https://img.shields.io/badge/Get%20it-Samsung%20TV-f6c6d0?style=for-the-badge&labelColor=fff1ba" />
  </a>
  <br/>
  <sub><a href="https://github.com/byjoelsamuel/x22/releases">All releases</a></sub>
</p>

---

## What it does

- 10-band EQ with presets and IEM profiles
- Controls for YouTube Music and your other music apps on Android and Windows, plus a home-screen widget
- Vinyl mode: the player as a turntable you can spin
- Ten colour themes, or your own
- Optional homelab: lossless streaming, uploads from your phone and your YouTube Music playlists

## How it works

<p align="center">
  <img src="docs/how-it-works.svg" alt="x22 audio chain, control of other music apps on Android, and the optional homelab with Caddy, Navidrome and the uploader" />
</p>

## Android app

1. Download **x22-android.apk** from the [latest release](https://github.com/byjoelsamuel/x22/releases/latest) and open it. Android will ask you to allow installs from your browser.
2. *(Homelab only)* Install the mkcert CA on the phone (see [the certificate guide](deploy/certs/README.md)), then connect to `https://192.168.0.100`.

**Widget:** long-press your home screen → *Widgets* → **x22 player**.

## Windows app

1. Download **x22-windows.exe** from the [latest release](https://github.com/byjoelsamuel/x22/releases/latest) and open it. If Windows says it protected your PC, choose *More info → Run anyway* (the app isn't signed with a paid certificate).
2. Connect to your Navidrome with the address you use in the browser, e.g. `http://192.168.0.100:4533`.

It plays your homelab in lossless with the EQ, and your keyboard's media keys work. Importing songs goes through the homelab's `https://` address instead, which needs the [mkcert CA](deploy/certs/README.md) on the PC.

## Samsung TV app

For 2024 and newer Samsung TVs. It plays your homelab and works with the remote. Loading it takes a free Samsung certificate: see [the TV guide](tv/README.md).

## Set up the homelab (optional)

You need Docker and Docker Compose, an existing Navidrome, and [mkcert](https://github.com/FiloSottile/mkcert).

1. **Make the certificate.** Follow [`deploy/certs/README.md`](deploy/certs/README.md), then trust the CA on your phone.
2. **Configure:**

   ```bash
   cd deploy && cp .env.example .env
   ```

   Edit `.env`. At minimum set `MUSIC_DIR` (the folder Navidrome scans) and `PUID`/`PGID` (its owner, from `id`).
3. **Start:**

   ```bash
   docker compose up -d --build
   ```

4. Open **https://192.168.0.100**, choose **Connect** and log in with your Navidrome account. Leave *Server* empty.
5. **Install:** in Chrome, use *⋮ → Install app*; in Safari, use *Share → Add to Home Screen*.

**Updating the homelab side** (do this for security fixes; the phone app updates itself):

```bash
git pull && docker compose up -d --build
```

**iPhone:** trust the certificate first (see [certs/README.md](deploy/certs/README.md)), then add x22 to the Home Screen from Safari. You get the player, EQ and library. Following other apps such as YouTube Music, and widgets, don't work there because iOS doesn't allow them.

To rescan after uploads, your Navidrome user must be an admin. Otherwise, new songs show up on Navidrome's next scheduled scan.

## Import YouTube Music playlists

Go to **Import → Playlists**. x22 recreates the playlist in Navidrome from songs already in your library. Missing songs get Bandcamp and Qobuz links, so you can add lossless copies through **Import → Files**. Nothing is downloaded from YouTube.

- **Paste a list** (`Artist - Title` per line): works right away.
- **Takeout file**: export *YouTube and YouTube Music* from [Google Takeout](https://takeout.google.com) and pick `music library songs.csv` or a file from `playlists/`.
- **Playlist link**: needs a free API key. In [Google Cloud Console](https://console.cloud.google.com/apis/library/youtube.googleapis.com), create a project, enable *YouTube Data API v3*, then go to *Credentials → Create API key*. Put it in `deploy/.env` as `YOUTUBE_API_KEY=` and run `docker compose up -d`. The playlist must be public or unlisted.

## Troubleshooting

- **"Install app" doesn't appear.** The page must be HTTPS with a trusted cert. Check the padlock, and install the mkcert CA on that device.
- **Dither options are greyed out.** The audio dither needs HTTPS (it runs in an AudioWorklet).
- **A track won't play on iPhone.** Safari can't decode some formats (e.g. Opus in older iOS, APE, WavPack). Pick a bitrate cap in *Settings → Streaming quality* so Navidrome transcodes.
- **The Import tab says the uploader isn't reachable.** Run `docker compose ps` and `docker compose logs uploader`.

## Develop

```bash
cd web && npm install && npm run dev
```

Point the dev server at your servers in `web/.env.local`:

```
NAVIDROME_URL=http://192.168.0.100:4533
UPLOADER_URL=http://192.168.0.100:4600
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on your LAN |
| `cd desktop && npm install && npm start` | The Windows app, from source |
| `cd desktop/media && cargo build --release` | The helper that follows other players (Windows only) |
| `cd tv && npm install && npm run dev` | The Samsung TV app in a browser (needs `npm install` in `web` too) |
| `npm test` | Unit tests (web and tv: Vitest, uploader: `node --test`) |
| `npm run lint` | ESLint |
| `npm run build` | Production build + service worker |
| `python3 scripts/make-icon.py` | Regenerate the dithered icons (`--android <res>` for Android) |

<details>
<summary><b>Publishing a release</b></summary>

Add `.github/releases/vX.Y.Z.md`, then push the tag `vX.Y.Z`. CI builds the signed APK, the Windows installer and the TV app and publishes them. Signing needs four repository secrets, created once:

```bash
keytool -genkey -v -keystore x22.jks -alias x22 -keyalg RSA -keysize 2048 -validity 10000
```

```bash
base64 -w0 x22.jks
```

| Secret | Value |
| --- | --- |
| `X22_KEYSTORE_BASE64` | output of the `base64` command above |
| `X22_KEYSTORE_PASSWORD` | keystore password |
| `X22_KEY_ALIAS` | `x22` |
| `X22_KEY_PASSWORD` | key password |

Build locally with the Android SDK and JDK 21:

```bash
cd web && npm run android:apk
```

</details>
