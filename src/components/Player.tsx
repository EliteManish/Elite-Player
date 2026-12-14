import React, { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import Hls from 'hls.js';
import * as dashjs from 'dashjs';
import mpegts from 'mpegts.js';
import { 
  Maximize, Minimize, Pause, Play, Volume2, VolumeX, Settings, 
  PictureInPicture, RotateCcw, RotateCw, Lock, Unlock, Download, 
  ChevronRight, Monitor, Languages, FastForward, Flag, Check, Tv,
  Subtitles, Volume1, X, Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { clearResume, formatTime, getResume, saveResume } from '../lib/media';

export interface PlayerAPI {
  play: () => Promise<void> | void;
  pause: () => void;
  seek: (seconds: number) => void;
  mute: () => void;
  unmute: () => void;
  setVolume: (value: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  enterFullscreen: () => void;
  exitFullscreen: () => void;
  load: (url: string, title?: string) => void;
}

export interface PlayerProps {
  url: string;
  title?: string;
  category?: string;
  poster?: string;
  year?: string;
  language?: string;
  onEnded?: () => void;
  onError?: (error: any) => void;
  onReady?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
  onTimeUpdate?: (currentTime: number) => void;
  onFullscreenChange?: (isFullscreen: boolean) => void;
  onQualityChange?: (quality: any) => void;
}

export const Player = forwardRef<PlayerAPI, PlayerProps>(({ 
  url, title, category, poster, year = '2024', language = 'Hindi', 
  onEnded, onError, onReady, onPlay, onPause, onTimeUpdate, onFullscreenChange, onQualityChange
}, ref) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const dashRef = useRef<any>(null);
  const mpegtsRef = useRef<any>(null);
  const torrentClientRef = useRef<any>(null);
  
  const [currentUrl, setCurrentUrl] = useState(url);
  const [currentTitle, setCurrentTitle] = useState(title || '');

  useEffect(() => {
    setCurrentUrl(url);
  }, [url]);

  useEffect(() => {
    setCurrentTitle(title || '');
  }, [title]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(() => {
    const stored = Number(localStorage.getItem('elite_player_volume'));
    return Number.isFinite(stored) && stored >= 0 && stored <= 1 ? stored : 1;
  });
  const [isMuted, setIsMuted] = useState(() => localStorage.getItem('elite_player_muted') === '1');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isLocked, setIsLocked] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsView, setSettingsView] = useState<'main' | 'quality' | 'speed' | 'audio' | 'resize'>('main');
  
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  
  const [qualities, setQualities] = useState<{ height: number; index: number }[]>([]);
  const [audioTracks, setAudioTracks] = useState<{ name: string; index: number }[]>([]);
  const [currentQualityIndex, setCurrentQualityIndex] = useState(-1); // -1 is auto
  const [currentAudioIndex, setCurrentAudioIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [isBrilliantMode, setIsBrilliantMode] = useState(false);
  const [resizeMode, setResizeMode] = useState<'contain' | 'cover' | 'fill'>('contain');

  // Subtitles
  const [subtitleTracks, setSubtitleTracks] = useState<{ label: string; lang?: string; index: number }[]>([]);
  const [currentSubtitleIndex, setCurrentSubtitleIndex] = useState(-1); // -1 off, -2 external track
  const [externalSubtitle, setExternalSubtitle] = useState<{ label: string; url: string } | null>(null);
  const [subtitleUrlInput, setSubtitleUrlInput] = useState('');
  const [subtitleError, setSubtitleError] = useState<string | null>(null);
  const [isLoadingSubtitle, setIsLoadingSubtitle] = useState(false);
  const externalTrackRef = useRef<HTMLTrackElement | null>(null);
  const externalBlobRef = useRef<string | null>(null);

  // Playback extras
  const [buffered, setBuffered] = useState(0);
  const [resumeNotice, setResumeNotice] = useState<number | null>(null);
  const lastResumeSave = useRef(0);
  const resumeNoticeTimer = useRef<number | null>(null);
  
  const controlsTimeout = useRef<number | null>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
    localStorage.setItem('elite_player_muted', isMuted ? '1' : '0');
  }, [isMuted]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = volume;
    }
    localStorage.setItem('elite_player_volume', String(volume));
  }, [volume]);

  useImperativeHandle(ref, () => ({
    play: async () => {
      const video = videoRef.current;
      if (video) {
        try {
          await video.play();
        } catch (err) {
          console.error("SDK Play failed", err);
        }
      }
    },
    pause: () => {
      const video = videoRef.current;
      if (video) {
        video.pause();
      }
    },
    seek: (seconds: number) => {
      const video = videoRef.current;
      if (video) {
        video.currentTime = seconds;
      }
    },
    mute: () => {
      setIsMuted(true);
    },
    unmute: () => {
      setIsMuted(false);
    },
    setVolume: (value: number) => {
      const clamped = Math.max(0, Math.min(1, value));
      setVolume(clamped);
      setIsMuted(clamped === 0);
    },
    getCurrentTime: () => {
      return videoRef.current ? videoRef.current.currentTime : 0;
    },
    getDuration: () => {
      return videoRef.current ? videoRef.current.duration : 0;
    },
    enterFullscreen: () => {
      if (containerRef.current && !document.fullscreenElement) {
        containerRef.current.requestFullscreen().catch((err) => {
          console.error("Fullscreen request failed", err);
        });
        setIsFullscreen(true);
      }
    },
    exitFullscreen: () => {
      if (document.fullscreenElement) {
        document.exitFullscreen();
        setIsFullscreen(false);
      }
    },
    load: (newUrl: string, newTitle?: string) => {
      setCurrentUrl(newUrl);
      if (newTitle !== undefined) {
        setCurrentTitle(newTitle);
      }
    }
  }));

  useEffect(() => {
    if (!isLoading) {
      onReady?.();
    }
  }, [isLoading, onReady]);

  useEffect(() => {
    const handleFsChange = () => {
      const isFs = !!document.fullscreenElement;
      setIsFullscreen(isFs);
      onFullscreenChange?.(isFs);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, [onFullscreenChange]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let hls: Hls | null = null;
    setIsLoading(true);
    setQualities([]);
    setAudioTracks([]);
    setSubtitleTracks([]);
    setCurrentQualityIndex(-1);
    setCurrentSubtitleIndex(-1);
    setResumeNotice(null);
    setBuffered(0);

    const resumeEntry = getResume(currentUrl);

    const saveProgress = () => {
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
      saveResume(currentUrl, video.currentTime, video.duration);
      lastResumeSave.current = Date.now();
    };

    // Offer to continue where the viewer left off (VOD only).
    const applyResume = () => {
      if (!resumeEntry || !Number.isFinite(video.duration) || video.duration <= 0) return;
      if (resumeEntry.time > 8 && resumeEntry.time < video.duration - 10) {
        video.currentTime = resumeEntry.time;
        setResumeNotice(resumeEntry.time);
        if (resumeNoticeTimer.current) clearTimeout(resumeNoticeTimer.current);
        resumeNoticeTimer.current = window.setTimeout(() => setResumeNotice(null), 8000);
      }
    };
    video.addEventListener('loadedmetadata', applyResume, { once: true });

    const playVideo = async () => {
      if (!video) return;
      try {
        await video.play();
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error("Playback failed:", err);
          setIsPlaying(false);
        }
      }
    };

    // 1. DASH Support (.mpd)
    if (currentUrl.includes('.mpd') || currentUrl.includes('mpd')) {
      const dashPlayer: any = dashjs.MediaPlayer().create();
      dashRef.current = dashPlayer;
      dashPlayer.initialize(video, currentUrl, true);

      dashPlayer.on(dashjs.MediaPlayer.events.CAN_PLAY, () => {
        setIsLoading(false);
        playVideo();
      });

      dashPlayer.on(dashjs.MediaPlayer.events.STREAM_INITIALIZED, () => {
        const bitrates = dashPlayer.getBitrateInfoListFor('video');
        if (bitrates && bitrates.length > 0) {
          const mappedQualities = bitrates.map((b: any, i: number) => ({
            height: b.height || 0,
            index: i
          }));
          setQualities(mappedQualities);
        }
      });

      dashPlayer.on(dashjs.MediaPlayer.events.ERROR, (e: any) => {
        console.error("DASH error:", e);
        onError?.(e);
      });
    }
    // 2. WebTorrent Support (.torrent or magnet:)
    else if (currentUrl.endsWith('.torrent') || currentUrl.includes('torrent') || currentUrl.startsWith('magnet:')) {
      const loadWebTorrent = (): Promise<any> => {
        return new Promise((resolve, reject) => {
          if ((window as any).WebTorrent) {
            resolve((window as any).WebTorrent);
            return;
          }
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/webtorrent@2/webtorrent.min.js';
          script.async = true;
          script.onload = () => {
            resolve((window as any).WebTorrent);
          };
          script.onerror = (err) => {
            reject(err);
          };
          document.body.appendChild(script);
        });
      };

      loadWebTorrent().then((WT) => {
        if (!video) return;
        const client = new WT();
        torrentClientRef.current = client;

        client.add(currentUrl, (torrent: any) => {
          const file = torrent.files.find((f: any) => 
            f.name.endsWith('.mp4') || 
            f.name.endsWith('.webm') || 
            f.name.endsWith('.mkv') || 
            f.name.endsWith('.mov')
          );
          if (file) {
            file.renderTo(video, {}, (err: any) => {
              if (err) {
                console.error("WebTorrent render error:", err);
                onError?.(err);
              } else {
                setIsLoading(false);
                playVideo();
              }
            });
          } else {
            console.error("No playable video file found in torrent.");
            onError?.(new Error("No playable video file found in torrent."));
          }

          torrent.on('error', (err: any) => {
            console.error("Torrent error:", err);
            onError?.(err);
          });
        });

        client.on('error', (err: any) => {
          console.error("WebTorrent client error:", err);
          onError?.(err);
        });
      }).catch(err => {
        console.error("WebTorrent script loading failed:", err);
        onError?.(err);
      });
    }
    // 3. MPEG-TS / FLV Support (.ts, .flv)
    else if (currentUrl.includes('.flv') || currentUrl.includes('.ts') || currentUrl.includes('flv') || currentUrl.endsWith('.ts')) {
      if (mpegts.isSupported()) {
        const mpegtsPlayer = mpegts.createPlayer({
          type: (currentUrl.includes('.flv') || currentUrl.includes('flv')) ? 'flv' : 'mpegts',
          url: currentUrl,
          isLive: true
        });
        mpegtsRef.current = mpegtsPlayer;
        mpegtsPlayer.attachMediaElement(video);
        mpegtsPlayer.load();
        const playResult = mpegtsPlayer.play();
        if (playResult instanceof Promise) {
          playResult.then(() => {
            setIsLoading(false);
          }).catch((err: any) => {
            console.error("mpegts playback error:", err);
            setIsPlaying(false);
          });
        } else {
          setIsLoading(false);
        }

        mpegtsPlayer.on(mpegts.Events.ERROR, (type: any, detail: any, info: any) => {
          console.error("mpegts playback error:", type, detail, info);
          onError?.(new Error(`MPEG-TS/FLV Playback error: ${type} - ${detail}`));
        });
      } else {
        video.src = currentUrl;
        video.addEventListener('loadedmetadata', () => {
          setIsLoading(false);
          setDuration(video.duration);
          playVideo();
        });
      }
    }
    // 4. HLS Support (.m3u8)
    else if (currentUrl.includes('.m3u8') || currentUrl.includes('m3u8')) {
      if (Hls.isSupported()) {
        hls = new Hls({ enableWorker: true, lowLatencyMode: true });
        hlsRef.current = hls;
        hls.loadSource(currentUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          setIsLoading(false);
          const mappedQualities = hls!.levels.map((l, i) => ({ height: l.height, index: i }));
          setQualities(mappedQualities);
          
          const mappedTracks = hls!.audioTracks.map((t, i) => ({ name: t.name, index: i }));
          setAudioTracks(mappedTracks);

          const mappedSubtitles = (hls!.subtitleTracks || [])
            .map((t, i) => ({ label: t.name || t.lang || `Subtitle ${i + 1}`, lang: t.lang, index: i }));
          setSubtitleTracks(mappedSubtitles);
          
          playVideo();
        });
        hls.on(Hls.Events.AUDIO_TRACK_SWITCHED, (_, data) => {
          setCurrentAudioIndex(data.id);
        });
        hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => {
          let lvl = data.level;
          if (hls?.autoLevelEnabled) {
               setCurrentQualityIndex(-1);
               lvl = -1;
          } else {
               setCurrentQualityIndex(data.level);
          }
          onQualityChange?.(lvl);
        });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) {
            switch (data.type) {
              case Hls.ErrorTypes.NETWORK_ERROR: hls!.startLoad(); break;
              case Hls.ErrorTypes.MEDIA_ERROR: hls!.recoverMediaError(); break;
              default: onError?.(data); break;
            }
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = currentUrl;
        video.addEventListener('loadedmetadata', () => {
          setIsLoading(false);
          playVideo();
        });
      }
    } else {
      // Standard video fallback (MP4, WebM, etc)
      video.src = currentUrl;
      video.addEventListener('loadedmetadata', () => {
        setIsLoading(false);
        setDuration(video.duration);
        playVideo();
      });
      video.addEventListener('error', (e) => {
        onError?.(e);
      });
    }

    const timeUpdate = () => {
      setCurrentTime(video.currentTime);
      onTimeUpdate?.(video.currentTime);
      if (Date.now() - lastResumeSave.current > 5000) {
        saveProgress();
      }
    };
    const durationChange = () => setDuration(video.duration);
    const progressState = () => {
      if (!video.buffered.length || !Number.isFinite(video.duration) || video.duration <= 0) return;
      let end = 0;
      for (let i = 0; i < video.buffered.length; i += 1) {
        if (video.buffered.start(i) <= video.currentTime + 1) {
          end = video.buffered.end(i);
        }
      }
      setBuffered(Math.min(100, (end / video.duration) * 100));
    };
    const playState = () => {
      setIsPlaying(true);
      onPlay?.();
    };
    const pauseState = () => {
      setIsPlaying(false);
      // Persist when the viewer pauses (or the tab is backgrounded).
      saveProgress();
      onPause?.();
    };
    const endedState = () => {
      clearResume(currentUrl);
      onEnded?.();
    };

    video.addEventListener('timeupdate', timeUpdate);
    video.addEventListener('durationchange', durationChange);
    video.addEventListener('progress', progressState);
    video.addEventListener('play', playState);
    video.addEventListener('pause', pauseState);
    video.addEventListener('ended', endedState);

    return () => {
      saveProgress();
      if (hls) hls.destroy();
      hlsRef.current = null;
      if (dashRef.current) {
        dashRef.current.destroy();
        dashRef.current = null;
      }
      if (mpegtsRef.current) {
        mpegtsRef.current.unload();
        mpegtsRef.current.detachMediaElement();
        mpegtsRef.current.destroy();
        mpegtsRef.current = null;
      }
      if (torrentClientRef.current) {
        torrentClientRef.current.destroy();
        torrentClientRef.current = null;
      }
      video.removeEventListener('loadedmetadata', applyResume);
      video.removeEventListener('timeupdate', timeUpdate);
      video.removeEventListener('durationchange', durationChange);
      video.removeEventListener('progress', progressState);
      video.removeEventListener('play', playState);
      video.removeEventListener('pause', pauseState);
      video.removeEventListener('ended', endedState);
    };
  }, [currentUrl]);

  const handleQualityChange = (index: number) => {
    if (hlsRef.current) {
      hlsRef.current.currentLevel = index;
      setCurrentQualityIndex(index);
      onQualityChange?.(index);
    } else if (dashRef.current) {
      if (index === -1) {
        dashRef.current.updateSettings({
          streaming: {
            abr: {
              autoSwitchBitrate: {
                video: true
              }
            }
          }
        });
      } else {
        dashRef.current.updateSettings({
          streaming: {
            abr: {
              autoSwitchBitrate: {
                video: false
              }
            }
          }
        });
        dashRef.current.setQualityFor('video', index, true);
      }
      setCurrentQualityIndex(index);
      onQualityChange?.(index);
    }
  };

  const handleAudioChange = (index: number) => {
    if (hlsRef.current) {
      hlsRef.current.audioTrack = index;
      setCurrentAudioIndex(index);
    }
  };

  const applySubtitle = (index: number) => {
    const activeHls = hlsRef.current;
    if (activeHls) {
      if (index >= 0) {
        activeHls.subtitleTrack = index;
        activeHls.subtitleDisplay = true;
      } else {
        activeHls.subtitleDisplay = false;
      }
    }
    const video = videoRef.current;
    if (video) {
      for (let i = 0; i < video.textTracks.length; i += 1) {
        const track = video.textTracks[i] as TextTrack & { __eliteExternal?: boolean };
        track.mode = index === -2 && track.__eliteExternal ? 'showing' : 'disabled';
      }
    }
    setCurrentSubtitleIndex(index);
  };

  const addExternalSubtitle = async () => {
    const target = subtitleUrlInput.trim();
    if (!target) return;
    setIsLoadingSubtitle(true);
    setSubtitleError(null);
    try {
      const response = await fetch(target, { mode: 'cors' });
      if (!response.ok) throw new Error(`Subtitle request failed (${response.status})`);
      const raw = await response.text();
      const vtt = /^\s*WEBVTT/.test(raw) ? raw : srtToVtt(raw);
      const blobUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));

      if (externalTrackRef.current) {
        externalTrackRef.current.remove();
        externalTrackRef.current = null;
      }
      if (externalBlobRef.current) URL.revokeObjectURL(externalBlobRef.current);

      const video = videoRef.current;
      if (!video) throw new Error('Player not ready');

      const element = document.createElement('track');
      element.kind = 'subtitles';
      element.label = target.split('/').pop()?.split('?')[0] || 'External subtitle';
      element.srclang = 'und';
      element.src = blobUrl;
      video.appendChild(element);
      (element.track as TextTrack & { __eliteExternal?: boolean }).__eliteExternal = true;
      element.track.mode = 'showing';

      externalTrackRef.current = element;
      externalBlobRef.current = blobUrl;
      setExternalSubtitle({ label: element.label, url: target });
      setCurrentSubtitleIndex(-2);
      setSubtitleUrlInput('');
    } catch (err: any) {
      console.error('External subtitle failed:', err);
      setSubtitleError('Could not load that subtitle file. CORS or the file format blocked it.');
    } finally {
      setIsLoadingSubtitle(false);
    }
  };

  const removeExternalSubtitle = () => {
    if (externalTrackRef.current) {
      externalTrackRef.current.remove();
      externalTrackRef.current = null;
    }
    if (externalBlobRef.current) {
      URL.revokeObjectURL(externalBlobRef.current);
      externalBlobRef.current = null;
    }
    setExternalSubtitle(null);
    if (currentSubtitleIndex === -2) applySubtitle(-1);
  };

  const toggleSubtitles = () => {
    if (!externalSubtitle && subtitleTracks.length === 0) {
      setShowSettings(true);
      setSettingsView('audio');
      return;
    }
    const next = currentSubtitleIndex === -1
      ? (subtitleTracks[0]?.index ?? (externalSubtitle ? -2 : -1))
      : -1;
    applySubtitle(next);
  };

  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await video.requestPictureInPicture();
      }
    } catch (err) {
      console.warn('Picture-in-Picture failed', err);
    }
  };

  const restartFromBeginning = () => {
    if (videoRef.current) videoRef.current.currentTime = 0;
    clearResume(currentUrl);
    setResumeNotice(null);
    if (resumeNoticeTimer.current) clearTimeout(resumeNoticeTimer.current);
  };


  const handleSpeedChange = (speed: number) => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
      setPlaybackSpeed(speed);
    }
  };

  const togglePlay = async () => {
    if (isLocked) return;
    const video = videoRef.current;
    if (video) {
      if (isPlaying) {
        video.pause();
      } else {
        try {
          await video.play();
        } catch (err: any) {
          if (err.name !== 'AbortError') {
            console.error("Playback toggle failed:", err);
            setIsPlaying(false);
          }
        }
      }
    }
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().then(() => {
        const screenAny = screen as any;
        if (screenAny.orientation && screenAny.orientation.lock) {
          screenAny.orientation.lock('landscape').catch(() => {
            // Orientation lock might fail on some devices/browsers, ignore quietly
          });
        }
      });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const toggleControls = () => {
    if (showSettings) {
      setShowSettings(false);
      setSettingsView('main');
      return;
    }
    
    if (showControls) {
      setShowControls(false);
      if (controlsTimeout.current) clearTimeout(controlsTimeout.current);
    } else {
      setShowControls(true);
      startControlsTimer();
    }
  };

  const startControlsTimer = () => {
    if (controlsTimeout.current) clearTimeout(controlsTimeout.current);
    controlsTimeout.current = window.setTimeout(() => {
      if (isPlaying && !showSettings) setShowControls(false);
    }, 3000);
  };

  const handleMouseMove = () => {
    setShowControls(true);
    startControlsTimer();
  };

  const seek = (amount: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime += amount;
    }
  };

  // Keyboard shortcuts (desktop): space/k, j/l, arrows, m, f, p, c, 0-9
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const video = videoRef.current;
      if (!video) return;

      const key = event.key.toLowerCase();
      const handled = () => event.preventDefault();

      if (key === ' ' || key === 'k') {
        handled();
        togglePlay();
      } else if (key === 'arrowleft') {
        handled();
        seek(event.shiftKey ? -30 : -10);
      } else if (key === 'arrowright') {
        handled();
        seek(event.shiftKey ? 30 : 10);
      } else if (key === 'j') {
        handled();
        seek(-10);
      } else if (key === 'l') {
        handled();
        seek(10);
      } else if (key === 'arrowup' || key === 'arrowdown') {
        handled();
        const delta = key === 'arrowup' ? 0.1 : -0.1;
        setVolume((prev) => {
          const next = Math.max(0, Math.min(1, prev + delta));
          if (next > 0) setIsMuted(false);
          return next;
        });
      } else if (key === 'm') {
        handled();
        setIsMuted((prev) => !prev);
      } else if (key === 'f') {
        handled();
        toggleFullscreen();
      } else if (key === 'p') {
        handled();
        togglePiP();
      } else if (key === 'c') {
        handled();
        toggleSubtitles();
      } else if (key === 'home') {
        handled();
        video.currentTime = 0;
      } else if (key === 'end') {
        handled();
        video.currentTime = Math.max(0, video.duration - 1);
      } else if (/^[0-9]$/.test(key)) {
        handled();
        video.currentTime = (Number(key) / 10) * (video.duration || 0);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPlaying, isLocked, subtitleTracks, externalSubtitle, currentSubtitleIndex]);

  const handleProgressBarInteraction = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!videoRef.current || !duration) return;
    
    const rect = e.currentTarget.getBoundingClientRect();
    let clientX: number;
    
    if ('touches' in e) {
      clientX = e.touches[0].clientX;
    } else {
      clientX = e.clientX;
    }
    
    const pos = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    videoRef.current.currentTime = pos * duration;
  };

  const [isDragging, setIsDragging] = useState(false);

  const onDragStart = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    setIsDragging(true);
    handleProgressBarInteraction(e);
  };

  const onDragMove = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    if (isDragging) {
      handleProgressBarInteraction(e);
    }
  };

  const onDragEnd = () => {
    setIsDragging(false);
  };

  const [showBrilliantMode, setShowBrilliantMode] = useState(false);
  const [showBranding, setShowBranding] = useState(false);
  const brandingTimer = useRef<number | null>(null);
  const brandingHideTimer = useRef<number | null>(null);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    setShowBranding(true);
    if (brandingHideTimer.current) clearTimeout(brandingHideTimer.current);
    brandingHideTimer.current = window.setTimeout(() => setShowBranding(false), 2000);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    handleMouseMove();
    if (brandingTimer.current) clearTimeout(brandingTimer.current);
    brandingTimer.current = window.setTimeout(() => {
      setShowBranding(true);
      if (brandingHideTimer.current) clearTimeout(brandingHideTimer.current);
      brandingHideTimer.current = window.setTimeout(() => setShowBranding(false), 2000);
    }, 800); 
  };

  const handleTouchEnd = () => {
    if (brandingTimer.current) clearTimeout(brandingTimer.current);
  };

  return (
    <div 
      ref={containerRef}
      className={cn(
        "relative w-full aspect-video bg-black rounded-lg md:rounded-2xl overflow-hidden group select-none shadow-2xl touch-action-none transition-colors duration-500",
        isBrilliantMode ? "bg-zinc-950 ring-1 ring-white/10" : "bg-black"
      )}
      onMouseMove={handleMouseMove}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onContextMenu={handleContextMenu}
      onClick={toggleControls}
    >
      <video
        ref={videoRef}
        className={cn(
          "w-full h-full cursor-pointer transition-all duration-300",
          resizeMode === 'cover' ? "object-cover" : resizeMode === 'fill' ? "object-fill" : "object-contain"
        )}
        onClick={(e) => {
          e.stopPropagation();
          toggleControls();
        }}
        poster={poster}
        playsInline
      />

      {/* Elite Branding at bottom */}
      <AnimatePresence>
        {showBranding && (
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="absolute bottom-6 left-6 z-[100] pointer-events-none"
          >
            <div className="bg-black/40 backdrop-blur-md border border-white/10 px-4 py-2 rounded-xl text-sm font-black italic tracking-tighter text-white/60">
              Elite Player
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Resume notice */}
      <AnimatePresence>
        {resumeNotice !== null && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="absolute bottom-24 left-4 right-4 md:left-6 md:right-auto z-[70]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 bg-black/70 backdrop-blur-xl border border-white/10 rounded-2xl px-4 py-3 shadow-2xl">
              <RotateCcw size={18} className="text-blue-400 shrink-0" />
              <p className="text-xs md:text-sm text-white/70">
                Resumed from <span className="font-bold text-white">{formatTime(resumeNotice)}</span>
              </p>
              <button
                onClick={restartFromBeginning}
                className="ml-auto md:ml-2 text-[10px] font-black uppercase tracking-widest text-blue-400 hover:text-blue-300 whitespace-nowrap"
              >
                Start over
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {isLoading && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm z-50">
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
            className="w-12 h-12 border-4 border-white/20 border-t-white rounded-full"
          />
        </div>
      )}

      <AnimatePresence>
        {showControls && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/60 flex flex-col justify-between"
          >
            {/* Top Bar - Metadata */}
            {!isLocked && (
              <div className="p-4 md:p-8 flex items-start justify-between" onClick={(e) => e.stopPropagation()}>
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-white text-sm sm:text-base md:text-2xl font-bold tracking-tight drop-shadow-lg uppercase leading-tight truncate max-w-[250px] sm:max-w-md md:max-w-4xl">
                      {currentTitle}
                    </h1>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-white/40 text-[10px] md:text-xs font-bold uppercase tracking-wider">{category || 'Video Stream'}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Center Controls */}
            <div 
              className="flex-1 flex items-center justify-center gap-6 sm:gap-12 md:gap-24 relative"
              onClick={(e) => {
                e.stopPropagation();
                toggleControls();
              }}
            >
              {!isLocked && (
                <motion.button 
                  whileHover={{ scale: 1.1, rotate: -15 }}
                  whileTap={{ scale: 0.9, rotate: -45 }}
                  onClick={(e) => { e.stopPropagation(); seek(-10); }}
                  className="text-white hover:text-blue-400 transition-all"
                >
                  <RotateCcw className="w-10 h-10 md:w-16 md:h-16" />
                </motion.button>
              )}
              
              <motion.button
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                onClick={(e) => { e.stopPropagation(); togglePlay(); }}
                className="w-20 h-20 md:w-32 md:h-32 flex items-center justify-center text-white drop-shadow-[0_0_20px_rgba(255,255,255,0.2)] transition-transform"
              >
                {isPlaying ? <Pause className="w-12 h-12 md:w-20 md:h-20 fill-current" /> : <Play className="w-12 h-12 md:w-20 md:h-20 ml-1.5 fill-current" />}
              </motion.button>

              {!isLocked && (
                <motion.button 
                  whileHover={{ scale: 1.1, rotate: 15 }}
                  whileTap={{ scale: 0.9, rotate: 45 }}
                  onClick={(e) => { e.stopPropagation(); seek(10); }}
                  className="text-white hover:text-blue-400 transition-all"
                >
                  <RotateCw className="w-10 h-10 md:w-16 md:h-16" />
                </motion.button>
              )}
            </div>

            {/* Bottom Section */}
            <div className="px-4 md:px-10 pb-4 md:pb-8 space-y-4 md:space-y-6" onClick={(e) => e.stopPropagation()}>
              {/* Progress Bar (Static for Live, Dynamic for VOD) */}
              <div 
                className="relative w-full h-1 md:h-2 bg-white/20 rounded-full cursor-pointer flex items-center group/progress"
                onMouseDown={onDragStart}
                onMouseMove={onDragMove}
                onMouseUp={onDragEnd}
                onMouseLeave={onDragEnd}
                onTouchStart={onDragStart}
                onTouchMove={onDragMove}
                onTouchEnd={onDragEnd}
              >
                <div className="absolute inset-0 bg-white/10 rounded-full" />
                <div
                  className="absolute top-0 left-0 h-full bg-white/25 rounded-full transition-[width] duration-300"
                  style={{ width: `${buffered}%` }}
                />
                <motion.div 
                   className="absolute top-0 left-0 h-full bg-blue-500 rounded-full shadow-[0_0_15px_rgba(59,130,246,0.5)] flex items-center justify-end"
                   style={{ width: duration ? `${(currentTime / duration) * 100}%` : '100%' }}
                >
                  <div className="w-3 h-3 md:w-4 md:h-4 bg-white rounded-full shadow-xl scale-0 group-hover/progress:scale-100 transition-transform translate-x-1/2" />
                </motion.div>
              </div>

              {/* Control Bar */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4 md:gap-8">
                  <button 
                    onClick={(e) => { e.stopPropagation(); setIsLocked(!isLocked); }}
                    className="text-white hover:text-blue-400 transition-colors"
                  >
                    {isLocked ? <Lock size={24} /> : <Unlock size={24} />}
                  </button>

                  {!isLocked && (
                    <>
                      <div className="flex items-center gap-2 md:gap-3 group/volume">
                        <button 
                          onClick={(e) => { e.stopPropagation(); setIsMuted(!isMuted); }}
                          className="text-white hover:text-blue-400 transition-colors"
                          title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                        >
                          {isMuted || volume === 0 ? <VolumeX size={26} /> : volume < 0.5 ? <Volume1 size={26} /> : <Volume2 size={26} />}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={isMuted ? 0 : Math.round(volume * 100)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const next = Number(e.target.value) / 100;
                            setVolume(next);
                            setIsMuted(next === 0);
                          }}
                          aria-label="Volume"
                          className="hidden md:block w-20 h-1 accent-blue-500 cursor-pointer opacity-60 group-hover/volume:opacity-100 transition-opacity"
                        />
                      </div>
                      <div className="text-white text-sm md:text-lg font-medium tabular-nums drop-shadow-md">
                        {formatTime(currentTime)} <span className="text-white/30 px-1">/</span> {formatTime(duration)}
                      </div>
                    </>
                  )}
                </div>

                {!isLocked && (
                  <div className="flex items-center gap-3 md:gap-7">
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleSubtitles(); }}
                      className={cn(
                        "transition-colors",
                        currentSubtitleIndex !== -1 ? "text-blue-400" : "text-white hover:text-blue-400",
                        subtitleTracks.length === 0 && !externalSubtitle && "opacity-40"
                      )}
                      title="Subtitles (C)"
                    >
                      <Subtitles size={26} />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); togglePiP(); }}
                      className="text-white hover:text-blue-400 transition-colors hidden sm:block"
                      title="Picture in picture (P)"
                    >
                      <PictureInPicture size={26} />
                    </button>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowSettings(!showSettings);
                      }}
                      className={cn(
                        "p-2 rounded-xl transition-all shadow-xl",
                        showSettings ? "bg-blue-600 text-white" : "text-white hover:bg-white/10"
                      )}
                    >
                      <Settings size={28} />
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); toggleFullscreen(); }}
                      className="text-white hover:text-blue-400 transition-colors"
                    >
                      {isFullscreen ? <Minimize size={28} /> : <Maximize size={28} />}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Settings Dialog */}
      <AnimatePresence>
        {showSettings && (
          <>
            {/* Close Overlay */}
            <div 
              className="absolute inset-0 z-50" 
              onClick={(e) => {
                e.stopPropagation();
                setShowSettings(false);
              }}
            />
            
            <motion.div
              initial={{ opacity: 0, scale: 0.95, x: 20 }}
              animate={{ opacity: 1, scale: 1, x: 0 }}
              exit={{ opacity: 0, scale: 0.95, x: 20 }}
              className="absolute top-1/2 -translate-y-1/2 right-6 w-72 md:w-80 bg-black/60 backdrop-blur-3xl border border-white/10 rounded-2xl md:rounded-3xl p-6 z-[60] shadow-[0_0_50px_rgba(0,0,0,0.8)]"
              onClick={(e) => e.stopPropagation()}
            >
            {settingsView === 'main' && (
              <>
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-white text-lg font-bold">Settings</h3>
                  <button className="flex items-center gap-2 text-white/40 hover:text-white transition-colors text-xs font-bold uppercase tracking-wider bg-white/5 py-1.5 px-3 rounded-lg">
                    <Flag size={14} /> Report
                  </button>
                </div>

                <div className="space-y-2">
                  <SettingItem 
                    icon={<Maximize size={18} />} 
                    label="Resize Mode" 
                    value={resizeMode.charAt(0).toUpperCase() + resizeMode.slice(1)} 
                    onClick={() => setSettingsView('resize')}
                  />
                  <SettingItem 
                    icon={<Settings size={18} />} 
                    label="Quality" 
                    value={currentQualityIndex === -1 ? 'Auto' : `${qualities[currentQualityIndex]?.height}p`} 
                    onClick={() => setSettingsView('quality')}
                  />
                  <SettingItem 
                    icon={<FastForward size={18} />} 
                    label="Playback speed" 
                    value={playbackSpeed === 1 ? 'Normal' : `${playbackSpeed}x`} 
                    onClick={() => setSettingsView('speed')}
                  />
                  <SettingItem
                    icon={<Languages size={18} />}
                    label="Audio & subtitles"
                    value={
                      currentSubtitleIndex === -2
                        ? (externalSubtitle?.label || 'External')
                        : currentSubtitleIndex >= 0
                          ? (subtitleTracks.find((t) => t.index === currentSubtitleIndex)?.label || 'On')
                          : 'Off'
                    }
                    onClick={() => setSettingsView('audio')}
                  />
                </div>

                <p className="mt-6 text-[10px] leading-relaxed text-white/30 uppercase tracking-widest">
                  Space play · ←/→ seek · F fullscreen · C captions
                </p>
              </>
            )}

            {settingsView === 'resize' && (
              <>
                <div className="flex items-center gap-3 mb-6">
                  <button 
                    onClick={() => setSettingsView('main')}
                    className="p-1 hover:bg-white/10 rounded-lg text-white/60 hover:text-white"
                  >
                    <ChevronRight size={20} className="rotate-180" />
                  </button>
                  <h3 className="text-white text-lg font-bold">Resize Mode</h3>
                </div>
                <div className="space-y-1">
                  {['contain', 'cover', 'fill'].map((m) => (
                    <SubSettingItem 
                      key={m}
                      label={m.charAt(0).toUpperCase() + m.slice(1)} 
                      active={resizeMode === m} 
                      onClick={() => { setResizeMode(m as any); setSettingsView('main'); }} 
                    />
                  ))}
                </div>
              </>
            )}

            {settingsView === 'quality' && (
              <>
                <div className="flex items-center gap-3 mb-6">
                  <button 
                    onClick={() => setSettingsView('main')}
                    className="p-1 hover:bg-white/10 rounded-lg text-white/60 hover:text-white"
                  >
                    <ChevronRight size={20} className="rotate-180" />
                  </button>
                  <h3 className="text-white text-lg font-bold">Quality</h3>
                </div>
                <div className="space-y-1 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                  <SubSettingItem 
                    label="Auto" 
                    active={currentQualityIndex === -1} 
                    onClick={() => { handleQualityChange(-1); setSettingsView('main'); }} 
                  />
                  {qualities.slice().reverse().map((q) => (
                    <SubSettingItem 
                      key={q.index}
                      label={`${q.height}p`} 
                      active={currentQualityIndex === q.index} 
                      onClick={() => { handleQualityChange(q.index); setSettingsView('main'); }} 
                    />
                  ))}
                </div>
              </>
            )}

            {settingsView === 'speed' && (
              <>
                <div className="flex items-center gap-3 mb-6">
                  <button 
                    onClick={() => setSettingsView('main')}
                    className="p-1 hover:bg-white/10 rounded-lg text-white/60 hover:text-white"
                  >
                    <ChevronRight size={20} className="rotate-180" />
                  </button>
                  <h3 className="text-white text-lg font-bold">Playback speed</h3>
                </div>
                <div className="space-y-1">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                    <SubSettingItem 
                      key={s}
                      label={s === 1 ? 'Normal' : `${s}x`} 
                      active={playbackSpeed === s} 
                      onClick={() => { handleSpeedChange(s); setSettingsView('main'); }} 
                    />
                  ))}
                </div>
              </>
            )}

            {settingsView === 'audio' && (
              <>
                <div className="flex items-center gap-3 mb-6">
                  <button 
                    onClick={() => setSettingsView('main')}
                    className="p-1 hover:bg-white/10 rounded-lg text-white/60 hover:text-white"
                  >
                    <ChevronRight size={20} className="rotate-180" />
                  </button>
                  <h3 className="text-white text-lg font-bold">Audio & Subtitles</h3>
                </div>
                <div className="space-y-5 max-h-[60vh] overflow-y-auto pr-1 custom-scrollbar">
                   <div>
                     <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest mb-2 px-3">Audio Tracks</p>
                     <div className="space-y-1">
                       {audioTracks.length > 0 ? (
                         audioTracks.map((t) => (
                           <SubSettingItem 
                             key={t.index}
                             label={t.name} 
                             active={currentAudioIndex === t.index} 
                             onClick={() => { handleAudioChange(t.index); setSettingsView('main'); }} 
                           />
                         ))
                       ) : (
                         <SubSettingItem label={language} active={true} onClick={() => setSettingsView('main')} />
                       )}
                     </div>
                   </div>
                   <div>
                     <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest mb-2 px-3">Subtitles</p>
                     <div className="space-y-1">
                       <SubSettingItem
                         label="Off"
                         active={currentSubtitleIndex === -1}
                         onClick={() => { applySubtitle(-1); setSettingsView('main'); }}
                       />
                       {subtitleTracks.map((track) => (
                         <SubSettingItem
                           key={`hls-sub-${track.index}`}
                           label={`${track.label}${track.lang ? ` (${track.lang.toUpperCase()})` : ''}`}
                           active={currentSubtitleIndex === track.index}
                           onClick={() => { applySubtitle(track.index); setSettingsView('main'); }}
                         />
                       ))}
                       {externalSubtitle && (
                         <SubSettingItem
                           label={`${externalSubtitle.label} (external)`}
                           active={currentSubtitleIndex === -2}
                           onClick={() => { applySubtitle(-2); setSettingsView('main'); }}
                         />
                       )}
                       {subtitleTracks.length === 0 && !externalSubtitle && (
                         <p className="px-3 py-2 text-[11px] text-white/30">
                           No subtitle tracks in this stream. Load a .vtt or .srt file below.
                         </p>
                       )}
                     </div>

                     <div className="mt-3 px-1 space-y-2">
                       <div className="flex items-center gap-2">
                         <input
                           type="text"
                           value={subtitleUrlInput}
                           onChange={(e) => setSubtitleUrlInput(e.target.value)}
                           onKeyDown={(e) => { if (e.key === 'Enter') addExternalSubtitle(); }}
                           placeholder="Subtitle URL (.vtt / .srt)"
                           className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-white/25 outline-none focus:border-blue-500/60"
                         />
                         <button
                           onClick={addExternalSubtitle}
                           disabled={!subtitleUrlInput.trim() || isLoadingSubtitle}
                           className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:bg-white/5 disabled:text-white/30 text-xs font-bold transition-colors"
                         >
                           {isLoadingSubtitle ? <Loader2 size={14} className="animate-spin" /> : 'Add'}
                         </button>
                       </div>
                       {subtitleError && <p className="text-[10px] text-red-400 leading-snug">{subtitleError}</p>}
                       {externalSubtitle && (
                         <button
                           onClick={removeExternalSubtitle}
                           className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-white/30 hover:text-red-400 transition-colors"
                         >
                           <X size={12} /> Remove external subtitle
                         </button>
                       )}
                     </div>
                   </div>
                </div>
              </>
            )}
          </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
});

