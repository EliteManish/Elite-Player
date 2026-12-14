# Elite Player integration guide

Elite Player is a high-performance web-based video player built with React, Tailwind CSS, HLS.js,
dash.js and mpegts.js. It plays HLS (.m3u8), DASH (.mpd), MP4, MKV, WebM, MPEG-TS, FLV, IPTV
playlists and WebTorrent streams, with a cinematic glass UI.

Live: https://elitemanish.github.io/Elite-Player/ (mirror: https://elite-player.pages.dev)

## 1. Using in React projects

If you are building a React application, import the `Player` component directly.

### Prerequisites
```bash
npm install hls.js dashjs mpegts.js lucide-react motion clsx tailwind-merge
```

### Basic usage
```tsx
import { Player } from './components/Player';

function MyVideoPage() {
  return (
    <div className="w-full max-w-4xl mx-auto aspect-video">
      <Player
        url="https://example.com/video.m3u8"
        title="Sample Video"
        category="Entertainment"
        poster="https://example.com/thumbnail.jpg"
      />
    </div>
  );
}
```

### Props
| Prop | Type | Description |
|------|------|-------------|
| `url` | `string` | The video stream or file URL (M3U8, MPD, MP4, TS, ...) |
| `title` | `string` (optional) | Title shown in the player header |
| `category` | `string` (optional) | Subtitle or category shown below the title |
| `poster` | `string` (optional) | Thumbnail shown before playback |
| `language` | `string` (optional) | Fallback audio-track label |
| `onReady`, `onPlay`, `onPause`, `onEnded` | `function` | Playback lifecycle callbacks |
| `onTimeUpdate` | `(seconds: number) => void` | Progress callback |
| `onFullscreenChange` | `(isFullscreen: boolean) => void` | Fullscreen callback |
| `onQualityChange` | `(level: number) => void` | Quality switch callback |
| `onError` | `function` | Playback error callback |

## 2. Using from plain HTML/JS (embed)

The app reads `url` and `title` query parameters, so any page can embed it:

```html
<iframe
  src="https://elite-player.pages.dev/?url=VIDEO_URL&title=VIDEO_TITLE"
  width="100%"
  height="500px"
  frameborder="0"
  allowfullscreen
  allow="autoplay; encrypted-media; picture-in-picture"
></iframe>
```

The app's own **Share** button builds exactly this link for the current stream.

## 3. Advanced features

- **Resume watching**: progress per stream is stored in `localStorage`, shown on library cards and
  offered as *Start over* when you re-open a stream.
- **Subtitles**: embedded HLS caption tracks, plus external `.vtt` / `.srt` URLs (SRT is converted
  to WebVTT in the browser; the host must allow CORS).
- **Audio tracks**: multi-language audio switching for HLS.
- **Keyboard shortcuts**: `Space`/`K` play-pause, `J`/`L` ±10s, `←`/`→` ±10s (Shift ±30s),
  `↑`/`↓` volume, `M` mute, `F` fullscreen, `C` captions, `P` picture-in-picture, `0-9` jump.
- **Picture-in-Picture** and fullscreen with landscape lock on mobile.
- **Resize modes**: Contain, Cover, Fill.
- **Playback speed**: 0.5x – 2x.
- **Brilliant Mode**: deeper black levels for OLED screens.

## 4. Browser SDK

`npm run build` also emits `dist/sdk/elite-player.min.js` (UMD), `elite-player.es.js` and
`elite-player.min.css`:

```html
<link rel="stylesheet" href="/sdk/elite-player.min.css" />
<div id="player" style="width:100%;max-width:800px;aspect-ratio:16/9"></div>
<script src="/sdk/elite-player.min.js"></script>
<script>
  const player = ElitePlayer.create('#player', {
    source: 'https://example.com/video.m3u8',
    title: 'Demo'
  });
  player.on('timeupdate', (t) => console.log(t));
</script>
```

## 5. Build & deploy

```bash
npm install
npm run dev          # Express + Vite middleware on http://localhost:3000
npm run lint         # TypeScript check
npm run build        # app + SDK + server bundle into dist/
npx vite preview     # verify the production build
NODE_ENV=production npm start   # serve dist/ from the Express server
```

Pushing to `main` deploys automatically through `.github/workflows/deploy-pages.yml`
(`npm ci` → `npm run build` → GitHub Pages). Vite uses a relative `base`, so the same build works at
a domain root and under `/Elite-Player/`. Any static host works with build `npm run build` and
output `dist`.

> Note: the front end is a static SPA. The `/api/proxy` route only exists when you run the Express
> server (`npm run dev` / `npm start`); on static hosting, streams must allow CORS or be reachable
> directly.

## 6. Custom styling (Tailwind)

The player is styled with Tailwind CSS classes. Change the accent color in `src/index.css`:

```css
/* src/index.css */
@theme {
  --color-blue-500: #3b82f6; /* change to your brand color */
}
```
