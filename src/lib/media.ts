/**
 * Shared media helpers used by the app shell and the player.
 */

export interface ResumeEntry {
  time: number;
  duration: number;
  updatedAt: number;
}

const RESUME_PREFIX = 'elite_player_resume:';

function safeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function keyFor(url: string): string {
  let hash = 0;
  for (let i = 0; i < url.length; i += 1) {
    hash = (hash << 5) - hash + url.charCodeAt(i);
    hash |= 0;
  }
  return `${RESUME_PREFIX}${Math.abs(hash).toString(36)}`;
}

export function getResume(url: string): ResumeEntry | null {
  const store = safeStorage();
  if (!store) return null;
  try {
    const raw = store.getItem(keyFor(url));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ResumeEntry;
    if (!parsed || typeof parsed.time !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveResume(url: string, time: number, duration: number): void {
  const store = safeStorage();
  if (!store || !Number.isFinite(time) || !Number.isFinite(duration) || duration <= 0) return;
  try {
    store.setItem(
      keyFor(url),
      JSON.stringify({ time, duration, updatedAt: Date.now() } satisfies ResumeEntry),
    );
  } catch {
    /* storage full / private mode — resume is a nice-to-have */
  }
}

export function clearResume(url: string): void {
  safeStorage()?.removeItem(keyFor(url));
}

/** 0-100 value for resume progress bars. */
export function resumePercent(entry: ResumeEntry | null): number {
  if (!entry || !entry.duration) return 0;
  return Math.max(0, Math.min(100, (entry.time / entry.duration) * 100));
}

export function formatTime(time: number): string {
  if (!Number.isFinite(time) || time < 0) return '0:00';
  const h = Math.floor(time / 3600);
  const m = Math.floor((time % 3600) / 60);
  const s = Math.floor(time % 60);
  return h > 0
    ? `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
    : `${m}:${s.toString().padStart(2, '0')}`;
}

export type StreamFormat = 'HLS' | 'DASH' | 'MP4' | 'MKV' | 'WEBM' | 'MPEG-TS' | 'FLV' | 'TORRENT' | 'IPTV' | 'STREAM';

export function detectFormat(url: string): StreamFormat {
  const clean = url.split('?')[0].split('#')[0].toLowerCase();
  if (clean.startsWith('magnet:') || clean.endsWith('.torrent')) return 'TORRENT';
  if (clean.endsWith('.m3u8')) return 'HLS';
  if (clean.endsWith('.mpd')) return 'DASH';
  if (clean.endsWith('.m3u') || clean.endsWith('.m3u_plus')) return 'IPTV';
  if (clean.endsWith('.mp4') || clean.endsWith('.m4v') || clean.endsWith('.mov')) return 'MP4';
  if (clean.endsWith('.mkv')) return 'MKV';
  if (clean.endsWith('.webm')) return 'WEBM';
  if (clean.endsWith('.ts') || clean.endsWith('.mts') || clean.endsWith('.m2ts')) return 'MPEG-TS';
  if (clean.endsWith('.flv')) return 'FLV';
  if (clean.includes('m3u8')) return 'HLS';
  if (clean.includes('mpd')) return 'DASH';
  return 'STREAM';
}

export function formatLabel(format: StreamFormat): string {
  switch (format) {
    case 'HLS':
      return 'HLS / m3u8';
    case 'DASH':
      return 'DASH / mpd';
    case 'MPEG-TS':
      return 'MPEG-TS';
    case 'IPTV':
      return 'IPTV playlist';
    case 'TORRENT':
      return 'WebTorrent';
    case 'MP4':
      return 'MP4';
    case 'MKV':
      return 'MKV';
    case 'WEBM':
      return 'WebM';
    case 'FLV':
      return 'FLV';
    default:
      return 'Direct stream';
  }
}

export function relativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}