function srtToVtt(input: string): string {
  const normalized = input.replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '');
  const withVttTimestamps = normalized.replace(
    /(\d{2}:\d{2}:\d{2}),(\d{3})/g,
    '$1.$2',
  );
  return `WEBVTT\n\n${withVttTimestamps}`;
}

const SettingItem: React.FC<{ icon: React.ReactNode, label: string, value: string, onClick?: () => void }> = ({ icon, label, value, onClick }) => (
  <button 
    onClick={(e) => { e.stopPropagation(); onClick?.(); }}
    className="w-full flex items-center justify-between p-3 rounded-xl hover:bg-white/10 transition-all text-white group"
  >
    <div className="flex items-center gap-3">
      <div className="text-white/40 group-hover:text-blue-400 transition-colors">
        {icon}
      </div>
      <span className="text-sm font-medium">{label}</span>
    </div>
    <div className="flex items-center gap-2">
      <span className="text-[10px] md:text-xs text-white/40 font-bold">{value}</span>
      <ChevronRight size={14} className="text-white/20" />
    </div>
  </button>
);

const SubSettingItem: React.FC<{ label: string, active: boolean, onClick: () => void }> = ({ label, active, onClick }) => (
  <button 
    onClick={(e) => { e.stopPropagation(); onClick(); }}
    className={cn(
      "w-full flex items-center justify-between p-3 rounded-xl transition-all group",
      active ? "bg-blue-600/10 text-blue-400" : "text-white/60 hover:bg-white/5 hover:text-white"
    )}
  >
    <span className="text-sm font-medium">{label}</span>
    {active && <Check size={16} />}
  </button>
);
