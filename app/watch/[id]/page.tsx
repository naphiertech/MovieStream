'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ArrowLeft, Server, Settings, Loader2, Timer } from 'lucide-react';
import { useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { MovieCard } from '@/components/MovieCard';
import { ActorList } from '@/components/ActorList';
import { SubtitleOverlay } from '@/components/SubtitleOverlay';
import { lockLandscape, isMobile, unlockOrientation } from '@/lib/orientation';
import { Movie } from '@/lib/tmdb';
import { CustomPlayer } from '@/components/CustomPlayer';

export interface VideoSource {
  id: string;
  name: string;
  url: string;
  quality: string;
}

export default function WatchPage() {
  const params = useParams();
  const id = params.id as string;
  
  const [movie, setMovie] = useState<Movie | null>(null);
  const [sources, setSources] = useState<VideoSource[]>([]);
  const [activeSource, setActiveSource] = useState<VideoSource | null>(null);
  const [recommendations, setRecommendations] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSubtitleSync, setShowSubtitleSync] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [isLightsOff, setIsLightsOff] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const playerRef = useRef<HTMLDivElement>(null);

  const [playbackData, setPlaybackData] = useState<any | null>(null);
  const [isCustomPlayerActive, setIsCustomPlayerActive] = useState(false);

  const handlePlayerError = (err: any) => {
    console.error('[WatchPage] Custom Player encountered fatal error, failing over to iframe:', err);
    setIsCustomPlayerActive(false);
  };

  const handleSourceSelect = async (source: VideoSource) => {
    setActiveSource(source);
    if (source.id === 'vidlink') {
      if (!playbackData) {
        try {
          const streamRes = await fetch(`/api/stream/movie/${id}`);
          if (streamRes.ok) {
            const streamData = await streamRes.json();
            setPlaybackData(streamData);
            setIsCustomPlayerActive(true);
            return;
          }
        } catch (err) {
          console.warn('[WatchPage] Direct stream fetch fallback to iframe:', err);
        }
      } else {
        setIsCustomPlayerActive(true);
        return;
      }
    }
    setIsCustomPlayerActive(false);
  };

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

  // Sync preferences on load
  useEffect(() => {
    if (typeof window !== 'undefined') {
      setAutoPlay(localStorage.getItem('movieStream_autoPlay') !== 'false');
    }
  }, []);

  // Dynamic Browser Tab Name
  useEffect(() => {
    if (movie?.title) {
      document.title = `Watching ${movie.title} | MoviesStream`;
    }
  }, [movie?.title]);

  // Fullscreen → Auto-Landscape Link
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isFs = !!(
        document.fullscreenElement || 
        (document as any).webkitFullscreenElement || 
        (document as any).mozFullScreenElement
      );

      if (isFs && isMobile()) {
        // Trigger landscape lock if we entered fullscreen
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

  useEffect(() => {
    const fetchMovie = async () => {
      setLoading(true);
      setError(null);

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

      try {
        const res = await fetch(`/api/movies/${id}`, { signal: controller.signal });
        if (!res.ok) throw new Error('Could not connect to Movie Server');
        const data = await res.json();
        
        setMovie(data);
        setRecommendations(data.recommendations || []);
        
        // Stream Providers: Vidy (Primary Default), VidLink (Secondary), Viduki (3rd Backup)
        const sourcesList = [
          {
            id: 'vidy',
            name: 'Vidy (Primary)',
            url: `https://vidy.st/movie/${data.id}?color=84a98c`,
            quality: '1080p'
          },
          {
            id: 'vidlink',
            name: 'VidLink',
            url: `https://vidlink.pro/movie/${data.id}?primaryColor=84a98c`,
            quality: '1080p'
          },
          {
            id: 'viduki',
            name: 'Viduki (Backup)',
            url: `https://viduki.net/1/movie/${data.id}?color=84a98c`,
            quality: '1080p'
          }
        ];
        
        setSources(sourcesList);
        setActiveSource(sourcesList[0]);
        
        // Save history
        const history = JSON.parse(localStorage.getItem('watchHistory') || '[]');
        const newHistory = history.filter((h: any) => h.id !== data.id);
        newHistory.unshift({
          id: data.id,
          title: data.title,
          posterUrl: data.posterUrl,
          bannerUrl: data.bannerUrl,
          timestamp: Date.now(),
          type: 'movie'
        });
        localStorage.setItem('watchHistory', JSON.stringify(newHistory.slice(0, 20)));

      } catch (err: any) {
        console.error("Movie Data Fetch Error:", err);
        setError(err.name === 'AbortError' ? 'Signal Timeout: Server is taking too long to respond.' : err.message);
      } finally {
        clearTimeout(timeoutId);
        setLoading(false);
      }
    };

    if (id) fetchMovie();
  }, [id]);

  // Get dynamic source URL respecting preferences
  const getSourceUrl = (sourceId: string) => {
    if (sourceId === 'vidy') {
      return `https://vidy.st/movie/${movie?.id}?color=84a98c&autoplay=${autoPlay ? 'true' : 'false'}`;
    }
    if (sourceId === 'vidlink') {
      return `https://vidlink.pro/movie/${movie?.id}?primaryColor=84a98c&autoplay=${autoPlay ? 1 : 0}`;
    }
    if (sourceId === 'viduki') {
      return `https://viduki.net/1/movie/${movie?.id}?color=84a98c`;
    }
    return `https://vidy.st/movie/${movie?.id}?color=84a98c&autoplay=${autoPlay ? 'true' : 'false'}`;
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
          className="px-10 py-4 bg-white text-black font-black text-[12px] uppercase tracking-[2px] rounded-2xl hover:bg-sage-600 hover:text-white hover:shadow-[0_0_20px_rgba(132,169,140,0.3)] transition-[color,background-color,box-shadow,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97]"
        >
          Re-initialize Signal
        </button>
      </div>
    );
  }

  if (!movie) return null;

  return (
    <div className="min-h-screen bg-[#060606] flex flex-col relative overflow-x-hidden">
      {/* Full-Viewport Theater Wrapper: Dedicated Slim Bar Above Player (Zero Iframe Overlap) */}
      <div className="w-full h-[100dvh] flex flex-col bg-black relative z-20">
        <header className="h-12 shrink-0 bg-[#060606] border-b border-white/[0.06] px-4 md:px-8 flex items-center justify-between gap-4 z-30">
          <Link 
            href={`/movie/${movie.id}`} 
            onClick={() => {
              if (typeof window !== 'undefined' && (document.fullscreenElement || (document as any).webkitFullscreenElement)) {
                unlockOrientation();
              }
            }}
            className="group inline-flex items-center gap-2 bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 hover:border-sage-500/40 px-3.5 py-1.5 rounded-xl text-white/80 hover:text-white transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97]"
          >
            <ArrowLeft size={15} className="md:group-hover:-translate-x-0.5 md:transition-transform md:duration-150 md:ease-[var(--ease-out-ui)]" />
            <span className="text-[11px] font-black uppercase tracking-[2px]">Exit</span>
          </Link>

          {activeSource && (
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[1.5px] text-white/45">
              <span className="w-1.5 h-1.5 rounded-full bg-sage-400" />
              <span className="hidden sm:inline">{activeSource.name}</span>
              <span className="text-sage-400/90">{activeSource.quality}</span>
            </div>
          )}
        </header>

        {/* Video Player */}
        <div ref={playerRef} className="w-full flex-1 min-h-0 bg-black relative overflow-hidden group">
        {isCustomPlayerActive && playbackData ? (
          <CustomPlayer
            videoUrl={playbackData.videoUrl}
            qualities={playbackData.qualities}
            captions={playbackData.captions}
            providerId={playbackData.providerId}
            autoPlay={autoPlay}
            onFatalError={handlePlayerError}
          />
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

          </div>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-white/20">
            <Loader2 className="animate-spin mb-4" />
            <p className="font-black uppercase tracking-[2px] text-xs">Awaiting signal...</p>
          </div>
        )}
      </div>
      </div>

      {/* Controls & Server Switch */}
      <div className="container mx-auto px-6 py-12 max-w-[1400px] z-20">
        <div className="bg-[#0c0c0e]/95 rounded-[2.5rem] p-8 md:p-12 border border-white/5 shadow-2xl">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-10">
            
            {/* Server Selection */}
            <div className="flex-grow">
              <div className="flex items-center gap-3 text-white/30 mb-6">
                <Server size={18} className="text-sage-400" />
                <h3 className="font-black text-[11px] uppercase tracking-[2px] font-outfit">Switch Provider</h3>
              </div>
              <div className="flex flex-wrap gap-4">
                {sources.map(source => (
                  <button
                    key={source.id}
                    onClick={() => handleSourceSelect(source)}
                    className={`px-8 py-4 rounded-2xl text-[12px] font-black uppercase tracking-wider transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97] relative overflow-hidden group/btn cursor-pointer ${
                      activeSource?.id === source.id 
                        ? 'bg-sage-600 text-white shadow-[0_10px_30px_rgba(132,169,140,0.4)]' 
                        : 'bg-white/5 text-white/50 hover:bg-white/10 hover:text-white border border-white/5 hover:border-white/20'
                    }`}
                  >
                    {source.name}
                    {activeSource?.id === source.id && (
                      <div className="absolute inset-0 bg-white/10 pointer-events-none" />
                    )}
                  </button>
                ))}
                
                {/* Subtitle Sync Toggle */}
                <button
                  onClick={() => setShowSubtitleSync(!showSubtitleSync)}
                  className={`px-8 py-4 rounded-2xl text-[12px] font-black uppercase tracking-wider transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97] relative overflow-hidden group/btn border border-white/5 cursor-pointer ${
                    showSubtitleSync 
                      ? 'bg-sage-600/20 text-sage-400 border-sage-600/40 shadow-[0_0_15px_rgba(132,169,140,0.2)]' 
                      : 'bg-white/5 text-white/50 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Timer size={16} className={showSubtitleSync ? 'animate-pulse' : ''} />
                    Sync Pro Subtitles
                  </div>
                </button>
              </div>

              {/* Premium Playback Option Toggles */}
              <div className="flex flex-wrap items-center gap-6 mt-6 pt-6 border-t border-white/5 text-[10px] md:text-[11px] font-black uppercase tracking-[1px] text-white/50 select-none">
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

                {/* Shortcuts dialog toggle */}
                <button 
                  onClick={() => setShowShortcuts(true)}
                  className="hover:text-white transition-colors flex items-center gap-1 ml-auto"
                >
                  <span>⌘ Shortcuts</span>
                </button>
              </div>
            </div>

            {/* Quality Info */}
            {activeSource && (
              <div className="flex items-center gap-6 bg-white/5 px-8 py-6 rounded-3xl border border-white/5 shadow-lg">
                <div className="flex items-center gap-3 text-white/30">
                  <Settings size={20} className="text-sage-400" />
                  <span className="text-[11px] font-black uppercase tracking-[2px] font-outfit">Delivery:</span>
                </div>
                <div className="flex flex-col">
                  <span className="text-white font-black text-xl leading-none italic">{activeSource.quality}</span>
                  <span className="text-sage-400 text-[9px] font-black uppercase tracking-[1px] mt-1 font-outfit">Ultra Smooth</span>
                </div>
              </div>
            )}
          </div>

          <div className="mt-16">
            {movie.cast && <ActorList cast={movie.cast} />}
          </div>
          
          <div className="mt-12 pt-8 border-t border-white/5 flex items-center justify-between">
            <p className="text-[10px] text-white/20 uppercase tracking-[4px] font-black italic">
              Cinema Support • High Fidelity Streaming Platform
            </p>
            <div className="hidden sm:flex items-center gap-4">
              <div className="flex items-center gap-2 text-white/30 text-[10px] font-black uppercase tracking-[2px]">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                System Balanced
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* You May Like - Cineby Style */}
      {recommendations.length > 0 && (
        <div className="container mx-auto px-6 py-12 max-w-[1400px] z-20">
          <div className="flex items-center gap-3 mb-10">
            <div className="w-1.5 h-8 bg-sage-600 rounded-full shadow-[0_0_15px_rgba(132,169,140,0.45)]" />
            <h2 className="text-2xl font-black text-white uppercase tracking-tight italic">You May Like</h2>
          </div>
          
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {recommendations.slice(0, 12).map((rec) => (
              <MovieCard key={rec.id} movie={rec} layout="landscape" />
            ))}
          </div>
        </div>
      )}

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
                <span className="text-sage-400 text-[10px] tracking-normal not-italic font-medium bg-sage-600/10 px-2 py-0.5 rounded">HLS Only</span>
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
                className="w-full py-3 bg-white text-black hover:bg-sage-600 hover:text-white transition-[color,background-color,transform] duration-150 ease-[var(--ease-out-ui)] active:scale-[0.97] font-black text-[11px] uppercase tracking-[2px] rounded-xl cursor-pointer"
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
