# Elite Player

A universal, browser-based video player with a cinematic glass UI. Paste any stream link and play it
with adaptive quality, audio-track switching, subtitles, resume-watching and keyboard shortcuts.

**Live:** https://elitemanish.github.io/Elite-Player/ · https://elite-player.pages.dev

## Formats

| Format | Extension / scheme |
| --- | --- |
| HLS | `.m3u8` (HLS.js, with level + audio + subtitle tracks) |
| DASH | `.mpd` (dash.js) |
| Progressive | `.mp4`, `.m4v`, `.mov`, `.mkv`, `.webm` |
| MPEG-TS / FLV | `.ts`, `.flv` (mpegts.js) |
| IPTV | `.m3u` playlists |
| P2P | `.torrent`, `magnet:` links (WebTorrent) |

## Features

- **Resume watching** — progress is saved per stream in `localStorage`, with a "start over" prompt.
- **Subtitles** — embedded HLS caption tracks, plus external `.vtt` / `.srt` URLs (SRT is converted in-browser).
- **Audio tracks** — multi-language HLS audio switching.
- **Keyboard shortcuts** — Space/K, J/L, arrows, M, F, C, P, 0–9.
- **Picture-in-Picture**, fullscreen with landscape lock, playback speed, resize modes.
- **Deep links** — `?url=…&title=…` opens the player directly, and the Share button copies that link.
- **Browser SDK** — `dist/sdk/elite-player.min.js` (UMD + ES builds).
- **Optional proxy** — `GET /api/proxy?url=…` when running the Express server.

## Develop

```bash
npm install
npm run dev        # Express + Vite middleware on http://localhost:3000
npm run lint       # TypeScript check
npm run build      # app + SDK + server bundle into dist/
npx vite preview   # preview the production build
```

The Node server also serves the built app in production: `NODE_ENV=production npm start`.

## Deploy

`main` auto-deploys to GitHub Pages through `.github/workflows/deploy-pages.yml`
(`npm ci` → `npm run build` → publish `dist`). Vite uses a relative `base`, so the same artifact
works at a domain root and under `/Elite-Player/`. Any static host (Cloudflare Pages, Netlify,
Vercel) works with build command `npm run build` and output directory `dist`.

See [DOCUMENTATION.md](DOCUMENTATION.md) and the in-app Docs for integration details.
