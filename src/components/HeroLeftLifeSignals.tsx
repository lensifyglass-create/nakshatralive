import React, { useEffect, useState } from 'react';
import { ArrowRight, Mic, Sparkles, X } from 'lucide-react';
import {
  getTaraLifeSignals,
  type LanguageMode,
  type LifeSignalDomain,
  type AstroCalculationResult,
  type TaraInfo,
} from '../nakshatraData';

interface HeroLeftLifeSignalsProps {
  lang: LanguageMode;
  welcomeBanner: string | null;
  liveTelemetryLabel: string;
  istDate: string;
  istTime: string;
  heroTitlePrefix: string;
  heroTitleAccent: string;
  heroLeadStart: string;
  heroLeadMiddle: string;
  heroLeadEnd: string;
  liveNakshatraName: string;
  todayTara: TaraInfo;
  liveAstro: Pick<AstroCalculationResult, 'illumination' | 'moonPada' | 'tithiNumber'>;
  toneTextColor: (tone: TaraInfo['tone']) => string;
  goldEnergyLabel: string;
  viewDecodeLabel: string;
  askSaathiLabel: string;
  onViewDecode: () => void;
  onAskSaathi: () => void;
  janmaSectorLabel: string;
  janmaNakshatraName: string;
  padaLabel: string;
  moonPada: number;
  aksharLabel: string;
  naamAkshar: string;
  editBirthDetailsLabel: string;
  onEditBirthDetails: () => void;
}
const SIGNAL_IMAGES: Record<LifeSignalDomain, string> = {
  money: '/money.webp',
  career: '/career.webp',
  family: '/family.webp',
  health: '/health.webp',
  success: '/success.webp',
  love: '/love.webp',
};
function SignalSvgIcon({ domain }: { domain: LifeSignalDomain }) {
  if (domain === 'money') {
    return (
      <svg viewBox="0 0 32 32" className="w-7 h-7 animate-signal-glow" aria-hidden="true">
        <defs>
          <linearGradient id="sigCoinGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF0A8" />
            <stop offset="55%" stopColor="#FFD700" />
            <stop offset="100%" stopColor="#B8860B" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="12.5" fill="rgba(212,175,55,0.14)" stroke="url(#sigCoinGold)" strokeWidth="1.7" />
        <circle cx="16" cy="16" r="9.2" fill="none" stroke="rgba(255,215,0,0.4)" strokeWidth="0.8" strokeDasharray="2 2" />
        <path
          d="M11.5 11.2h8.5M11.5 14.5h8.5M15.2 11.2c2.1 0 3.2 1.2 3.2 2.9 0 1.8-1.3 2.9-3.5 2.9h-2.7l5.8 5.4"
          fill="none"
          stroke="#FFD700"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (domain === 'career') {
    return (
      <svg viewBox="0 0 32 32" className="w-7 h-7 animate-signal-glow" aria-hidden="true">
        <rect
          x="5.5"
          y="10.5"
          width="21"
          height="14.5"
          rx="3"
          fill="rgba(212,175,55,0.12)"
          stroke="#D4AF37"
          strokeWidth="1.5"
        />
        <path
          d="M12 10.5V8.4c0-.8.6-1.4 1.4-1.4h5.2c.8 0 1.4.6 1.4 1.4v2.1"
          fill="none"
          stroke="#D4AF37"
          strokeWidth="1.5"
        />
        <path
          d="M9 21.2l4.4-4.2 3.3 2.5 5.8-5.7"
          fill="none"
          stroke="#FFD700"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-career-line"
        />
        <path
          d="M19.8 13.5h3v3"
          fill="none"
          stroke="#FFF0A8"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (domain === 'family') {
    return (
      <svg viewBox="0 0 32 32" className="w-7 h-7 animate-signal-glow" aria-hidden="true">
        <circle cx="16" cy="16" r="12.5" fill="rgba(212,175,55,0.12)" stroke="#D4AF37" strokeWidth="1.4" />
        <path
          d="M16 22.3s-6.2-3.9-6.2-8.2c0-2 1.5-3.5 3.4-3.5 1.2 0 2.2.6 2.8 1.6.6-1 1.6-1.6 2.8-1.6 1.9 0 3.4 1.5 3.4 3.5 0 4.3-6.2 8.2-6.2 8.2z"
          fill="rgba(255,215,0,0.28)"
          stroke="#FFD700"
          strokeWidth="1.6"
          strokeLinejoin="round"
          className="animate-heartbeat-soft"
        />
      </svg>
    );
  }

  if (domain === 'health') {
    return (
      <svg viewBox="0 0 32 32" className="w-7 h-7 animate-signal-glow" aria-hidden="true">
        <path
          d="M16 6.2c2.3 2.4 3.4 4.9 3.4 7.3 0 1.4-.4 2.5-1 3.3 1.9-.6 3.7-.3 5.2.9-1 2.7-3.4 4.6-6.2 5.3-.9.2-1.9.2-2.8 0-2.8-.7-5.2-2.6-6.2-5.3 1.5-1.2 3.3-1.5 5.2-.9-.6-.8-1-1.9-1-3.3 0-2.4 1.1-4.9 3.4-7.3z"
          fill="rgba(212,175,55,0.14)"
          stroke="#D4AF37"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <path
          d="M4.5 17.5h5.2l2.1-4.2 2.7 7.6 2.5-5.6 1.9 2.2h8.6"
          fill="none"
          stroke="#FFD700"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-ecg-trace"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 animate-signal-glow" aria-hidden="true">
      {/* Trophy / Star */}
      <path
        d="M10.5 8.5h11v5.6c0 3.2-2.5 5.7-5.5 5.7s-5.5-2.5-5.5-5.7V8.5z"
        fill="rgba(255,215,0,0.2)"
        stroke="#FFD700"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M10.5 10.2H7.8c0 2.5 1.1 4.1 2.7 4.4M21.5 10.2h2.7c0 2.5-1.1 4.1-2.7 4.4M16 19.8v4.2M12.2 24.4h7.6"
        fill="none"
        stroke="#D4AF37"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* 4-second burst sparkles */}
      <g className="animate-star-burst">
        <path d="M16 3.2l.7 1.7 1.7.7-1.7.7L16 8l-.7-1.7-1.7-.7 1.7-.7z" fill="#FFF2B2" />
        <path d="M25.5 5.5l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z" fill="#FFD700" />
        <path d="M6.2 5.8l.4 1.1 1.1.4-1.1.4-.4 1.1-.4-1.1-1.1-.4 1.1-.4z" fill="#FFD700" />
      </g>
    </svg>
  );
}

export function HeroLeftLifeSignals({
  lang,
  welcomeBanner,
  liveTelemetryLabel,
  istDate,
  istTime,
  heroTitlePrefix,
  heroTitleAccent,
  heroLeadStart,
  heroLeadMiddle,
  heroLeadEnd,
  liveNakshatraName,
  todayTara,
  liveAstro,
  toneTextColor,
  goldEnergyLabel,
  viewDecodeLabel,
  askSaathiLabel,
  onViewDecode,
  onAskSaathi,
  janmaSectorLabel,
  janmaNakshatraName,
  padaLabel,
  moonPada,
  aksharLabel,
  naamAkshar,
  editBirthDetailsLabel,
  onEditBirthDetails,
}: HeroLeftLifeSignalsProps) {
  const [selectedDomain, setSelectedDomain] = useState<LifeSignalDomain | null>(null);
  const [meterFilled, setMeterFilled] = useState<boolean>(false);

  const bundle = getTaraLifeSignals(todayTara.number, lang, liveAstro);
  const selectedSignal = bundle.signals.find((s) => s.domain === selectedDomain) ?? null;

  useEffect(() => {
    setMeterFilled(false);
    let innerRaf = 0;
    const outerRaf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(() => setMeterFilled(true));
    });
    return () => {
      window.cancelAnimationFrame(outerRaf);
      window.cancelAnimationFrame(innerRaf);
    };
  }, [todayTara.number]);

  return (
    <div className="lg:col-span-5 relative lg:min-h-[480px] flex flex-col justify-center">
      {/* Faint Moving Constellations + 60s Orbit Backdrop behind Left Column */}
      <div className="pointer-events-none absolute -inset-4 overflow-hidden select-none" aria-hidden="true">
        {/* Big faint gold orbit circle rotating in 60s loop behind heading */}
        <svg
          viewBox="0 0 280 280"
          className="w-[270px] h-[270px] sm:w-[320px] sm:h-[320px] -top-10 -left-8 absolute opacity-20 animate-hero-orbit-60"
        >
          <circle cx="140" cy="140" r="126" fill="none" stroke="#D4AF37" strokeWidth="1" strokeDasharray="5 7" />
          <circle cx="140" cy="140" r="94" fill="none" stroke="#FFD700" strokeWidth="0.65" strokeOpacity="0.6" />
          <circle cx="140" cy="14" r="3" fill="#FFD700" />
          <circle cx="266" cy="140" r="2.2" fill="#D4AF37" />
          <circle cx="140" cy="266" r="2.5" fill="#00E5FF" />
        </svg>

        {/* Constellation pattern 1 (upper right of left column) */}
        <svg
          viewBox="0 0 180 120"
          className="w-44 h-28 absolute top-2 right-0 opacity-[0.18] animate-hero-constellation"
        >
          <path
            d="M18 82 L54 44 L96 58 L132 22 L164 42 M96 58 L112 96"
            fill="none"
            stroke="#D4AF37"
            strokeWidth="0.9"
          />
          <circle cx="18" cy="82" r="2" fill="#FFD700" />
          <circle cx="54" cy="44" r="2.2" fill="#FFF2B2" />
          <circle cx="96" cy="58" r="2.4" fill="#FFD700" />
          <circle cx="132" cy="22" r="2.2" fill="#00E5FF" />
          <circle cx="164" cy="42" r="1.8" fill="#FFD700" />
          <circle cx="112" cy="96" r="1.8" fill="#D4AF37" />
        </svg>

        {/* Constellation pattern 2 (lower left behind buttons) */}
        <svg
          viewBox="0 0 180 110"
          className="w-44 h-28 absolute bottom-0 left-4 opacity-[0.16] animate-hero-constellation [animation-delay:-7s]"
        >
          <path
            d="M14 26 L48 64 L88 46 L124 84 L162 54"
            fill="none"
            stroke="#00E5FF"
            strokeWidth="0.85"
          />
          <circle cx="14" cy="26" r="1.8" fill="#00E5FF" />
          <circle cx="48" cy="64" r="2.2" fill="#FFD700" />
          <circle cx="88" cy="46" r="2" fill="#FFF2B2" />
          <circle cx="124" cy="84" r="2.2" fill="#FFD700" />
          <circle cx="162" cy="54" r="1.8" fill="#00E5FF" />
        </svg>
      </div>

      {/* Foreground Hero Content */}
      <div className="relative z-10 space-y-4">
        {welcomeBanner && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3.5 py-1.5 text-xs font-semibold text-[#FFD700]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{welcomeBanner}</span>
          </div>
        )}

        {/* 1. LIVE LUNAR TELEMETRY (IST) - pulsing green dot + gold underline */}
        <div className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono-tech text-[#00E5FF] border-b border-[#D4AF37]/50 pb-1.5 w-fit">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse" />
          <span>{liveTelemetryLabel}</span>
          <span aria-hidden="true" className="text-[#F5F2EB]/35">
            ·
          </span>
          <span className="text-[#FFD700] font-semibold">{istDate}</span>
          <span aria-hidden="true" className="text-[#F5F2EB]/35">
            ·
          </span>
          <span className="text-[#F5F2EB]/85 font-semibold">{istTime}</span>
        </div>

        {/* 2. Heading: My Daily Decode */}
        <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-bold leading-[1.06] tracking-tight text-[#F5F2EB]">
          {heroTitlePrefix}{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#D4AF37] via-[#FFD700] to-[#FFF2B2]">
            {heroTitleAccent}
          </span>
        </h1>

        {/* 3. Real Moon + Tara summary sentence */}
        <p className="text-sm sm:text-base text-[#F5F2EB]/80 leading-relaxed max-w-xl">
          {heroLeadStart} <strong className="text-[#00E5FF]">{liveNakshatraName}</strong>{' '}
          {heroLeadMiddle}{' '}
          <strong className={toneTextColor(todayTara.tone)}>{todayTara.name}</strong>
          {heroLeadEnd ? ` ${heroLeadEnd}: ` : ': '}
          <span className="text-[#F5F2EB]">{todayTara.coreMeaningByLang[lang]}</span>.
        </p>

        {/* 4. TODAY'S 6 LIFE SIGNALS - Staggered Floating Gold Cards */}
        <style>{`@keyframes decodeZoom{0%{transform:scale(1)}50%{transform:scale(1.07)}100%{transform:scale(1)}}.decode-zoom{animation:decodeZoom 6s ease-in-out infinite}`}</style>
        <div className="space-y-2.5 pt-0.5">
<div className="grid grid-cols-2 gap-2.5 pb-1.5 pt-1.5 lg:flex lg:items-stretch lg:gap-2">            {bundle.signals.map((sig, idx) => {
              const isSelected = selectedDomain === sig.domain;
              return (
                <button
                  key={sig.domain}
                  type="button"
                  onClick={() => setSelectedDomain(isSelected ? null : sig.domain)}
                  style={{ animationDelay: `${idx * 0.35}s` }}
className={`flex-1 shrink-0 rounded-2xl border px-2 py-2 flex flex-col items-center justify-between gap-1.5 text-center transition-colors cursor-pointer animate-signal-float bg-[#0B1226]/92 backdrop-blur-xl overflow-hidden ${isSelected ? 'border-[#FFD700] shadow-[0_0_22px_rgba(255,215,0,0.42)]'
                      : 'border-[#D4AF37]/45 shadow-[0_0_16px_rgba(212,175,55,0.16)] hover:border-[#FFD700]/80'
                  }`}
                >
                  <img src={SIGNAL_IMAGES[sig.domain]} alt="" loading="lazy" className="w-full h-20 object-cover rounded-xl border border-[#D4AF37]/40 decode-zoom lg:hidden" />
<span className="hidden lg:block"><SignalSvgIcon domain={sig.domain} /></span>

                  <div className="w-full space-y-0.5">
                    <div className="flex items-center justify-center gap-1 leading-none">
                      <span className="text-[10.5px] font-bold text-[#FFD700] truncate">
                        {sig.label}
                      </span>
                      <span className="text-[9.5px] font-mono-tech font-bold text-[#00E5FF] shrink-0">
                        {sig.pct}%
                      </span>
                    </div>
                    <span className="block text-[8.5px] font-medium text-[#F5F2EB]/75 leading-tight line-clamp-2 lg:line-clamp-1">
                      {sig.advice}
                    </span>
                  </div>

                  <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#FFD700]"
                      style={{ width: `${sig.pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {selectedSignal && (
            <div className="rounded-xl border border-[#D4AF37]/50 bg-[#0B1226]/95 backdrop-blur-xl px-3.5 py-2.5 text-xs text-[#F5F2EB]/90 flex items-start justify-between gap-3 shadow-[0_0_24px_rgba(212,175,55,0.2)]">
              <p className="leading-relaxed">
                <strong className="text-[#FFD700]">{selectedSignal.advicePrefix}</strong>{' '}
                <span>{selectedSignal.advice}</span>
              </p>
              <button
                type="button"
                onClick={() => setSelectedDomain(null)}
                aria-label="Close signal advice"
                className="text-[#F5F2EB]/50 hover:text-[#FFD700] p-0.5 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

       {/* 5. SECOND ROW - CHAKRA ENERGY CARD */}
<div className="relative overflow-hidden rounded-2xl border border-yellow-600/50 px-3.5 py-3 w-full max-w-md" style={{ background: 'radial-gradient(circle at 85% 15%, rgba(212,175,55,0.28), transparent 42%), linear-gradient(135deg, #0B1226, #050816 65%)', boxShadow: '0 0 30px rgba(212,175,55,0.25)' }}>
  <div className="flex items-start justify-between gap-2">
    <div className="pt-1">
      <div className="text-lg font-bold text-amber-100">☀ आज की ऊर्जा</div>
      <div className="text-amber-100/60" style={{ fontSize: '10px' }}>— मन • शरीर • आत्मा का संतुलन —</div>
      <div className="mt-2 text-amber-100/70" style={{ fontSize: '10px' }}>{goldEnergyLabel}</div>
    </div>
    <div className="relative text-center pr-1">
      <div className="absolute -inset-2 rounded-full border-t-2 border-r-2 border-yellow-400/70 rotate-45" />
      <div className="relative font-mono-tech text-4xl font-bold text-yellow-400 leading-none">{bundle.goldEnergyPct}%</div>
      <div className="relative mt-1 text-amber-100/80" style={{ fontSize: '10px' }}>— आज की ऊर्जा —</div>
    </div>
  </div>
  <div className="relative mt-4">
    <div className="absolute top-4 h-px bg-gradient-to-r from-yellow-500/20 via-yellow-400 to-yellow-500/20" style={{ left: '7%', right: '7%' }} />
    <div className="relative flex items-start justify-between">
      {[['मूलाधार','❀'],['स्वाधिष्ठान','☾'],['मणिपुर','△'],['अनाहत','♡'],['विशुद्ध','✿'],['आज्ञा','👁'],['सहस्रार','❀']].map(([name, icon], i) => {
        const active = i < Math.round(bundle.goldEnergyPct / 100 * 7);
        return (
          <div key={name} className="flex flex-col items-center gap-1" style={{ width: '13%' }}>
<div className={active ? 'w-8 h-8 rounded-full border border-yellow-300 bg-yellow-500/25 text-yellow-300 flex animate-pulse items-center justify-center text-sm' : 'w-8 h-8 rounded-full border border-dashed border-white/20 bg-white/5 text-white/30 flex items-center justify-center text-sm'} style={{ transition: 'all .6s ease', transitionDelay: `${i * 350}ms`, animationDelay: `${i * 300}ms`, animationDuration: '2.1s', opacity: meterFilled ? 1 : 0.15, transform: meterFilled ? 'scale(1)' : 'scale(0.6)', boxShadow: active ? '0 0 18px rgba(255,200,0,0.85), inset 0 0 12px rgba(255,200,0,0.45)' : 'none' }}>{icon}</div>            <span className={active ? 'leading-tight text-center text-amber-100' : 'leading-tight text-center text-amber-100/35'} style={{ fontSize: '8px' }}>{name}</span>
            <span className={active ? 'leading-none text-yellow-400' : 'leading-none text-amber-100/30'} style={{ fontSize: '7px' }}>{active ? 'सक्रिय' : 'संतुलन बाकी'}</span>
          </div>
        );
      })}
    </div>
  </div>
  <div className="mt-3 grid grid-cols-3 divide-x divide-yellow-600/25 border-t border-yellow-600/25 pt-2 text-center">
    <div>
      <div className="text-amber-100/60" style={{ fontSize: '9px' }}>↗ 7 चक्रों में से</div>
      <div className="text-xs font-bold text-yellow-400">{Math.round(bundle.goldEnergyPct / 100 * 7)} सक्रिय</div>
    </div>
    <div>
      <div className="text-amber-100/60" style={{ fontSize: '9px' }}>🧘 ऊर्जा स्तर</div>
      <div className="text-xs font-bold text-yellow-400">{bundle.goldEnergyPct >= 75 ? '★★★★★' : bundle.goldEnergyPct >= 50 ? '★★★★☆' : '★★★☆☆'}</div>
    </div>
    <div>
      <div className="text-amber-100/60" style={{ fontSize: '9px' }}>❀ आज का सुझाव</div>
      <div className="font-semibold text-amber-100/90" style={{ fontSize: '11px' }}>{bundle.goldEnergyPct >= 75 ? 'आगे बढ़ें' : bundle.goldEnergyPct >= 50 ? 'संतुलन रखें' : 'आराम करें'}</div>
    </div>
  </div>
</div>
       {/* 6. Vaani + Saathi Premium Cards */}
<style>{`
@keyframes vsPulse{0%{transform:scale(.85);opacity:.7}100%{transform:scale(1.25);opacity:0}}
@keyframes vsWave{0%,100%{transform:scaleY(.4)}50%{transform:scaleY(1)}}
@keyframes vsDot{0%,60%,100%{transform:translateY(0);opacity:.4}30%{transform:translateY(-4px);opacity:1}}
@keyframes vsShine{0%{transform:translateX(-150%) skewX(-20deg)}100%{transform:translateX(250%) skewX(-20deg)}}
`}</style>
<div className="grid grid-cols-2 gap-3 sm:gap-4">
  {[
    {
      onClick: onViewDecode,
      icon: '📖',
      title: 'नक्षत्र सिद्धांत वाणी',
      sub: 'Nakshatra Siddhant Vaani',
      text: 'जाने आपका नक्षत्र क्या है',
      img: '/vaani-mic.png',
      btn: 'सुनिए',
      foot: '🎧 रिकॉर्डेड ऑडियो • विचार • सिद्धांत',
      vaani: true,
    },
    {
      onClick: onAskSaathi,
      icon: '💬',
      title: 'नक्षत्र साथी',
      sub: 'Nakshatra Saathi',
      text: 'गुरु से अपनी समस्या का हल पूछें',
      img: '/saathi-guru.png',
      btn: 'गुरु से चैट करें',
      foot: '💬 प्राइवेट चैट सिर्फ आपके लिए 🔒',
      vaani: false,
    },
  ].map((c) => (
    <button
      key={c.title}
      onClick={c.onClick}
      className="relative overflow-hidden rounded-3xl border-4 border-[#D4AF37] bg-gradient-to-b from-[#141B3A] to-[#070B1E] p-3 text-left shadow-[0_0_0_2px_#7A5C00,0_0_28px_rgba(212,175,55,.35)] transition active:scale-[.98] cursor-pointer"
    >
      <div className="pointer-events-none absolute inset-1 rounded-2xl border border-[#FFD700]/50" />
      <div className="relative flex items-center gap-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D4AF37] bg-[#D4AF37]/15 text-sm">{c.icon}</span>
        <span>
          <span className="block font-bold leading-tight text-[#FFD700] sm:text-base" style={{ fontSize: '13px' }}>{c.title}</span>
          <span className="block text-[#F5F2EB]/60" style={{ fontSize: '9px' }}>{c.sub}</span>
        </span>
      </div>

      <div className="relative mt-3 flex items-center gap-2">
        <p className="w-[46%] font-semibold leading-snug text-[#F5F2EB] sm:text-sm" style={{ fontSize: '12px' }}>{c.text}</p>
        <div className="relative w-[54%]">
          {c.vaani && <span className="absolute inset-0 rounded-full border-2 border-[#FFD700]/60" style={{ animation: 'vsPulse 1.8s ease-out infinite' }} />}
          <img src={c.img} alt="" className={c.vaani ? 'relative aspect-square w-full rounded-full border-2 border-[#D4AF37] object-cover' : 'relative aspect-[4/5] w-full rounded-t-full rounded-b-xl border-2 border-[#D4AF37] object-cover'} />
        </div>
      </div>

      {c.vaani ? (
        <div className="relative mt-2 flex h-5 items-center justify-center gap-1">
          {[0,1,2,3,4,5,6,7,8].map((i) => (
            <span key={i} className="w-1 rounded bg-[#FFD700]" style={{ height: '100%', transformOrigin: 'center', animation: `vsWave 1s ease-in-out ${i * 0.12}s infinite` }} />
          ))}
        </div>
      ) : (
        <div className="relative mx-auto mt-2 flex w-fit items-center gap-1 rounded-full border border-[#D4AF37]/60 bg-black/40 px-3 py-1.5">
          {[0,1,2].map((i) => (
            <span key={i} className="h-1.5 w-1.5 rounded-full bg-[#FFD700]" style={{ animation: `vsDot 1.2s ease-in-out ${i * 0.2}s infinite` }} />
          ))}
        </div>
      )}

      <div className="relative mt-3 overflow-hidden rounded-full bg-gradient-to-r from-[#B8860B] via-[#FFD700] to-[#B8860B] py-2 text-center font-bold text-[#1A1200] sm:text-sm" style={{ fontSize: '13px' }}>
        <span className="pointer-events-none absolute inset-y-0 w-1/3 bg-white/40" style={{ animation: 'vsShine 2.4s ease-in-out infinite' }} />
        {c.btn} <span className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black text-[#FFD700]" style={{ fontSize: '11px' }}>›</span>
      </div>
      <p className="relative mt-2 text-center text-[#F5F2EB]/60" style={{ fontSize: '9px' }}>{c.foot}</p>
    </button>
  ))}
</div>

        {/* 7. Bottom Real Birth Calibration Line */}
        <div className="pt-2 border-t border-[#D4AF37]/15 flex items-center justify-between gap-4 text-xs sm:text-sm">
          <div>
            <span className="text-[#F5F2EB]/55">{janmaSectorLabel}: </span>
            <strong className="text-[#FFD700]">
              {janmaNakshatraName} ({padaLabel} {moonPada})
            </strong>
            <span className="text-[#F5F2EB]/55">
              {' '}
              · {aksharLabel}: {naamAkshar}
            </span>
          </div>
          <button
            onClick={onEditBirthDetails}
            className="text-[#00E5FF] font-semibold hover:underline cursor-pointer shrink-0"
          >
            {editBirthDetailsLabel}
          </button>
        </div>
      </div>
    </div>        </div>
  );
}
