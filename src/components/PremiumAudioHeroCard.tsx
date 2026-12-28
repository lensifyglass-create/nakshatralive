import React, { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, RotateCcw } from 'lucide-react';

export const FINAL_INTRO_MP3_URL =
  'https://res.cloudinary.com/p01lzfkd/video/upload/v1797320509/ElevenLabs_2026-12-15T05_29_18_Vikram_S_-_Gripping_Documentary_Host_pvc_s50_sim75_v4_1.mp3';

const INTRO_DURATION_FALLBACK_SEC = 218; // 03:38
type AudioSpeedOption = 0.75 | 1 | 1.25;

interface PremiumAudioHeroCardProps {
  onAudioStart?: () => void;
  pauseSignal?: number;
}

const VAANI_STARS = [
  { cx: 52, cy: 54, r: 1.5, delay: '0s' },
  { cx: 138, cy: 36, r: 2.0, delay: '0.6s' },
  { cx: 236, cy: 70, r: 1.4, delay: '1.2s' },
  { cx: 368, cy: 42, r: 2.1, delay: '0.4s' },
  { cx: 468, cy: 84, r: 1.7, delay: '1.7s' },
  { cx: 546, cy: 48, r: 1.9, delay: '0.9s' },
  { cx: 88, cy: 196, r: 1.6, delay: '1.4s' },
  { cx: 176, cy: 164, r: 1.3, delay: '2.1s' },
  { cx: 422, cy: 174, r: 1.8, delay: '0.3s' },
  { cx: 512, cy: 214, r: 1.5, delay: '1.5s' },
  { cx: 74, cy: 318, r: 1.9, delay: '1.0s' },
  { cx: 188, cy: 294, r: 1.4, delay: '0.7s' },
  { cx: 410, cy: 302, r: 2.0, delay: '1.9s' },
  { cx: 534, cy: 332, r: 1.6, delay: '0.5s' },
];

// Deterministic symmetrical harmonic profile for 3 multi-layered audio wave frequency bar layers
const FREQ_BACK_BARS = [
  0.34, 0.48, 0.62, 0.54, 0.78, 0.9, 0.68, 0.84, 0.96, 0.74, 0.88, 1.0,
  0.94, 0.82, 0.98, 0.86, 0.72, 0.92, 0.76, 0.6, 0.8, 0.56, 0.44, 0.32,
];

const FREQ_MID_BARS = [
  0.28, 0.44, 0.58, 0.74, 0.64, 0.88, 0.94, 0.7, 0.98, 0.82, 1.0, 0.9,
  0.92, 1.0, 0.84, 0.96, 0.72, 0.9, 0.84, 0.62, 0.7, 0.54, 0.42, 0.26,
];

const FREQ_FRONT_BARS = [
  0.22, 0.38, 0.52, 0.46, 0.68, 0.84, 0.62, 0.92, 0.76, 0.96, 0.88, 1.0,
  0.98, 0.86, 0.94, 0.78, 0.9, 0.64, 0.82, 0.66, 0.48, 0.5, 0.36, 0.2,
];

