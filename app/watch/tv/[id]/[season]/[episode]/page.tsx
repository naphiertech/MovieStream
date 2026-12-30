'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, ChevronRight, Settings, Timer } from 'lucide-react';
import { notFound, useParams, useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import type { TVShow, Episode } from '@/lib/tmdb';
import { ActorList } from '@/components/ActorList';
import { SubtitleOverlay } from '@/components/SubtitleOverlay';
import { lockLandscape, isMobile, unlockOrientation } from '@/lib/orientation';
import { CustomPlayer } from '@/components/CustomPlayer';

export interface VideoSource {
  id: string;
  name: string;
  url: string;
  quality: string;
}

export default function TVWatchPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const season = parseInt(params.season as string);
  const episode = parseInt(params.episode as string);
  
  const [show, setShow] = useState<TVShow | null>(null);
  const [currentEpisode, setCurrentEpisode] = useState<Episode | null>(null);
  const [nextEpisode, setNextEpisode] = useState<Episode | null>(null);
  const [prevEpisode, setPrevEpisode] = useState<Episode | null>(null);
  const [sources, setSources] = useState<VideoSource[]>([]);
  const [activeSource, setActiveSource] = useState<VideoSource | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showSubtitleSync, setShowSubtitleSync] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [autoPlayNext, setAutoPlayNext] = useState(true);
  const [autoSkipIntro, setAutoSkipIntro] = useState(false);
  const [isLightsOff, setIsLightsOff] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const playerRef = useRef<HTMLDivElement>(null);

  const [playbackData, setPlaybackData] = useState<any | null>(null);
  const [isCustomPlayerActive, setIsCustomPlayerActive] = useState(false);

  const handlePlayerError = (err: any) => {
    console.error('[TVWatchPage] Custom Player encountered fatal error, failing over to iframe:', err);
    setIsCustomPlayerActive(false);
  };

  const handleSourceSelect = async (source: VideoSource) => {
    setActiveSource(source);
    if (source.id === 'vidlink') {
      if (!playbackData) {
        try {
          const streamRes = await fetch(`/api/stream/tv/${id}/${season}/${episode}`);
          if (streamRes.ok) {
            const streamData = await streamRes.json();
            setPlaybackData(streamData);
            setIsCustomPlayerActive(true);
            return;
          }
        } catch (err) {
          console.warn('[TVWatchPage] Direct stream fetch fallback to iframe:', err);
        }
      } else {
        setIsCustomPlayerActive(true);
        return;
      }
    }
    setIsCustomPlayerActive(false);
  };

  // Handle manual "Next Episode"
  const handleNext = useCallback(() => {
    if (nextEpisode) {
      router.push(`/watch/tv/${id}/${nextEpisode.season_number}/${nextEpisode.episode_number}`);
    }
  }, [nextEpisode, router, id]);

  // Handle manual "Previous Episode"
  const handlePrev = useCallback(() => {
    if (prevEpisode) {
      router.push(`/watch/tv/${id}/${prevEpisode.season_number}/${prevEpisode.episode_number}`);
    }
  }, [prevEpisode, router, id]);

  // Sync preferences on load
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setAutoPlay(localStorage.getItem('movieStream_autoPlay') !== 'false');
      setAutoPlayNext(localStorage.getItem('movieStream_autoPlayNext') !== 'false');
      setAutoSkipIntro(localStorage.getItem('movieStream_autoSkipIntro') === 'true');
    }
  }, []);

  // Dynamic Browser Tab Name
  useEffect(() => {
    if (show?.title && currentEpisode?.name) {
      document.title = `Watching ${show.title} S${season}:E${episode} - ${currentEpisode.name} | MoviesStream`;
    } else if (show?.title) {
      document.title = `Watching ${show.title} S${season}:E${episode} | MoviesStream`;
    }
  }, [show?.title, currentEpisode?.name, season, episode]);

  useEffect(() => {
    const handleOrientation = () => {
      setIsPortrait(window.innerHeight > window.innerWidth);
    };
    
    handleOrientation();
    window.addEventListener('resize', handleOrientation);
    window.addEventListener('orientationchange', handleOrientation);
    
    return () => {
      window.removeEventListener('resize', handleOrientation);
      window.removeEventListener('orientationchange', handleOrientation);
    };
  }, []);

  // Fullscreen → Auto-Landscape Link
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isFs = !!(
        document.fullscreenElement || 
        (document as any).webkitFullscreenElement || 
        (document as any).mozFullScreenElement
      );

      if (isFs && isMobile()) {
        if (playerRef.current) {
          lockLandscape(playerRef.current);
        }
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
    };
  }, []);

  // Programmatically intercept and block popup ad tabs from providers
  useEffect(() => {
    const originalWindowOpen = window.open;
    window.open = function (url, target, features) {
      console.warn('🛡️ Popup blocked programmatically:', url);
      return null;
    };
    return () => {
      window.open = originalWindowOpen;
    };
  }, []);

  // Listen for ended messages from Vidy, VidLink, or Viduki iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const allowedOrigins = new Set(['https://vidy.st', 'https://www.vidy.st', 'https://vidlink.pro', 'https://www.vidlink.pro', 'https://viduki.net', 'https://www.viduki.net']);
      if (allowedOrigins.has(event.origin)) {
        try {
          let data = event.data;
          if (typeof data === 'string' && data.startsWith('{')) {
            data = JSON.parse(data);
          }
          const isEnded = data === 'ended' || data?.event === 'ended' || data?.type === 'ended';
          if (isEnded) {
            console.log('Iframe video ended!');
            if (autoPlayNext && nextEpisode) {
              setCountdown(5);
            }
          }
        } catch (e) {
          // ignore error
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [nextEpisode, autoPlayNext]);

  // Handle auto-play countdown ticking
  useEffect(() => {
    if (countdown === null) return;
    if (countdown === 0) {
      setCountdown(null);
      handleNext();
      return;
    }

    const timer = setTimeout(() => {
      setCountdown(countdown - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [countdown, handleNext]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

      try {
        const showRes = await fetch(`/api/tv/${id}`, { signal: controller.signal });
        if (!showRes.ok) throw new Error('Could not connect to Series Server');
        const showData = await showRes.json();
        setShow(showData);
        
        const seasonRes = await fetch(`/api/tv/${id}/season/${season}`, { signal: controller.signal });
        if (!seasonRes.ok) throw new Error('Could not connect to Season Server');
        const seasonData = await seasonRes.json();
        
        const epData = seasonData.episodes?.find((e: any) => e.episode_number === episode);
        if (!epData) throw new Error('Episode not found in this season');
        setCurrentEpisode(epData);
        
        // Find next episode
        let next = seasonData.episodes?.find((e: any) => e.episode_number === episode + 1);
        if (!next && season < showData.numberOfSeasons) {
           const nextSeasonRes = await fetch(`/api/tv/${id}/season/${season + 1}`, { signal: controller.signal });
           if (nextSeasonRes.ok) {
             const nextSeasonData = await nextSeasonRes.json();
             next = nextSeasonData.episodes?.[0];
           }
        }
        setNextEpisode(next);

        // Find previous episode
        let prev = seasonData.episodes?.find((e: any) => e.episode_number === episode - 1);
        if (!prev && season > 1) {
           const prevSeasonRes = await fetch(`/api/tv/${id}/season/${season - 1}`, { signal: controller.signal });
           if (prevSeasonRes.ok) {
             const prevSeasonData = await prevSeasonRes.json();
             prev = prevSeasonData.episodes?.[prevSeasonData.episodes.length - 1];
           }
        }
        setPrevEpisode(prev);

        // Map sources: Vidy (Primary Default), VidLink (Secondary), Viduki (3rd Backup)
        const sourcesList = [
          {
            id: 'vidy',
            name: 'Vidy (Primary)',
            url: `https://vidy.st/tv/${id}/${season}/${episode}?color=84a98c`,
            quality: '1080p'
          },
          {
            id: 'vidlink',
            name: 'VidLink',
            url: `https://vidlink.pro/tv/${id}/${season}/${episode}?primaryColor=84a98c`,
            quality: '1080p'
          },
          {
            id: 'viduki',
            name: 'Viduki (Backup)',
            url: `https://viduki.net/1/tv/${id}/${season}/${episode}?color=84a98c`,
            quality: '1080p'
          }
        ];
        setSources(sourcesList);
        setActiveSource(sourcesList[0]);

        // Save history
        const history = JSON.parse(localStorage.getItem('watchHistory') || '[]');
        const newHistory = history.filter((h: any) => h.id !== id);
        newHistory.unshift({
          id: id,
          title: showData.title,
          posterUrl: showData.posterUrl,
          bannerUrl: showData.bannerUrl,
          timestamp: Date.now(),
          type: 'tv',
          season,
          episode
        });
        localStorage.setItem('watchHistory', JSON.stringify(newHistory.slice(0, 20)));

      } catch (err: any) {
        console.error("TV Data Fetch Error:", err);
        setError(err.name === 'AbortError' ? 'Signal Timeout: Server is taking too long to respond.' : err.message);
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    };

    if (id) fetchData();
  }, [id, season, episode]);

  // Get dynamic source URL respecting preferences
  const getSourceUrl = (sourceId: string) => {
    if (sourceId === 'vidy') {
      return `https://vidy.st/tv/${id}/${season}/${episode}?color=84a98c&autoplay=${autoPlay ? 'true' : 'false'}&nextEpisode=true&episodeSelector=true&autoplayNextEpisode=${autoPlayNext ? 'true' : 'false'}`;
    }
    if (sourceId === 'vidlink') {
      return `https://vidlink.pro/tv/${id}/${season}/${episode}?primaryColor=84a98c&autoplay=${autoPlay ? 1 : 0}`;
    }
    if (sourceId === 'viduki') {
      return `https://viduki.net/1/tv/${id}/${season}/${episode}?color=84a98c`;
    }
    return `https://vidy.st/tv/${id}/${season}/${episode}?color=84a98c&autoplay=${autoPlay ? 'true' : 'false'}&nextEpisode=true&episodeSelector=true&autoplayNextEpisode=${autoPlayNext ? 'true' : 'false'}`;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#060606] text-white">
        <Loader2 className="animate-spin text-sage-400 mb-8" size={64} />
        <p className="text-white font-black text-[12px] uppercase tracking-[4px] animate-pulse">Syncing Signal...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#060606] text-white px-10 text-center">
        <div className="w-20 h-20 rounded-full bg-sage-500/10 flex items-center justify-center text-sage-400 mb-8 border border-sage-500/20">
          <Settings size={40} className="animate-pulse" />
        </div>
        <h2 className="text-white font-black text-2xl uppercase italic tracking-tight mb-4">Signal Interrupted</h2>
        <p className="text-white/40 text-[10px] font-black uppercase tracking-[2px] max-w-md leading-relaxed mb-10">
          {error}
        </p>
        <button 
          onClick={() => window.location.reload()}
          className="px-10 py-4 bg-white text-black font-black text-[12px] uppercase tracking-[2px] rounded-2xl hover:bg-[#84a98c] hover:text-black hover:shadow-[0_0_20px_rgba(132,169,140,0.3)] transition-[color,background-color,box-shadow,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97]"
        >
          Re-initialize Signal
        </button>
      </div>
    );
  }

  if (!show || !currentEpisode) return null;

  return (
    <div className="min-h-screen bg-[#060606] flex flex-col relative overflow-x-hidden">
      {/* Full-Viewport Theater Wrapper: Dedicated Slim Bar Above Player (Zero Iframe Overlap) */}
      <div className="w-full h-[100dvh] flex flex-col bg-black relative z-20">
        <header className="h-12 shrink-0 bg-[#060606] border-b border-white/[0.06] px-4 md:px-8 flex items-center justify-between gap-4 z-30">
          <Link 
            href={`/tv/${id}`} 
            onClick={() => {
              if (typeof window !== 'undefined' && (document.fullscreenElement || (document as any).webkitFullscreenElement)) {
                unlockOrientation();
              }
            }}
            className="group inline-flex items-center gap-2 bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 hover:border-[#84a98c]/40 px-3.5 py-1.5 rounded-xl text-white/80 hover:text-white transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97]"
          >
            <ArrowLeft size={15} className="md:group-hover:-translate-x-0.5 md:transition-transform md:duration-150 md:ease-[var(--ease-out-ui)]" />
            <span className="text-[11px] font-black uppercase tracking-[2px]">Exit</span>
          </Link>

          <div className="flex items-center gap-2.5 text-[10px] font-bold uppercase tracking-[1.5px] text-white/50">
            <span className="px-2 py-0.5 rounded-md bg-sage-600/20 border border-sage-500/30 text-sage-300">
              S{season} · E{episode}
            </span>
            {activeSource && (
              <span className="hidden sm:inline text-white/40">{activeSource.name}</span>
            )}
          </div>
        </header>

        {/* Video Player */}
        <div ref={playerRef} className="w-full flex-1 min-h-0 bg-black relative overflow-hidden group">
        {isCustomPlayerActive && playbackData ? (
          <div className="relative w-full h-full">
            <CustomPlayer
              videoUrl={playbackData.videoUrl}
              qualities={playbackData.qualities}
              captions={playbackData.captions}
              providerId={playbackData.providerId}
              autoPlay={autoPlay}
              onFatalError={handlePlayerError}
              onEnded={() => {
                if (autoPlayNext && nextEpisode) {
                  setCountdown(5);
                }
              }}
            />
          </div>
        ) : activeSource ? (
          <div className="relative w-full h-full">
            <iframe
              src={getSourceUrl(activeSource.id)}
              className="w-full h-full border-0"
              allowFullScreen
              referrerPolicy="no-referrer"
              allow="accelerometer; autoplay *; clipboard-write; encrypted-media; fullscreen *; gyroscope; picture-in-picture"
            />
            
            {/* Custom Subtitle Overlay */}
            {showSubtitleSync && <SubtitleOverlay />}

            {/* Countdown Overlay */}
            <AnimatePresence>
              {countdown !== null && nextEpisode && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                  className="absolute inset-0 bg-[#060606]/90 backdrop-blur-xl flex flex-col items-center justify-center z-40"
                >
                  <div className="bg-[#0c0c0e]/95 border border-white/10 rounded-[2rem] p-8 max-w-sm w-[90%] mx-auto text-center flex flex-col items-center shadow-2xl">
                    <div className="relative w-20 h-20 flex items-center justify-center mb-6">
                      <div className="w-20 h-20 rounded-full border-2 border-sage-500/20 animate-ping absolute" />
                      <div className="w-16 h-16 rounded-full bg-sage-500/10 border border-sage-500/20 flex items-center justify-center text-sage-400 font-black text-2xl">
                        {countdown}
                      </div>
                    </div>
                    <span className="text-sage-400 text-[9px] font-black uppercase tracking-[2px] mb-2">Up Next</span>
                    <h3 className="text-white font-black text-lg italic uppercase tracking-tight mb-6 line-clamp-2 max-w-xs leading-snug font-outfit">
                      {nextEpisode.name}
                    </h3>
                    <div className="flex gap-4 w-full">
                      <button 
                        onClick={() => setCountdown(null)}
                        className="flex-1 py-3 bg-white/5 border border-white/10 text-white/60 hover:text-white hover:bg-white/10 font-black text-[10px] uppercase tracking-[2px] rounded-xl transition-[color,background-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button 
                        onClick={() => {
                          setCountdown(null);
                          handleNext();
                        }}
                        className="flex-1 py-3 bg-sage-600 text-white font-black text-[10px] uppercase tracking-[2px] rounded-xl hover:bg-sage-500 transition-[background-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97] shadow-[0_10px_25px_rgba(132,169,140,0.3)] cursor-pointer"
                      >
                        Play Now
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-white/20">
            <Loader2 className="animate-spin mb-4" />
            <p className="font-black uppercase tracking-[2px] text-xs">Awaiting TV signal...</p>
          </div>
        )}
      </div>
      </div>

      {/* Main Details Panel */}
      <div className="container mx-auto px-6 py-12 max-w-[1400px] z-20">
        <div className="bg-[#0c0c0e]/95 rounded-[2.5rem] p-8 md:p-12 border border-white/5 shadow-2xl">
          <div className="flex flex-col lg:flex-row items-center justify-between gap-10">
            <div className="flex flex-col md:flex-row items-center gap-10 w-full">
              <div className="flex flex-col gap-6 flex-grow w-full md:w-auto">
                <div className="flex flex-col">
                  <span className="text-white/30 text-[9px] font-black uppercase tracking-[2px] mb-2">Current Episode</span>
                  <h3 className="text-white font-black text-lg md:text-xl italic uppercase tracking-tight">{currentEpisode.name}</h3>
                </div>
                
                <div className="flex flex-wrap gap-2 md:gap-3">
                  {sources.map(source => (
                    <button
                      key={source.id}
                      onClick={() => handleSourceSelect(source)}
                      className={`px-4 md:px-6 py-2.5 md:py-3 rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-wider transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97] cursor-pointer ${
                        activeSource?.id === source.id 
                          ? 'bg-sage-600 text-white shadow-[0_10px_25px_rgba(132,169,140,0.3)]' 
                          : 'bg-white/5 text-white/40 hover:bg-white/10 hover:text-white border border-white/5'
                      }`}
                    >
                      {source.name}
                    </button>
                  ))}
                  
                  {/* Subtitle Sync Toggle */}
                  <button
                    onClick={() => setShowSubtitleSync(!showSubtitleSync)}
                    className={`px-4 md:px-6 py-2.5 md:py-3 rounded-xl text-[9px] md:text-[10px] font-black uppercase tracking-wider transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97] flex items-center gap-2 border border-white/5 cursor-pointer ${
                      showSubtitleSync 
                        ? 'bg-sage-600/20 text-sage-400 border-sage-600/40 shadow-[0_0_15px_rgba(132,169,140,0.2)]' 
                        : 'bg-white/5 text-white/40 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Timer size={14} className={showSubtitleSync ? 'animate-pulse' : ''} />
                    Sync Subtitles
                  </button>
                </div>

                {/* Premium Playback Option Toggles */}
                <div className="flex flex-wrap items-center gap-6 mt-2 pt-4 border-t border-white/5 text-[10px] md:text-[11px] font-black uppercase tracking-[1px] text-white/50 select-none">
                  {/* Autoplay checkbox */}
                  <button 
                    onClick={() => {
                      const newVal = !autoPlay;
                      setAutoPlay(newVal);
                      localStorage.setItem('movieStream_autoPlay', String(newVal));
                    }}
                    className="flex items-center gap-2 hover:text-white transition-colors duration-150 cursor-pointer"
                  >
                    <div className={`w-3.5 h-3.5 rounded flex items-center justify-center transition-colors duration-150 ${autoPlay ? 'bg-sage-600 text-white' : 'bg-white/5 border border-white/20'}`}>
                      {autoPlay && <span className="text-[9px] font-bold">✓</span>}
                    </div>
                    <span>Autoplay</span>
                  </button>

                  {/* Auto Skip Intro checkbox */}
                  <button 
                    onClick={() => {
                      const newVal = !autoSkipIntro;
                      setAutoSkipIntro(newVal);
                      localStorage.setItem('movieStream_autoSkipIntro', String(newVal));
                    }}
                    className="flex items-center gap-2 hover:text-white transition-colors duration-150 cursor-pointer"
                  >
                    <div className={`w-3.5 h-3.5 rounded flex items-center justify-center transition-colors duration-150 ${autoSkipIntro ? 'bg-sage-600 text-white' : 'bg-white/5 border border-white/20'}`}>
                      {autoSkipIntro && <span className="text-[9px] font-bold">✓</span>}
                    </div>
                    <span>Auto Skip Intro</span>
                  </button>

                  {/* Auto Next Episode checkbox */}
                  <button 
                    onClick={() => {
                      const newVal = !autoPlayNext;
                      setAutoPlayNext(newVal);
                      localStorage.setItem('movieStream_autoPlayNext', String(newVal));
                    }}
                    className="flex items-center gap-2 hover:text-white transition-colors duration-150 cursor-pointer"
                  >
                    <div className={`w-3.5 h-3.5 rounded flex items-center justify-center transition-colors duration-150 ${autoPlayNext ? 'bg-sage-600 text-white' : 'bg-white/5 border border-white/20'}`}>
                      {autoPlayNext && <span className="text-[9px] font-bold">✓</span>}
                    </div>
                    <span>Auto Next Episode</span>
                  </button>

                  {/* Shortcuts dialog toggle */}
                  <button 
                    onClick={() => setShowShortcuts(true)}
                    className="hover:text-white transition-colors duration-150 flex items-center gap-1 ml-auto cursor-pointer"
                  >
                    <span>⌘ Shortcuts</span>
                  </button>
                </div>
              </div>
              
              <div className="flex flex-col sm:flex-row items-center gap-6 md:gap-8 w-full md:w-auto">
                {nextEpisode && (
                  <button 
                      onClick={handleNext}
                      className="flex items-center justify-between gap-4 bg-white/5 border border-white/10 hover:border-sage-600/40 px-6 md:px-8 py-4 rounded-2xl group transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.98] w-full sm:w-auto cursor-pointer"
                  >
                      <div className="flex flex-col text-left font-outfit">
                          <span className="text-sage-400 text-[9px] font-black uppercase tracking-[2px]">Up Next</span>
                          <span className="text-white/60 font-bold text-xs md:text-sm tracking-tight line-clamp-1">{nextEpisode.name}</span>
                      </div>
                      <ChevronRight className="text-sage-400 md:group-hover:translate-x-1 md:transition-transform md:duration-150 md:ease-[var(--ease-out-ui)]" />
                  </button>
                )}

                <div className="flex items-center gap-6 bg-white/5 px-8 py-5 md:py-6 rounded-3xl border border-white/5 w-full sm:min-w-[180px] justify-center text-center font-outfit">
                  <div className="flex flex-col items-center">
                    <span className="text-white font-black text-lg md:text-xl leading-none italic">{activeSource?.quality}</span>
                    <span className="text-sage-400 text-[9px] font-black uppercase tracking-[1px] mt-1 font-outfit">Fiber Connection</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-16">
            {show.cast && <ActorList cast={show.cast} />}
          </div>

        </div>
      </div>

      {/* Keyboard Shortcuts Dialog */}
      <AnimatePresence>
        {showShortcuts && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setShowShortcuts(false)}
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              className="bg-[#0b0c10] border border-white/10 p-6 md:p-8 rounded-[2rem] max-w-sm w-full shadow-2xl relative"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-white font-black text-lg italic uppercase tracking-wider mb-4 border-b border-white/10 pb-2 flex items-center justify-between font-outfit">
                <span>⌨ Keyboard Controls</span>
                <span className="text-[#84a98c] text-[10px] tracking-normal not-italic font-medium bg-[#84a98c]/10 px-2 py-0.5 rounded">HLS Only</span>
              </h3>
              
              <div className="flex flex-col gap-3.5 mb-6">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/40 uppercase font-black tracking-wider">Play / Pause</span>
                  <span className="px-2.5 py-1 bg-white/10 rounded font-mono font-bold text-white">Space</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/40 uppercase font-black tracking-wider">Mute / Unmute</span>
                  <span className="px-2.5 py-1 bg-white/10 rounded font-mono font-bold text-white">M</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/40 uppercase font-black tracking-wider">Fullscreen</span>
                  <span className="px-2.5 py-1 bg-white/10 rounded font-mono font-bold text-white">F</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/40 uppercase font-black tracking-wider">Seek Backward</span>
                  <span className="px-2.5 py-1 bg-white/10 rounded font-mono font-bold text-white">← Left Arrow</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-white/40 uppercase font-black tracking-wider">Seek Forward</span>
                  <span className="px-2.5 py-1 bg-white/10 rounded font-mono font-bold text-white">→ Right Arrow</span>
                </div>
              </div>

              <button 
                onClick={() => setShowShortcuts(false)}
                className="w-full py-3 bg-white text-black hover:bg-[#84a98c] hover:text-black transition-[color,background-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97] font-black text-[11px] uppercase tracking-[2px] rounded-xl cursor-pointer"
              >
                Got It
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}


