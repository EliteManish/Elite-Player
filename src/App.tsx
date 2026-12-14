import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Player } from './components/Player';
import { Docs } from './components/Docs';
import {
  Tv, ShieldAlert, ArrowLeft, Play, History, Link as LinkIcon, Trash2, Search,
  Book, Github, Sparkles, Copy, Check, Zap, Radio, Clapperboard, ArrowUpRight,
  ClipboardPaste, X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import {
  clearResume, detectFormat, formatLabel, formatTime, getResume, relativeTime,
  resumePercent,
} from './lib/media';

interface PlayHistory {
  id: string;
  url: string;
  name: string;
  timestamp: number;
}

const GITHUB_URL = 'https://github.com/EliteManish/Elite-Player';
const DEMO_STREAM = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

const FORMATS = ['HLS', 'DASH', 'MP4', 'MKV', 'MPEG-TS', 'IPTV', 'TORRENT'] as const;

const formatAccent: Record<string, string> = {
  HLS: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
  DASH: 'text-purple-400 bg-purple-500/10 border-purple-500/20',
  MP4: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
  MKV: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
  WEBM: 'text-teal-400 bg-teal-500/10 border-teal-500/20',
  'MPEG-TS': 'text-orange-400 bg-orange-500/10 border-orange-500/20',
  FLV: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
  IPTV: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/20',
  TORRENT: 'text-fuchsia-400 bg-fuchsia-500/10 border-fuchsia-500/20',
  STREAM: 'text-white/60 bg-white/5 border-white/10',
};

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.startsWith('magnet:') ? 'magnet link' : 'local file';
  }
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<PlayHistory[]>([]);
  const [selectedVideo, setSelectedVideo] = useState<PlayHistory | null>(null);
  const [inputUrl, setInputUrl] = useState('');
  const [inputName, setInputName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showDocs, setShowDocs] = useState(false);
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [refreshedAt, setRefreshedAt] = useState(0);
  const urlInputRef = useRef<HTMLInputElement>(null);

  // Initialize history + deep links (?url=...&title=...)
  useEffect(() => {
    const savedHistory = localStorage.getItem('elitetv_history');
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (e) {
        console.error('Error parsing saved history', e);
      }
    }

    const params = new URLSearchParams(window.location.search);
    const sharedUrl = params.get('url');
    if (sharedUrl) {
      const sharedName = params.get('title') || sharedUrl.split('/').pop()?.split('?')[0] || 'Shared stream';
      const entry: PlayHistory = {
        id: crypto.randomUUID(),
        url: sharedUrl,
        name: sharedName,
        timestamp: Date.now(),
      };
      setSelectedVideo(entry);
      setHistory((prev) => [entry, ...prev.filter((h) => h.url !== sharedUrl)].slice(0, 50));
    }

    setLoading(false);
  }, []);

  // Persist history to localStorage
  useEffect(() => {
    if (!loading) {
      localStorage.setItem('elitetv_history', JSON.stringify(history));
    }
  }, [history, loading]);

  const handlePlayUrl = (url: string, name?: string) => {
    if (!url.trim()) return;

    setError(null);
    const trimmed = url.trim();
    const videoName = name?.trim() || trimmed.split('/').pop()?.split('?')[0] || 'Unnamed stream';

    const newEntry: PlayHistory = {
      id: crypto.randomUUID(),
      url: trimmed,
      name: videoName,
      timestamp: Date.now(),
    };

    setSelectedVideo(newEntry);
    setHistory((prev) => [newEntry, ...prev.filter((h) => h.url !== trimmed)].slice(0, 50));
  };

  const handleRemoveHistory = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const target = history.find((h) => h.id === id);
    if (target) clearResume(target.url);
    setHistory((prev) => prev.filter((h) => h.id !== id));
    if (selectedVideo?.id === id) setSelectedVideo(null);
  };

  const clearHistory = () => {
    if (confirm('Clear your entire watch history? Saved progress will be deleted too.')) {
      history.forEach((h) => clearResume(h.url));
      setHistory([]);
    }
  };

  const pasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text?.trim()) {
        setInputUrl(text.trim());
        setError(null);
        urlInputRef.current?.focus();
      }
    } catch {
      setError('Clipboard access was blocked by your browser. Paste the link manually.');
      urlInputRef.current?.focus();
    }
  };

  const copyShareLink = async (video: PlayHistory) => {
    const url = `${window.location.origin}${window.location.pathname}?url=${encodeURIComponent(video.url)}&title=${encodeURIComponent(video.name)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy the link — your browser blocked clipboard access.');
    }
  };

  const resumeFor = (url: string) => getResume(url);

  const filteredHistory = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter((item) => item.name.toLowerCase().includes(q) || item.url.toLowerCase().includes(q));
  }, [history, query]);

  const completedCount = useMemo(
    () => history.filter((h) => { const r = getResume(h.url); return r && r.duration > 0 && r.time > r.duration - 20; }).length,
    [history, refreshedAt],
  );

  if (loading) {
    return (
      <div className="h-screen w-screen bg-[#050505] flex items-center justify-center">
        <motion.div
          animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="text-blue-500 flex flex-col items-center gap-4"
        >
          <Tv size={64} />
          <p className="text-white/20 font-bold uppercase tracking-widest text-xs">Initializing player</p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans antialiased selection:bg-blue-500/30">
      {/* Ambient background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[720px] h-[720px] bg-blue-600/10 blur-[140px] rounded-full" />
        <div className="absolute bottom-0 right-0 w-[420px] h-[420px] bg-indigo-600/10 blur-[120px] rounded-full" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(59,130,246,0.08),transparent_55%)]" />
      </div>

      <div className="relative flex flex-col min-h-screen">
        {/* Header */}
        <header className="sticky top-0 z-30 border-b border-white/5 bg-[#050505]/80 backdrop-blur-xl">
          <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-3">
            <button
              className="flex items-center gap-3 group"
              onClick={() => { setSelectedVideo(null); setShowDocs(false); }}
            >
              <span className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center shadow-lg shadow-blue-600/30 group-hover:shadow-blue-500/40 transition-shadow">
                <Tv size={19} />
              </span>
              <span className="flex flex-col items-start leading-none">
                <span className="text-sm font-black tracking-tight uppercase">Elite Player</span>
                <span className="text-[9px] uppercase tracking-[0.18em] text-white/30 mt-1">universal streams</span>
              </span>
            </button>

            <div className="flex items-center gap-2">
              <a
                href={GITHUB_URL}
                target="_blank"
                rel="noreferrer"
                className="hidden sm:flex items-center gap-2 h-9 px-3 rounded-xl bg-white/5 border border-white/5 text-[11px] font-bold uppercase tracking-widest text-white/50 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Github size={14} /> GitHub
              </a>
              <button
                onClick={() => { setShowDocs(!showDocs); setSelectedVideo(null); }}
                className={cn(
                  'flex items-center gap-2 h-9 px-3 rounded-xl text-[11px] font-black uppercase tracking-widest transition-all',
                  showDocs
                    ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                    : 'bg-white/5 border border-white/5 text-white/50 hover:text-white hover:bg-white/10',
                )}
              >
                <Book size={14} />
                <span className="hidden xs:inline">Docs</span>
                <span className="xs:hidden">Docs</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1">
          <AnimatePresence mode="wait">
            {showDocs ? (
              <Docs key="docs" onBack={() => setShowDocs(false)} />
            ) : selectedVideo ? (
              <motion.section
                key="player"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="max-w-6xl mx-auto px-4 md:px-8 py-5 md:py-8"
              >
                {/* Player top bar */}
                <div className="flex flex-wrap items-center gap-3 mb-4 md:mb-6">
                  <button
                    onClick={() => { setSelectedVideo(null); setRefreshedAt(Date.now()); }}
                    className="p-2.5 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 text-white/60 hover:text-white transition-colors"
                    title="Back to library"
                  >
                    <ArrowLeft size={18} />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="text-base md:text-xl font-bold truncate max-w-[65vw] md:max-w-xl">{selectedVideo.name}</h1>
                      <span className={cn('text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md border', formatAccent[detectFormat(selectedVideo.url)] || formatAccent.STREAM)}>
                        {formatLabel(detectFormat(selectedVideo.url))}
                      </span>
                    </div>
                    <p className="text-[10px] md:text-xs text-white/30 truncate mt-0.5">{selectedVideo.url}</p>
                  </div>

                  <button
                    onClick={() => copyShareLink(selectedVideo)}
                    className="flex items-center gap-2 h-9 px-3 rounded-xl bg-white/5 border border-white/5 text-[11px] font-bold uppercase tracking-widest text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    {copied ? 'Copied' : 'Share'}
                  </button>
                  <a
                    href={selectedVideo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="hidden sm:flex items-center gap-2 h-9 px-3 rounded-xl bg-white/5 border border-white/5 text-[11px] font-bold uppercase tracking-widest text-white/50 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <ArrowUpRight size={14} /> Source
                  </a>
                </div>

                <div className="relative w-full aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl shadow-black/60 ring-1 ring-white/5">
                  <Player
                    url={selectedVideo.url}
                    title={selectedVideo.name}
                    onError={(err) => {
                      console.error('Player runtime error:', err);
                      setError('Unable to play this stream. The link may be expired, invalid, or blocked by CORS.');
                    }}
                    onPause={() => setRefreshedAt(Date.now())}
                    onEnded={() => setRefreshedAt(Date.now())}
                  />
                </div>

                {/* Stream details */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 md:mt-6">
                  <InfoTile label="Format" value={formatLabel(detectFormat(selectedVideo.url))} icon={<Clapperboard size={15} />} />
                  <InfoTile label="Source" value={hostOf(selectedVideo.url)} icon={<LinkIcon size={15} />} />
                  <InfoTile
                    label="Saved progress"
                    value={(() => { const r = resumeFor(selectedVideo.url); return r ? formatTime(r.time) : 'New stream'; })()}
                    icon={<History size={15} />}
                  />
                  <InfoTile label="Opened" value={relativeTime(selectedVideo.timestamp)} icon={<Zap size={15} />} />
                </div>

                {history.length > 1 && (
                  <div className="mt-8 md:mt-10">
                    <h2 className="text-[10px] font-black uppercase tracking-[0.18em] text-white/30 mb-3">Up next in your history</h2>
                    <div className="flex gap-3 overflow-x-auto custom-scrollbar pb-2">
                      {history.filter((h) => h.id !== selectedVideo.id).slice(0, 8).map((item) => {
                        const progress = resumeFor(item.url);
                        return (
                          <button
                            key={item.id}
                            onClick={() => handlePlayUrl(item.url, item.name)}
                            className="w-56 shrink-0 text-left p-3 rounded-2xl bg-white/[0.03] border border-white/5 hover:border-blue-500/30 hover:bg-white/[0.06] transition-colors"
                          >
                            <p className="text-sm font-bold truncate">{item.name}</p>
                            <p className="text-[10px] uppercase tracking-widest text-white/25 truncate mt-1">{hostOf(item.url)}</p>
                            {progress && (
                              <span className="block h-1 bg-white/10 rounded-full mt-2 overflow-hidden">
                                <span className="block h-full bg-blue-500" style={{ width: `${resumePercent(progress)}%` }} />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.section>
            ) : (
              <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {/* Hero */}
                <section className="relative px-5 md:px-8 pt-12 pb-14 md:pt-20 md:pb-16">
                  <div className="max-w-3xl mx-auto text-center">
                    <motion.div
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-white/10 bg-white/[0.04] text-[10px] font-black uppercase tracking-[0.18em] text-white/50 mb-7"
                    >
                      <Sparkles size={12} className="text-blue-400" />
                      HLS · DASH · IPTV · Torrent
                    </motion.div>

                    <motion.h1
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.05 }}
                      className="text-4xl sm:text-5xl md:text-7xl font-black tracking-tighter leading-[0.95]"
                    >
                      One player.
                      <br />
                      <span className="bg-gradient-to-r from-blue-400 via-sky-400 to-indigo-400 bg-clip-text text-transparent">
                        Every stream.
                      </span>
                    </motion.h1>

                    <motion.p
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1 }}
                      className="mt-5 text-sm md:text-base text-white/40 max-w-xl mx-auto leading-relaxed"
                    >
                      Paste any video or playlist link. Adaptive quality, audio tracks, subtitles and
                      resume-watching — right in the browser.
                    </motion.p>

                    {/* URL form */}
                    <motion.form
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.15 }}
                      onSubmit={(e) => { e.preventDefault(); handlePlayUrl(inputUrl, inputName); }}
                      className="mt-9 text-left rounded-3xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-2.5 shadow-2xl shadow-black/40"
                    >
                      <div className="flex items-center gap-2">
                        <div className="pl-3 text-white/25">
                          <LinkIcon size={18} />
                        </div>
                        <input
                          ref={urlInputRef}
                          type="text"
                          inputMode="url"
                          placeholder="https://stream.example.com/movie.m3u8"
                          className="flex-1 min-w-0 h-12 bg-transparent outline-none text-sm md:text-base text-white placeholder:text-white/20 font-medium"
                          value={inputUrl}
                          onChange={(e) => setInputUrl(e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={pasteFromClipboard}
                          className="hidden sm:flex items-center gap-1.5 h-9 px-3 rounded-xl border border-white/10 text-[10px] font-black uppercase tracking-widest text-white/40 hover:text-white hover:bg-white/5 transition-colors"
                        >
                          <ClipboardPaste size={13} /> Paste
                        </button>
                      </div>

                      <div className="h-px bg-white/5 mx-2" />

                      <div className="flex flex-col sm:flex-row gap-2 p-1">
                        <input
                          type="text"
                          placeholder="Title (optional)"
                          className="flex-1 min-w-0 h-11 rounded-2xl bg-transparent px-3 outline-none text-sm text-white placeholder:text-white/20"
                          value={inputName}
                          onChange={(e) => setInputName(e.target.value)}
                        />
                        <button
                          type="submit"
                          disabled={!inputUrl.trim()}
                          className="h-11 px-6 rounded-2xl bg-blue-600 hover:bg-blue-500 disabled:bg-white/5 disabled:text-white/25 font-black uppercase tracking-widest text-[11px] flex items-center justify-center gap-2 transition-all active:scale-[0.98] shadow-lg shadow-blue-600/25"
                        >
                          <Play size={15} fill="currentColor" /> Start playing
                        </button>
                      </div>
                    </motion.form>

                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.25 }}
                      className="mt-6 flex flex-wrap items-center justify-center gap-2"
                    >
                      {FORMATS.map((f) => (
                        <span
                          key={f}
                          className={cn('text-[9px] font-black uppercase tracking-widest px-2.5 py-1 rounded-md border', formatAccent[f])}
                        >
                          {f}
                        </span>
                      ))}
                      <button
                        onClick={() => handlePlayUrl(DEMO_STREAM, 'Demo · Big Buck Bunny (HLS)')}
                        className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-white/30 hover:text-blue-400 transition-colors ml-1 px-2 py-1"
                      >
                        <Radio size={12} /> Try a demo stream
                      </button>
                    </motion.div>
                  </div>
                </section>

                {/* Library */}
                <section className="px-5 md:px-8 pb-20">
                  <div className="max-w-6xl mx-auto">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                      <div className="flex items-center gap-3">
                        <h2 className="text-lg md:text-xl font-bold tracking-tight">Your library</h2>
                        <span className="text-[10px] font-black uppercase tracking-widest text-white/25 px-2 py-0.5 rounded-md bg-white/5">
                          {history.length} {history.length === 1 ? 'stream' : 'streams'}
                        </span>
                        {completedCount > 0 && (
                          <span className="hidden sm:inline text-[10px] font-bold uppercase tracking-widest text-emerald-400/70">
                            {completedCount} finished
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        {history.length > 1 && (
                          <div className="relative flex-1 sm:flex-none">
                            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/25" />
                            <input
                              value={query}
                              onChange={(e) => setQuery(e.target.value)}
                              placeholder="Search history"
                              className="h-9 w-full sm:w-52 rounded-xl bg-white/5 border border-white/5 pl-9 pr-8 text-xs outline-none focus:border-blue-500/40 text-white placeholder:text-white/25"
                            />
                            {query && (
                              <button
                                onClick={() => setQuery('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-white/25 hover:text-white"
                              >
                                <X size={13} />
                              </button>
                            )}
                          </div>
                        )}
                        {history.length > 0 && (
                          <button
                            onClick={clearHistory}
                            className="flex items-center gap-1.5 h-9 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest text-white/30 hover:text-red-400 hover:bg-red-500/5 transition-colors"
                          >
                            <Trash2 size={13} /> Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {history.length === 0 ? (
                      <div className="py-20 flex flex-col items-center justify-center gap-5 text-center rounded-[32px] border border-dashed border-white/10 bg-white/[0.02]">
                        <div className="w-16 h-16 rounded-2xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
                          <History size={30} />
                        </div>
                        <div className="space-y-1.5">
                          <p className="font-bold text-white/70">Nothing here yet</p>
                          <p className="text-sm text-white/30 max-w-xs">Streams you play will show up here with saved progress.</p>
                        </div>
                        <button
                          onClick={() => handlePlayUrl(DEMO_STREAM, 'Demo · Big Buck Bunny (HLS)')}
                          className="flex items-center gap-2 h-10 px-4 rounded-xl border border-white/10 text-[10px] font-black uppercase tracking-widest text-white/50 hover:text-white hover:bg-white/5 transition-colors"
                        >
                          <Play size={13} fill="currentColor" /> Play the demo stream
                        </button>
                      </div>
                    ) : filteredHistory.length === 0 ? (
                      <div className="py-16 text-center text-sm text-white/30">
                        No streams match “{query}”.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
                        {filteredHistory.map((item, index) => {
                          const format = detectFormat(item.url);
                          const progress = resumeFor(item.url);
                          const percent = resumePercent(progress);
                          const finished = !!progress && progress.duration > 0 && progress.time > progress.duration - 20;
                          return (
                            <motion.div
                              key={item.id}
                              layout
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: Math.min(index * 0.03, 0.2) }}
                              onClick={() => handlePlayUrl(item.url, item.name)}
                              className="group relative rounded-2xl border border-white/5 bg-white/[0.03] hover:border-blue-500/30 hover:bg-white/[0.06] transition-all cursor-pointer overflow-hidden"
                            >
                              <div className="p-4 flex items-start gap-3">
                                <div className={cn('w-11 h-11 shrink-0 rounded-xl border flex items-center justify-center', formatAccent[format] || formatAccent.STREAM)}>
                                  <Play size={16} fill="currentColor" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <h3 className="font-bold text-sm truncate pr-6 group-hover:text-blue-300 transition-colors">{item.name}</h3>
                                  <p className="text-[10px] uppercase tracking-widest text-white/25 truncate mt-1">
                                    {hostOf(item.url)} · {relativeTime(item.timestamp)}
                                  </p>
                                </div>
                                <button
                                  onClick={(e) => handleRemoveHistory(e, item.id)}
                                  className="absolute top-3 right-3 p-2 rounded-lg text-white/15 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                  title="Remove"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>

                              <div className="px-4 pb-4">
                                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-widest mb-1.5">
                                  <span className={cn(formatAccent[format]?.split(' ')[0] || 'text-white/40')}>
                                    {finished ? 'Finished' : `${formatLabel(format)}`}
                                  </span>
                                  <span className="text-white/25">
                                    {finished ? 'Watch again' : progress ? `Resume ${formatTime(progress.time)}` : 'Not started'}
                                  </span>
                                </div>
                                <div className="h-1 rounded-full bg-white/10 overflow-hidden">
                                  <div
                                    className={cn('h-full rounded-full', finished ? 'bg-emerald-500/70' : 'bg-blue-500')}
                                    style={{ width: `${finished ? 100 : percent}%` }}
                                  />
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </section>
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Footer */}
        <footer className="border-t border-white/5 py-6">
          <div className="max-w-6xl mx-auto px-5 md:px-8 flex flex-wrap items-center justify-between gap-3 text-[10px] uppercase tracking-[0.16em] text-white/25">
            <span>Elite Player · built with React + HLS.js</span>
            <div className="flex items-center gap-4">
              <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="hover:text-white transition-colors">GitHub</a>
              <button onClick={() => { setShowDocs(true); setSelectedVideo(null); }} className="hover:text-white transition-colors">Docs</button>
            </div>
          </div>
        </footer>
      </div>

      {/* Error toast */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-md z-50"
          >
            <div className="flex items-start gap-3 rounded-2xl border border-red-500/25 bg-[#1a0b0b]/90 backdrop-blur-xl p-4 shadow-2xl">
              <ShieldAlert size={18} className="text-red-400 shrink-0 mt-0.5" />
              <p className="text-xs text-red-100/80 leading-relaxed flex-1">{error}</p>
              <button onClick={() => setError(null)} className="text-white/30 hover:text-white transition-colors">
                <X size={16} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function InfoTile({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/5 bg-white/[0.03] p-3.5">
      <div className="flex items-center gap-1.5 text-white/25 mb-1.5">
        {icon}
        <span className="text-[9px] font-black uppercase tracking-[0.16em]">{label}</span>
      </div>
      <p className="text-sm font-semibold text-white/80 truncate">{value}</p>
    </div>
  );
}