function formatCurrentTimer(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

function formatTotalTimer(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
}

export const PremiumAudioHeroCard: React.FC<PremiumAudioHeroCardProps> = ({
  onAudioStart,
  pauseSignal = 0,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(INTRO_DURATION_FALLBACK_SEC);
  const [hasDurationMetadata, setHasDurationMetadata] = useState(false);
  const [speed, setSpeed] = useState<AudioSpeedOption>(1);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    if (pauseSignal > 0 && audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
      setIsBuffering(false);
    }
  }, [pauseSignal]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const startPlaybackFrom = (startFromBeginning: boolean) => {
    const el = audioRef.current;
    if (!el) return;

    setLoadFailed(false);
    onAudioStart?.();

    if (startFromBeginning) {
      try {
        el.currentTime = 0;
        setCurrentTime(0);
      } catch {
        // ignore if metadata not loaded yet
      }
    }

    setIsBuffering(true);
    el.playbackRate = speed;

    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setHasStarted(true);
          setIsPlaying(true);
          setIsBuffering(false);
          el.playbackRate = speed;
        })
        .catch(() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setLoadFailed(true);
        });
    } else {
      setHasStarted(true);
      setIsPlaying(true);
      setIsBuffering(false);
    }
  };

  const handleMainPlayPause = () => {
    const el = audioRef.current;
    if (!el) return;

    if (!el.paused && !el.ended) {
      el.pause();
      setIsPlaying(false);
      setIsBuffering(false);
      return;
    }

    const shouldRestart = !hasStarted || el.ended;
    startPlaybackFrom(shouldRestart);
  };

  const handleRestartFromStart = () => {
    startPlaybackFrom(true);
  };

  const handleSpeedClick = (nextSpeed: AudioSpeedOption) => {
    setSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = audioRef.current;
    if (!el) return;
    const targetDur =
      el.duration && isFinite(el.duration) && el.duration > 0 ? el.duration : duration;
    if (targetDur <= 0) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const ratio = rect.width > 0 ? clickX / rect.width : 0;
    const seekSec = ratio * targetDur;
    try {
      el.currentTime = seekSec;
      setCurrentTime(seekSec);
    } catch {
      // ignore seek before metadata load
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const activeEnergy = isPlaying || isBuffering;
  const playLabel = hasDurationMetadata ? `Tap to Play (${formatTotalTimer(duration)})` : 'Tap to Play';

  return (
    <article
      className={`relative h-full rounded-[24px] overflow-hidden backdrop-blur-2xl p-6 sm:p-8 flex flex-col justify-between gap-6 transition-all duration-300 border ${
        activeEnergy
          ? 'border-[#FFD700]/80 bg-gradient-to-br from-[#04060D] via-[#060C1E] to-[#0A1432] shadow-[0_0_64px_rgba(255,215,0,0.24),inset_0_0_44px_rgba(255,215,0,0.08)]'
          : 'border-[#D4AF37]/45 bg-gradient-to-br from-[#04060D] via-[#060C1E] to-[#0A1432] shadow-[0_0_46px_rgba(212,175,55,0.14),inset_0_0_32px_rgba(212,175,55,0.05)]'
      }`}
    >
      {/* Pure-Code Background: Soft Golden Center Glow + Left-to-Right Liquid Silk Waves + Constellation Stars */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Soft golden radial aura behind center */}
        <div
          className={`absolute inset-0 transition-opacity duration-500 ${
            activeEnergy ? 'opacity-100' : 'opacity-80'
          } bg-[radial-gradient(circle_at_50%_52%,rgba(255,215,0,0.24),rgba(212,175,55,0.08)_38%,rgba(4,6,13,0.92)_76%)]`}
        />

        {/* Golden liquid silk waves flowing slowly left to right */}
        <svg
          viewBox="0 0 1200 400"
          preserveAspectRatio="none"
          className="absolute inset-y-0 left-0 w-[200%] h-full animate-vaani-silk-a"
        >
          <defs>
            <linearGradient id="vaaniSilkGradA" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.14" />
              <stop offset="25%" stopColor="#FFD700" stopOpacity="0.3" />
              <stop offset="50%" stopColor="#D4AF37" stopOpacity="0.14" />
              <stop offset="75%" stopColor="#FFD700" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.14" />
            </linearGradient>
            <linearGradient id="vaaniSilkRibbonA" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFD700" stopOpacity="0.15" />
              <stop offset="25%" stopColor="#FFF0A8" stopOpacity="0.56" />
              <stop offset="50%" stopColor="#FFD700" stopOpacity="0.15" />
              <stop offset="75%" stopColor="#FFF0A8" stopOpacity="0.56" />
              <stop offset="100%" stopColor="#FFD700" stopOpacity="0.15" />
            </linearGradient>
          </defs>
          <path
            d="M0,140 C50,95 100,95 150,140 C200,185 250,185 300,140 C350,95 400,95 450,140 C500,185 550,185 600,140 C650,95 700,95 750,140 C800,185 850,185 900,140 C950,95 1000,95 1050,140 C1100,185 1150,185 1200,140 L1200,255 C1150,295 1100,295 1050,255 C1000,215 950,215 900,255 C850,295 800,295 750,255 C700,215 650,215 600,255 C550,295 500,295 450,255 C400,215 350,215 300,255 C250,295 200,295 150,255 C100,215 50,215 0,255 Z"
            fill="url(#vaaniSilkGradA)"
          />
          <path
            d="M0,144 C50,99 100,99 150,144 C200,189 250,189 300,144 C350,99 400,99 450,144 C500,189 550,189 600,144 C650,99 700,99 750,144 C800,189 850,189 900,144 C950,99 1000,99 1050,144 C1100,189 1150,189 1200,144"
            fill="none"
            stroke="url(#vaaniSilkRibbonA)"
            strokeWidth="1.5"
          />
        </svg>

        <svg
          viewBox="0 0 1200 400"
          preserveAspectRatio="none"
          className="absolute inset-y-0 left-0 w-[200%] h-full animate-vaani-silk-b"
        >
          <defs>
            <linearGradient id="vaaniSilkGradB" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#B8860B" stopOpacity="0.1" />
              <stop offset="25%" stopColor="#FFE484" stopOpacity="0.24" />
              <stop offset="50%" stopColor="#B8860B" stopOpacity="0.1" />
              <stop offset="75%" stopColor="#FFE484" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#B8860B" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="vaaniSilkRibbonB" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFD700" stopOpacity="0.1" />
              <stop offset="25%" stopColor="#FFF0A8" stopOpacity="0.42" />
              <stop offset="50%" stopColor="#FFD700" stopOpacity="0.1" />
              <stop offset="75%" stopColor="#FFF0A8" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#FFD700" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          <path
            d="M0,268 C75,218 225,318 300,268 C375,218 525,318 600,268 C675,218 825,318 900,268 C975,218 1125,318 1200,268 L1200,400 L0,400 Z"
            fill="url(#vaaniSilkGradB)"
          />
          <path
            d="M0,270 C75,220 225,320 300,270 C375,220 525,320 600,270 C675,220 825,320 900,270 C975,220 1125,320 1200,270"
            fill="none"
            stroke="url(#vaaniSilkRibbonB)"
            strokeWidth="1.2"
          />
        </svg>

        {/* Thin golden constellation lines & twinkling stars */}
        <svg
          viewBox="0 0 600 400"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          <g className="animate-hero-constellation">
            <path
              d="M52,54 L138,36 L236,70 L368,42 L468,84 L546,48 M138,36 L176,164 L88,196 L74,318 L188,294 M368,42 L422,174 L512,214 L410,302 L534,332"
              fill="none"
              stroke="#D4AF37"
              strokeOpacity="0.3"
              strokeWidth="0.9"
              strokeDasharray="3 4"
            />
            {VAANI_STARS.map((st, idx) => (
              <g key={idx}>
                <circle
                  cx={st.cx}
                  cy={st.cy}
                  r={st.r * 2.5}
                  fill="#FFD700"
                  fillOpacity="0.18"
                  className="animate-star-twinkle"
                  style={{ animationDelay: st.delay }}
                />
                <circle
                  cx={st.cx}
                  cy={st.cy}
                  r={st.r}
                  fill={idx % 2 === 0 ? '#FFF7D1' : '#FFD700'}
                  className="animate-star-twinkle"
                  style={{ animationDelay: st.delay }}
                />
              </g>
            ))}
          </g>
        </svg>

        {/* Multi-layered background audio wave frequency bars (visible & pulsing when playing) */}
        <div
          className={`absolute inset-x-4 bottom-24 h-28 flex items-end justify-between gap-1 transition-opacity duration-500 ${
            isPlaying ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {/* Back harmonic layer */}
          <div className="absolute inset-0 flex items-end justify-between gap-1 px-1">
            {FREQ_BACK_BARS.map((amp, i) => (
              <span
                key={`back-${i}`}
                className={`flex-1 rounded-t-full bg-gradient-to-t from-[#9E7B1C]/20 via-[#D4AF37]/35 to-[#FFD700]/55 ${
                  isPlaying ? 'animate-freq-back' : ''
                }`}
                style={{
                  height: `${Math.round(amp * 100)}%`,
                  animationDelay: `${((i * 0.09) % 1.1).toFixed(2)}s`,
                  animationDuration: `${(1.15 / speed).toFixed(2)}s`,
                }}
              />
            ))}
          </div>

          {/* Mid luminous gold layer */}
          <div className="absolute inset-0 flex items-end justify-between gap-1.5 px-2.5">
            {FREQ_MID_BARS.map((amp, i) => (
              <span
                key={`mid-${i}`}
                className={`flex-1 rounded-t-full bg-gradient-to-t from-[#B8860B]/25 via-[#FFD700]/45 to-[#FFF3B0]/70 blur-[0.3px] ${
                  isPlaying ? 'animate-freq-mid' : ''
                }`}
                style={{
                  height: `${Math.round(amp * 82)}%`,
                  animationDelay: `${((i * 0.13) % 0.95).toFixed(2)}s`,
                  animationDuration: `${(0.88 / speed).toFixed(2)}s`,
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Single Official Male Voice MP3 Audio — NO autoplay, NO download */}
      <audio
        ref={audioRef}
        src={FINAL_INTRO_MP3_URL}
        preload="metadata"
        playsInline
        controlsList="nodownload"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (d && isFinite(d) && d > 0) {
            setDuration(Math.round(d));
            setHasDurationMetadata(true);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
        }}
        onPlaying={() => {
          setHasStarted(true);
          setIsPlaying(true);
          setIsBuffering(false);
          setLoadFailed(false);
        }}
        onPause={() => {
          setIsPlaying(false);
          setIsBuffering(false);
        }}
        onEnded={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setHasStarted(false);
          setCurrentTime(0);
        }}
        onWaiting={() => {
          if (isPlaying) setIsBuffering(true);
        }}
        onCanPlay={() => {
          setIsBuffering(false);
        }}
        onError={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setLoadFailed(true);
        }}
      />

      {/* Top Header Text */}
      <div className="relative z-10 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#D4AF37]/85">
          <span>Male Voice</span>
          {hasDurationMetadata && (
            <span className="font-mono-tech text-[#F5F2EB]/65">{formatTotalTimer(duration)}</span>
          )}
        </div>
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-wide text-[#FFD700] leading-tight drop-shadow-[0_0_18px_rgba(255,215,0,0.35)]">
          NAKSHATRA VAANI
        </h2>
        <p className="text-base sm:text-lg font-semibold text-white">
          3 Min Me Apni Kismat Suno
        </p>
        <p className="text-xs sm:text-sm text-[#F5F2EB]/75 leading-relaxed max-w-md">
          3 minute me jaano - tumhara Nakshatra, tumhara nature, aur tumhara aane wala time.
        </p>
      </div>

      {/* Center Stage: Big Golden Circle + Black Mic Icon + 2 Outer Breathing/Glowing Rings */}
      <div className="relative z-10 flex flex-col items-center justify-center py-4 gap-5">
        <div className="relative flex items-center justify-center">
          {/* Outer Glowing Ring 1 */}
          <span
            aria-hidden="true"
            className={`absolute w-40 h-40 sm:w-44 sm:h-44 rounded-full pointer-events-none transition-all duration-300 ${
              activeEnergy
                ? 'border-2 border-[#FFD700]/70 bg-[#FFD700]/16 shadow-[0_0_48px_rgba(255,215,0,0.45)] animate-vaani-ring-fast-1'
                : 'border border-[#FFD700]/35 bg-[#FFD700]/8 shadow-[0_0_26px_rgba(212,175,55,0.2)] animate-vaani-ring-slow-1'
            }`}
          />

          {/* Outer Glowing Ring 2 */}
          <span
            aria-hidden="true"
            className={`absolute w-32 h-32 sm:w-36 sm:h-36 rounded-full pointer-events-none transition-all duration-300 ${
              activeEnergy
                ? 'border-2 border-[#FFF0A8]/85 bg-[#FFD700]/22 shadow-[0_0_34px_rgba(255,215,0,0.65)] animate-vaani-ring-fast-2'
                : 'border border-[#FFD700]/50 bg-[#FFD700]/12 shadow-[0_0_18px_rgba(212,175,55,0.25)] animate-vaani-ring-slow-2'
            }`}
          />

          {/* Center Big Golden Circle with Black Mic Icon */}
          <button
            type="button"
            onClick={handleMainPlayPause}
            aria-label={isPlaying ? 'Pause Nakshatra Vaani' : playLabel}
            className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center bg-gradient-to-br from-[#FFF3B0] via-[#FFD700] to-[#B8860B] text-[#050505] transition-all duration-200 cursor-pointer hover:scale-105 active:scale-95 ${
              activeEnergy
                ? 'shadow-[0_0_54px_rgba(255,215,0,0.88),0_0_18px_rgba(255,244,184,0.8)] animate-vaani-mic-bounce'
                : 'shadow-[0_0_36px_rgba(212,175,55,0.5)]'
            }`}
          >
            {isBuffering ? (
              <span className="w-8 h-8 border-3 border-[#050505] border-t-transparent rounded-full animate-spin" />
            ) : (
              <Mic className="w-10 h-10 sm:w-11 sm:h-11 text-[#050505] stroke-[2.25]" />
            )}
          </button>
        </div>

        {/* Action Prompt + Pause / Resume / Restart */}
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleMainPlayPause}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold flex items-center gap-2 hover:brightness-110 transition-all cursor-pointer shadow-[0_0_24px_rgba(212,175,55,0.3)] whitespace-nowrap shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="w-4 h-4 fill-[#050505]" />
                <span>Pause</span>
              </>
            ) : hasStarted ? (
              <>
                <Play className="w-4 h-4 fill-[#050505]" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-[#050505]" />
                <span>{playLabel}</span>
              </>
            )}
          </button>

          {hasStarted && (
            <button
              type="button"
              onClick={handleRestartFromStart}
              aria-label="Restart from beginning"
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#D4AF37]/45 bg-[#04060D]/85 text-[#FFD700] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#D4AF37]/15 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>0:00</span>
            </button>
          )}
        </div>
      </div>

      {/* Bottom Controls: Dynamic Multi-Layered Frequency Spectrum + Progress Bar + Speed */}
      <div className="relative z-10 space-y-4">
        {/* Crisp multi-layered foreground equalizer frequency bars when playing */}
        <div
          aria-hidden="true"
          className={`transition-all duration-300 overflow-hidden ${
            isPlaying ? 'h-10 opacity-100' : 'h-0 opacity-0'
          }`}
        >
          <div className="relative h-full w-full flex items-end justify-between gap-[3px] px-1">
            {/* Sub-layer: warm amber base bars */}
            <div className="absolute inset-x-1 inset-y-0 flex items-end justify-between gap-[3px]">
              {FREQ_MID_BARS.map((amp, i) => (
                <span
                  key={`eq-sub-${i}`}
                  className={`flex-1 rounded-full bg-gradient-to-t from-[#D4AF37]/25 to-[#FFD700]/55 ${
                    isPlaying ? 'animate-freq-back' : ''
                  }`}
                  style={{
                    height: `${Math.round(amp * 92)}%`,
                    animationDelay: `${((i * 0.07) % 0.85).toFixed(2)}s`,
                    animationDuration: `${(1.05 / speed).toFixed(2)}s`,
                  }}
                />
              ))}
            </div>

            {/* Foreground layer: high-contrast luminous gold/ivory frequency peaks */}
            {FREQ_FRONT_BARS.map((amp, i) => (
              <span
                key={`eq-front-${i}`}
                className={`relative z-10 flex-1 rounded-full bg-gradient-to-t from-[#B8860B] via-[#FFD700] to-[#FFF7D6] shadow-[0_0_8px_rgba(255,215,0,0.45)] ${
                  isPlaying ? 'animate-freq-front' : ''
                }`}
                style={{
                  height: `${Math.round(amp * 100)}%`,
                  animationDelay: `${((i * 0.06) % 0.72).toFixed(2)}s`,
                  animationDuration: `${(0.72 / speed).toFixed(2)}s`,
                }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div
            role="slider"
            tabIndex={0}
            aria-label="Audio progress"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            onClick={handleSeek}
            className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden cursor-pointer relative"
          >
            <div
              className="h-full bg-gradient-to-r from-[#D4AF37] via-[#FFD700] to-[#FFF2B2] transition-all duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs font-mono-tech">
            <span className="text-[#FFD700] font-semibold">{formatCurrentTimer(currentTime)}</span>
            <span className="text-[#F5F2EB]/60">{formatTotalTimer(duration)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <span className="text-xs text-[#F5F2EB]/65">Playback Speed</span>

          <div className="flex items-center p-1 rounded-xl bg-[#04060D]/90 border border-white/15">
            {([0.75, 1, 1.25] as AudioSpeedOption[]).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => handleSpeedClick(spd)}
                className={`px-3 py-1.5 text-xs font-mono-tech rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  speed === spd
                    ? 'bg-[#D4AF37] text-[#050505] font-bold'
                    : 'text-[#F5F2EB]/75 hover:text-[#F5F2EB]'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        {loadFailed && (
          <p className="text-sm text-amber-200 bg-amber-500/10 border border-amber-400/35 rounded-xl px-4 py-2.5 text-center">
            Audio load nahi hua, dobara try karein
          </p>
        )}
      </div>
    </article>
  );
};
