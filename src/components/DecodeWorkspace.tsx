import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Briefcase,
  Check,
  Compass,
  Copy,
  FileDown,
  Heart,
  Home,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Trash2,
  Users,
} from 'lucide-react';
import {
  DEFAULT_PARTNER,
  NAKSHATRAS,
  TARA_COMPAT_SCORES,
  TARA_TABLE,
  calculateTaraBala,
  computeRelationshipDecode,
  formatCityFullLabel,
  getPartnerValidationIssue,
  type DecodeSubView,
  type MatchContextType,
  type NakshatraInfo,
  type PartnerProfile,
  type SavedMatchProfile,
  type TaraInfo,
  type UserProfile,
} from '../nakshatraData';
import { TRANSLATIONS } from '../i18n';
import { CitySearchPicker } from './CitySearchPicker';
import { SynastryWheel, VedicKundliSvg } from './CelestialVisuals';

interface DecodeWorkspaceProps {
  subView: DecodeSubView;
  setSubView: (v: DecodeSubView) => void;
  profile: UserProfile;
  janmaNakshatra: NakshatraInfo;
  janmaRashi: { id: number; name: string; english: string; lord: string };
  naamAkshar: string;
  lagnaNakshatra: NakshatraInfo;
  lagnaRashi: { id: number; name: string; english: string; lord: string };
  sunNakshatra: NakshatraInfo;
  sunRashi: { id: number; name: string; english: string; lord: string };
  liveNakshatra: NakshatraInfo;
  liveRashi: { id: number; name: string; english: string; lord: string };
  natalAstro: {
    ayanamsa: number;
    moonPada: number;
    lagnaPada: number;
    sunPada: number;
    siderealMoon: number;
    siderealLagna: number;
    siderealSun: number;
    lagnaRashiNum: number;
    moonRashiNum: number;
    sunRashiNum: number;
    siderealVenus: number;
    venusNakshatraNum: number;
    venusRashiNum: number;
    mercuryNakshatraNum: number;
    mercuryRashiNum: number;
    seventhHouseNakshatraNum: number;
    seventhHouseRashiNum: number;
  };
  liveAstro: {
    moonPada: number;
    siderealMoon: number;
    moonRashiNum: number;
    venusNakshatraNum: number;
    venusRashiNum: number;
    mercuryNakshatraNum: number;
    mercuryRashiNum: number;
    sunriseLocal: string;
    sunsetLocal: string;
  };
  todayTara: TaraInfo;
  selectedSectorId: number;
  setSelectedSectorId: (id: number) => void;
  inspectedNakshatra: NakshatraInfo;
  // Share
  whatsappShareUrl: string;
  emailShareUrl: string;
  onEmailShare?: (e?: React.MouseEvent) => void;
  copiedToast: boolean;
  onCopyLink: () => void;
  onOpenOnboarding: () => void;
  // Compatibility Match
  partner: PartnerProfile;
  setPartner: (p: PartnerProfile) => void;
  partnerReady: boolean;
  matchContext: MatchContextType;
  setMatchContext: (c: MatchContextType) => void;
  partnerAstro: {
    moonPada: number;
    siderealMoon: number;
  };
  partnerJanmaNak: NakshatraInfo;
  partnerJanmaRashi: { id: number; name: string };
  partnerNaamAkshar: string;
  partnerLagnaNak: NakshatraInfo;
  partnerTodayTaraNum: number;
  partnerTodayTara: TaraInfo;
  taraNumber: number;
  compatibility: {
    taraUserToPartner: number;
    taraPartnerToUser: number;
    stepsUserToPartner: number;
    stepsPartnerToUser: number;
    taraScoreA: number;
    taraScoreB: number;
    lagnaTara: number;
    sunTara: number;
    relationshipHarmony: number;
    communicationFlow: number;
    firmwareAlignment: number;
    overallScore: number;
    tierLabel: string;
    tierColor: 'gold' | 'cyan' | 'amber' | 'rose';
    elementSynergy: { score: number; label: string };
    planetHarmony: { score: number; label: string };
    rashiAxis: { score: number; axisLabel: string };
    summary: string;
    mutualProtocol: string[];
  };
  savedMatches: SavedMatchProfile[];
  onSaveCurrentMatch: () => void;
  onLoadSavedMatch: (item: SavedMatchProfile) => void;
  onDeleteSavedMatch: (id: string) => void;
  toneTextColor: (tone: TaraInfo['tone']) => string;
  onDownloadKundliPdf: () => void;
  downloadingPdf: boolean;
  canUnlockKundliPdf: boolean;
}

function RelationshipDigitalMeter({
  score,
  title,
  contextKey,
}: {
  score: number;
  title: string;
  contextKey: string;
}) {
  const [displayPct, setDisplayPct] = useState<number>(score);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setDisplayPct(score);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();
    const durationMs = 460;
    setDisplayPct(0);

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayPct(Math.round(score * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setDisplayPct(score);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [score, contextKey]);

  const size = 128;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = 54;
  const gaugeR = 46;
  const circumference = 2 * Math.PI * gaugeR;
  const clamped = Math.max(0, Math.min(100, displayPct));
  const strokeOffset = circumference * (1 - clamped / 100);
  const gradId = `relMeterGrad-${contextKey}`;

  return (
    <div className="flex flex-col items-center justify-center shrink-0">
      <div className="relative w-[128px] h-[128px] flex items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="w-full h-full"
          role="img"
          aria-label={`${title}: ${score}%`}
        >
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFF0A8" />
              <stop offset="52%" stopColor="#FFD700" />
              <stop offset="100%" stopColor="#D4AF37" />
            </linearGradient>
          </defs>

          {/* Outer precision digital dial ticks */}
          <circle
            cx={cx}
            cy={cy}
            r={outerR}
            fill="none"
            stroke="rgba(212, 175, 55, 0.28)"
            strokeWidth="2.5"
            strokeDasharray="1.5 7.92"
          />

          {/* Track ring */}
          <circle
            cx={cx}
            cy={cy}
            r={gaugeR}
            fill="rgba(5, 10, 31, 0.9)"
            stroke="rgba(212, 175, 55, 0.16)"
            strokeWidth="6"
          />

          {/* Animated gold digital progress arc */}
          <circle
            cx={cx}
            cy={cy}
            r={gaugeR}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeOffset}
            transform={`rotate(-90 ${cx} ${cy})`}
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2 pointer-events-none">
          <span className="font-mono-tech tabular-nums text-[26px] font-bold leading-none text-[#FFD700]">
            {clamped}%
          </span>
          <span className="text-[10px] font-medium text-[#F5F2EB]/65 mt-1 leading-tight max-w-[78px] truncate">
            {title}
          </span>
        </div>
      </div>
    </div>
  );
}

export function DecodeWorkspace(props: DecodeWorkspaceProps) {
  const {
    subView,
    setSubView,
    profile,
    janmaNakshatra,
    janmaRashi,
    naamAkshar,
    lagnaNakshatra,
    lagnaRashi,
    sunNakshatra,
    sunRashi,
    liveNakshatra,
    liveRashi,
    natalAstro,
    liveAstro,
    todayTara,
    selectedSectorId,
    setSelectedSectorId,
    inspectedNakshatra,
    whatsappShareUrl,
    emailShareUrl,
    onEmailShare,
    copiedToast,
    onCopyLink,
    onOpenOnboarding,
    partner,
    setPartner,
    partnerReady,
    matchContext,
    setMatchContext,
    partnerAstro,
    partnerJanmaNak,
    partnerJanmaRashi,
    partnerNaamAkshar,
    partnerLagnaNak,
    partnerTodayTaraNum,
    partnerTodayTara,
    taraNumber,
    compatibility,
    savedMatches,
    onSaveCurrentMatch,
    onLoadSavedMatch,
    onDeleteSavedMatch,
    toneTextColor,
    onDownloadKundliPdf,
    downloadingPdf,
    canUnlockKundliPdf,
  } = props;

  const [matchSectorId, setMatchSectorId] = useState<number>(liveNakshatra.id);
  const [matchSavedFlash, setMatchSavedFlash] = useState<boolean>(false);
  const [matchCopiedFlash, setMatchCopiedFlash] = useState<boolean>(false);
  const [barsRevealed, setBarsRevealed] = useState<boolean>(false);

  const matchRevealSig = partnerReady
    ? `${partner.dobYear}-${partner.dobMonth}-${partner.dobDay}-${partner.birthHour}-${partner.birthMinute}-${partner.birthAmPm}-${partner.city?.name ?? ''}-${matchContext}-${compatibility.overallScore}`
    : 'idle';

  useEffect(() => {
    if (!partnerReady) {
      setBarsRevealed(false);
      return;
    }
    setBarsRevealed(false);
    let innerRaf = 0;
    const outerRaf = window.requestAnimationFrame(() => {
      innerRaf = window.requestAnimationFrame(() => setBarsRevealed(true));
    });
    return () => {
      window.cancelAnimationFrame(outerRaf);
      window.cancelAnimationFrame(innerRaf);
    };
  }, [partnerReady, matchRevealSig]);

  const lang = profile.language;
  const t = TRANSLATIONS[lang];
  const d = t.decode;

  const relationshipDecode = useMemo(
    () =>
      computeRelationshipDecode({
        context: matchContext,
        lang,
        janmaNak: janmaNakshatra,
        natalAstro,
        liveNak: liveNakshatra,
        liveAstro,
        todayTaraNum: taraNumber,
        partnerReady,
        partnerName: partner.name,
        partnerJanmaNak,
        partnerCompatibility: partnerReady ? compatibility : undefined,
      }),
    [
      matchContext,
      lang,
      janmaNakshatra,
      natalAstro,
      liveNakshatra,
      liveAstro,
      taraNumber,
      partnerReady,
      partner.name,
      partnerJanmaNak,
      compatibility,
    ]
  );

  const partnerIssue = getPartnerValidationIssue(partner, lang);
  const partnerFieldCount = [
    partner.name.trim().length > 0,
    partner.dobDay.trim().length >= 1 && partner.dobMonth.trim().length >= 1 && partner.dobYear.trim().length === 4,
    partner.birthHour.trim().length >= 1 && partner.birthMinute.trim().length >= 1,
    partner.city !== null,
  ].filter(Boolean).length;

  const inspectedMatchSector = NAKSHATRAS[matchSectorId - 1] || liveNakshatra;
  const inspectedUserTaraNum = calculateTaraBala(inspectedMatchSector.id, janmaNakshatra.id);
  const inspectedPartnerTaraNum = calculateTaraBala(inspectedMatchSector.id, partnerJanmaNak.id);

  const matchShareText = partnerReady
    ? `${profile.name} (${janmaNakshatra.name}) ↔ ${partner.name} (${partnerJanmaNak.name}) [${matchContext}] — ${compatibility.overallScore}% ${compatibility.tierLabel}. ${TARA_TABLE[compatibility.taraUserToPartner].name} / ${TARA_TABLE[compatibility.taraPartnerToUser].name}. https://nakshatralive.com`
    : '';
  const matchWhatsappUrl = `https://wa.me/?text=${encodeURIComponent(matchShareText)}`;

  const handleSaveMatchClick = () => {
    onSaveCurrentMatch();
    setMatchSavedFlash(true);
    window.setTimeout(() => setMatchSavedFlash(false), 1800);
  };

  const handleCopyMatchClick = async () => {
    if (!matchShareText) return;
    try {
      await navigator.clipboard.writeText(matchShareText);
    } catch {
      // ignore clipboard restrictions
    }
    setMatchCopiedFlash(true);
    window.setTimeout(() => setMatchCopiedFlash(false), 1800);
  };

  return (
    <section className="space-y-7">
      {/* Header + Primary Decode Audio */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-medium text-[#D4AF37]">{d.eyebrow}</span>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F2EB] mt-1">
            {profile.name}
            {d.titleSuffix}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={onDownloadKundliPdf}
            className="min-h-[46px] px-4 py-2.5 rounded-xl border border-[#FFD700]/45 bg-[#080E21]/90 text-[#FFD700] text-sm font-semibold flex items-center gap-2 hover:bg-[#D4AF37]/15 transition-colors cursor-pointer disabled:opacity-60"
          >
            {downloadingPdf ? (
              <span className="w-4 h-4 border-2 border-[#FFD700] border-t-transparent rounded-full animate-spin" />
            ) : canUnlockKundliPdf ? (
              <FileDown className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
            <span>{downloadingPdf ? t.billing.downloadingPdfBtn : t.home.downloadKundliPdfBtn}</span>
          </button>
        </div>
      </div>

      {/* Sub-navigation Switcher inside Decode */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-[#0B1226]/85 backdrop-blur-xl border border-[#D4AF37]/25 w-fit">
        {(
          [
            ['personal', d.subPersonal, Layers],
            ['chart', d.subChart, Compass],
            ['match', d.subMatch, Users],
            ['directory', d.subDirectory, Moon],
          ] as [DecodeSubView, string, React.ComponentType<{ className?: string }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setSubView(id)}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
              subView === id
                ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505]'
                : 'text-[#F5F2EB]/70 hover:text-[#F5F2EB]'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* SUBVIEW 1: PERSONAL DECODE + 3 LAYERS + SHARE */}
      {subView === 'personal' && (
        <div className="space-y-6">
          <div className="rounded-[20px] border border-[#D4AF37]/35 bg-[#0B1226]/85 backdrop-blur-xl p-6 sm:p-8 space-y-6 shadow-[0_0_40px_rgba(212,175,55,0.08)]">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
              <div className="space-y-1.5">
                <span className="font-mono-tech text-xs text-[#00E5FF]">
                  {d.janmaLabel} #{janmaNakshatra.id} · {t.home.padaLabel} {natalAstro.moonPada}
                </span>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#FFD700]">
                  {janmaNakshatra.name}
                </h2>
                <div className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border border-[#FFD700]/35 bg-[#FFD700]/[0.07] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#F5F2EB]">
                  <span>
                    <span className="text-[#FFD700]">{d.moonRashiLabel}:</span> {janmaRashi.name}
                  </span>
                  <span className="text-[#FFD700]/50" aria-hidden="true">|</span>
                  <span>
                    <span className="text-[#00E5FF]">{d.lagnaRashiLabel}:</span> {lagnaRashi.name}
                  </span>
                  <span className="text-[#FFD700]/50" aria-hidden="true">|</span>
                  <span>
                    <span className="text-amber-300">{d.suryaRashiLabel}:</span> {sunRashi.name}
                  </span>
                </div>
                <p className="text-sm text-[#F5F2EB]/75 pt-0.5">{janmaNakshatra.archetype}</p>
              </div>

              <div className="rounded-2xl border border-[#FFD700]/40 bg-[#FFD700]/[0.08] px-6 py-3.5 text-center shrink-0">
                <span className="text-xs text-[#F5F2EB]/65 block">{d.naamAksharTitle}</span>
                <span className="font-display text-3xl font-bold text-[#FFD700]">{naamAkshar}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4 text-xs">
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.degreeSpan}</span>
                <span className="font-mono-tech text-sm font-semibold text-[#00E5FF] mt-1 block">
                  {janmaNakshatra.startDeg.toFixed(2)}°–{janmaNakshatra.endDeg.toFixed(2)}°
                </span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.rulingPlanet}</span>
                <span className="text-sm font-semibold text-[#F5F2EB] mt-1 block">{janmaNakshatra.planet}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.element}</span>
                <span className="text-sm font-semibold text-[#F5F2EB] mt-1 block">{janmaNakshatra.element}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.quality}</span>
                <span className="text-sm font-semibold text-[#F5F2EB] mt-1 block">{janmaNakshatra.quality}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.gana}</span>
                <span className="text-sm font-semibold text-[#FFD700] mt-1 block">{janmaNakshatra.gana}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.symbol}</span>
                <span className="text-sm font-semibold text-[#F5F2EB] mt-1 block">{janmaNakshatra.symbol}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.deity}</span>
                <span className="text-sm font-semibold text-[#F5F2EB] mt-1 block">{janmaNakshatra.deity}</span>
              </div>
            </div>

            {/* 3 Layers: Moon, Lagna, Sun */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="rounded-2xl border border-[#FFD700]/25 bg-white/[0.02] p-4">
                <div className="flex items-center justify-between text-xs text-[#FFD700]">
                  <span className="font-semibold">{d.layer1Title}</span>
                  <Moon className="w-4 h-4" />
                </div>
                <div className="text-lg font-bold text-[#F5F2EB] mt-2">
                  {janmaNakshatra.name} · {t.home.padaLabel} {natalAstro.moonPada}
                </div>
                <p className="text-xs text-[#F5F2EB]/65 mt-1 leading-relaxed">
                  {janmaRashi.name} — {d.layer1Desc}
                </p>
              </div>

              <div className="rounded-2xl border border-[#00E5FF]/25 bg-white/[0.02] p-4">
                <div className="flex items-center justify-between text-xs text-[#00E5FF]">
                  <span className="font-semibold">{d.layer2Title}</span>
                  <Compass className="w-4 h-4" />
                </div>
                <div className="text-lg font-bold text-[#F5F2EB] mt-2">
                  {lagnaNakshatra.name} · {t.home.padaLabel} {natalAstro.lagnaPada}
                </div>
                <p className="text-xs text-[#F5F2EB]/65 mt-1 leading-relaxed">
                  {lagnaRashi.name} — {d.layer2Desc}
                </p>
              </div>

              <div className="rounded-2xl border border-amber-400/25 bg-white/[0.02] p-4">
                <div className="flex items-center justify-between text-xs text-amber-400">
                  <span className="font-semibold">{d.layer3Title}</span>
                  <Sun className="w-4 h-4" />
                </div>
                <div className="text-lg font-bold text-[#F5F2EB] mt-2">
                  {sunNakshatra.name} · {t.home.padaLabel} {natalAstro.sunPada}
                </div>
                <p className="text-xs text-[#F5F2EB]/65 mt-1 leading-relaxed">
                  {sunRashi.name} — {d.layer3Desc}
                </p>
              </div>
            </div>

            {/* Birth Details Used for Lahiri Calculation + Edit Button */}
            <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#080E21]/85 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="text-xs font-semibold text-[#FFD700] block">
                    {d.birthDetailsUsedTitle}
                  </span>
                  <span className="text-[11px] font-mono-tech text-[#00E5FF]">
                    {t.home.calculatedByLahiri} ({natalAstro.ayanamsa.toFixed(4)}°)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenOnboarding}
                  className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 text-xs font-semibold text-[#FFD700] hover:bg-[#D4AF37]/20 transition-colors cursor-pointer"
                >
                  {d.editBirthBtn}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs">
                <div>
                  <span className="text-[#F5F2EB]/50 block">{d.birthDateLabel}</span>
                  <span className="font-mono-tech text-sm text-[#F5F2EB] mt-0.5 block">
                    {profile.dobDay.padStart(2, '0')}/{profile.dobMonth.padStart(2, '0')}/{profile.dobYear}
                  </span>
                </div>
                <div>
                  <span className="text-[#F5F2EB]/50 block">{d.exactTimeLabel}</span>
                  <span className="font-mono-tech text-sm text-[#F5F2EB] mt-0.5 block">
                    {profile.birthHour.padStart(2, '0')}:{profile.birthMinute.padStart(2, '0')} {profile.birthAmPm}
                  </span>
                </div>
                <div>
                  <span className="text-[#F5F2EB]/50 block">{d.birthCityLabel}</span>
                  <span className="text-sm font-medium text-[#F5F2EB] mt-0.5 block">
                    {profile.city ? formatCityFullLabel(profile.city) : '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Today's Tara Summary + Viral Share Strip */}
            <div className="pt-4 border-t border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <span className="text-xs text-[#F5F2EB]/55 block">{d.todaysLiveTara}</span>
                <div className={`text-lg font-bold ${toneTextColor(todayTara.tone)}`}>
                  {todayTara.name} — {todayTara.coreMeaningByLang[lang]}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#25D366] text-[#050505] text-xs sm:text-sm font-bold flex items-center gap-2 hover:brightness-110 transition-all"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{t.home.whatsappShare}</span>
                </a>
                <a
                  href={emailShareUrl}
                  onClick={onEmailShare}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#D4AF37]/40 bg-[#080E21]/90 text-[#FFD700] text-xs sm:text-sm font-semibold flex items-center gap-2 hover:bg-[#D4AF37]/10 transition-colors cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  <span>{t.home.emailShare}</span>
                </a>
                <button
                  onClick={onCopyLink}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 text-[#00E5FF] text-xs sm:text-sm font-semibold flex items-center gap-2 hover:bg-[#00E5FF]/20 transition-colors cursor-pointer"
                >
                  {copiedToast ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedToast ? t.home.copied : t.home.copyLink}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW 2: KUNDLI CHART */}
      {subView === 'chart' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-[20px] border border-[#D4AF37]/30 bg-[#0B1226]/85 backdrop-blur-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 text-xs text-[#F5F2EB]/65 flex-wrap">
              <span>{d.lagnaKundliTitle}</span>
              <span className="font-mono-tech text-[#00E5FF]">
                {t.home.calculatedByLahiri} · {natalAstro.ayanamsa.toFixed(2)}°
              </span>
            </div>
            <VedicKundliSvg
              lagnaRashiNum={natalAstro.lagnaRashiNum}
              moonRashiNum={natalAstro.moonRashiNum}
              sunRashiNum={natalAstro.sunRashiNum}
              transitMoonRashiNum={liveAstro.moonRashiNum}
            />
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#F5F2EB]/70 pt-2">
              <span>
                <strong className="text-[#D4AF37]">Asc</strong> {d.legendLagna}
              </span>
              <span>
                <strong className="text-[#FFD700]">Mo</strong> {d.legendJanmaMoon}
              </span>
              <span>
                <strong className="text-amber-400">Su</strong> {d.legendNatalSun}
              </span>
              <span>
                <strong className="text-[#00E5FF]">Tr-Mo</strong> {d.legendLiveMoon}
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-5">
            <div className="rounded-[20px] border border-[#D4AF37]/25 bg-[#0B1226]/85 backdrop-blur-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{d.coordsTitle}</h2>
                <button
                  onClick={onOpenOnboarding}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#D4AF37]/40 text-xs font-semibold text-[#FFD700] hover:bg-[#D4AF37]/10 cursor-pointer"
                >
                  {d.editBirthBtn}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-[#F5F2EB]/55">
                      <th className="py-2.5 pr-4 font-medium">{d.colLayer}</th>
                      <th className="py-2.5 pr-4 font-medium">{d.colNakshatra}</th>
                      <th className="py-2.5 pr-4 font-medium">{d.colPada}</th>
                      <th className="py-2.5 pr-4 font-medium">{d.colRashi}</th>
                      <th className="py-2.5 font-medium text-right">{d.colDeg}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    <tr>
                      <td className="py-3.5 pr-4 font-semibold text-[#FFD700]">{d.layerMoonRow}</td>
                      <td className="py-3.5 pr-4 text-[#F5F2EB]">
                        {janmaNakshatra.name} (#{janmaNakshatra.id})
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tech">{natalAstro.moonPada}</td>
                      <td className="py-3.5 pr-4">{janmaRashi.name}</td>
                      <td className="py-3.5 font-mono-tech text-right text-[#FFD700]">
                        {natalAstro.siderealMoon.toFixed(2)}°
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3.5 pr-4 font-semibold text-[#D4AF37]">{d.layerLagnaRow}</td>
                      <td className="py-3.5 pr-4 text-[#F5F2EB]">
                        {lagnaNakshatra.name} (#{lagnaNakshatra.id})
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tech">{natalAstro.lagnaPada}</td>
                      <td className="py-3.5 pr-4">{lagnaRashi.name}</td>
                      <td className="py-3.5 font-mono-tech text-right text-[#D4AF37]">
                        {natalAstro.siderealLagna.toFixed(2)}°
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3.5 pr-4 font-semibold text-amber-400">{d.layerSunRow}</td>
                      <td className="py-3.5 pr-4 text-[#F5F2EB]">
                        {sunNakshatra.name} (#{sunNakshatra.id})
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tech">{natalAstro.sunPada}</td>
                      <td className="py-3.5 pr-4">{sunRashi.name}</td>
                      <td className="py-3.5 font-mono-tech text-right text-amber-400">
                        {natalAstro.siderealSun.toFixed(2)}°
                      </td>
                    </tr>
                    <tr className="bg-[#00E5FF]/[0.05]">
                      <td className="py-3.5 pr-4 font-semibold text-[#00E5FF]">{d.layerLiveRow}</td>
                      <td className="py-3.5 pr-4 text-[#00E5FF]">
                        {liveNakshatra.name} (#{liveNakshatra.id})
                      </td>
                      <td className="py-3.5 pr-4 font-mono-tech text-[#00E5FF]">{liveAstro.moonPada}</td>
                      <td className="py-3.5 pr-4 text-[#00E5FF]">{liveRashi.name}</td>
                      <td className="py-3.5 font-mono-tech text-right text-[#00E5FF]">
                        {liveAstro.siderealMoon.toFixed(2)}°
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-[20px] border border-white/10 bg-[#0B1226]/85 backdrop-blur-xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.birthDateLabel}</span>
                <span className="font-mono-tech text-sm text-[#F5F2EB] mt-1 block">
                  {profile.dobDay}/{profile.dobMonth}/{profile.dobYear}
                </span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.exactTimeLabel}</span>
                <span className="font-mono-tech text-sm text-[#F5F2EB] mt-1 block">
                  {profile.birthHour}:{profile.birthMinute} {profile.birthAmPm}
                </span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.birthCityLabel}</span>
                <span className="text-sm font-medium text-[#F5F2EB] mt-1 block">
                  {profile.city ? formatCityFullLabel(profile.city) : '—'}
                </span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.coordinatesLabel}</span>
                <span className="font-mono-tech text-xs text-[#00E5FF] mt-1 block">
                  {profile.city
                    ? `${profile.city.lat.toFixed(2)}°N, ${profile.city.lon.toFixed(2)}°E`
                    : '—'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUBVIEW 3: COMPATIBILITY MATCH */}
      {subView === 'match' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-xs font-medium text-[#00E5FF]">{d.compatEyebrow}</span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F2EB] mt-0.5">
                {d.compatTitle}
              </h2>
            </div>

            {partnerReady && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={handleSaveMatchClick}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF] text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:bg-[#00E5FF]/20 transition-colors"
                >
                  {matchSavedFlash ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                  <span>{matchSavedFlash ? d.matchSavedBtn : d.saveMatchBtn}</span>
                </button>

                <a
                  href={matchWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#25D366] text-[#050505] text-xs font-bold flex items-center gap-1.5 hover:brightness-110 transition-all"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{d.shareMatchBtn}</span>
                </a>

                <button
                  onClick={handleCopyMatchClick}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-white/15 bg-[#080E21]/85 text-[#F5F2EB]/85 text-xs font-semibold flex items-center gap-1.5 hover:border-[#D4AF37]/40 cursor-pointer"
                >
                  {matchCopiedFlash ? <Check className="w-3.5 h-3.5 text-[#FFD700]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{matchCopiedFlash ? d.copiedMatchBtn : d.copyMatchBtn}</span>
                </button>
              </div>
            )}
          </div>

          {savedMatches.length > 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#0B1226]/75 backdrop-blur-xl px-4 py-3 flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-[#F5F2EB]/60">{d.savedProfilesTitle}:</span>
              {savedMatches.map((item) => {
                const isActiveMatch =
                  partner.name.trim().toLowerCase() === item.partner.name.trim().toLowerCase() &&
                  partner.dobDay === item.partner.dobDay &&
                  partner.dobMonth === item.partner.dobMonth &&
                  partner.dobYear === item.partner.dobYear;
                return (
                  <div
                    key={item.id}
                    className={`inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-xl border text-xs transition-colors ${
                      isActiveMatch
                        ? 'border-[#FFD700] bg-[#D4AF37]/15 text-[#FFD700]'
                        : 'border-white/15 bg-[#080E21]/90 text-[#F5F2EB]/80 hover:border-[#00E5FF]/45'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onLoadSavedMatch(item)}
                      className="font-semibold cursor-pointer py-0.5"
                    >
                      {item.partner.name} · {item.context}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteSavedMatch(item.id)}
                      aria-label={`Remove ${item.partner.name}`}
                      className="p-1 rounded-lg text-[#F5F2EB]/45 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 rounded-[20px] border border-[#D4AF37]/30 bg-[#0B1226]/85 backdrop-blur-xl p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/10">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-2xl font-bold text-[#FFD700]">{d.secondProfileTitle}</h3>
                    <span
                      className={`font-mono-tech text-[11px] px-2 py-0.5 rounded-md border ${
                        partnerReady
                          ? 'border-[#00E5FF]/40 bg-[#00E5FF]/10 text-[#00E5FF]'
                          : 'border-white/15 bg-[#080E21] text-[#F5F2EB]/60'
                      }`}
                    >
                      {partnerReady ? d.formCompleteBadge : `${partnerFieldCount}/4 ${d.formProgressLabel}`}
                    </span>
                  </div>
                  <p className="text-xs text-[#F5F2EB]/60 mt-0.5">{d.secondProfileSub}</p>
                </div>
                <button
                  onClick={() => setPartner(DEFAULT_PARTNER)}
                  className="text-xs text-[#F5F2EB]/60 hover:text-[#FFD700] flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{d.resetBtn}</span>
                </button>
              </div>

              <div>
                <span className="text-xs font-medium text-[#F5F2EB]/70 block mb-2">{d.alignContext}</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['Romantic', d.ctxRomantic, Heart],
                      ['Co-Founder', d.ctxCofounder, Briefcase],
                      ['Friendship', d.ctxFriendship, Users],
                      ['Property', d.ctxProperty, Home],
                    ] as [MatchContextType, string, React.ComponentType<{ className?: string }>][]
                  ).map(([ctx, label, CtxIcon]) => (
                    <button
                      key={ctx}
                      type="button"
                      onClick={() => setMatchContext(ctx)}
                      className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                        matchContext === ctx
                          ? 'bg-[#D4AF37] border-[#D4AF37] text-[#050505]'
                          : 'bg-[#080E21]/90 border-white/15 text-[#F5F2EB]/75 hover:border-[#D4AF37]/40'
                      }`}
                    >
                      <CtxIcon className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Dynamic Relationship-Specific Decode directly below selector */}
              <div
                key={`${matchContext}-${lang}`}
                className="border-t border-[#D4AF37]/25 pt-5 pb-1 flex flex-col sm:flex-row items-center sm:items-start gap-5 transition-opacity duration-200"
              >
                <RelationshipDigitalMeter
                  score={relationshipDecode.score}
                  title={relationshipDecode.meterTitle}
                  contextKey={matchContext}
                />

                <div className="flex-1 min-w-0 space-y-3 w-full">
                  <div>
                    <div className="flex items-baseline justify-between gap-2 flex-wrap">
                      <h4 className="font-display text-lg font-bold text-[#FFD700]">
                        {relationshipDecode.meterTitle}
                      </h4>
                      <span className={`font-mono-tech tabular-nums text-xs font-semibold ${toneTextColor(relationshipDecode.tone)}`}>
                        {relationshipDecode.score}%
                      </span>
                    </div>
                    <p className="text-[11px] font-mono-tech text-[#F5F2EB]/60 mt-0.5 leading-relaxed">
                      {relationshipDecode.telemetryLine}
                    </p>
                  </div>

                  <ul className="space-y-2.5 border-t border-white/10 pt-3">
                    {relationshipDecode.bullets.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs leading-relaxed">
                        <span className="font-mono-tech tabular-nums text-[11px] font-bold text-[#D4AF37] mt-0.5 shrink-0">
                          0{idx + 1}
                        </span>
                        <div className="text-[#F5F2EB]/85">
                          <span className="font-semibold text-[#FFD700]">{item.label}: </span>
                          <span>{item.text}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-white/10 pt-4">
                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/70 block mb-1.5">
                    {d.partnerNameLabel}
                  </label>
                  <input
                    type="text"
                    value={partner.name}
                    onChange={(e) => setPartner({ ...partner, name: e.target.value })}
                    placeholder={d.partnerNamePlaceholder}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#00E5FF]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-medium text-[#F5F2EB]/70">{d.partnerCityLabel}</span>
                    {profile.city && (
                      <button
                        type="button"
                        onClick={() => setPartner({ ...partner, city: profile.city })}
                        className="text-[11px] font-semibold text-[#00E5FF] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>{d.useMyCityBtn}</span>
                      </button>
                    )}
                  </div>
                  <CitySearchPicker
                    selectedCity={partner.city}
                    onSelectCity={(c) => setPartner({ ...partner, city: c })}
                    language={lang}
                    accent="cyan"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/70 block mb-1.5">
                    {d.partnerDobLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="DD"
                      value={partner.dobDay}
                      onChange={(e) => setPartner({ ...partner, dobDay: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-2 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#00E5FF]"
                    />
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="MM"
                      value={partner.dobMonth}
                      onChange={(e) => setPartner({ ...partner, dobMonth: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-2 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#00E5FF]"
                    />
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="YYYY"
                      value={partner.dobYear}
                      onChange={(e) => setPartner({ ...partner, dobYear: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-2 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/70 block mb-1.5">
                    {d.partnerTimeLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="HH"
                      value={partner.birthHour}
                      onChange={(e) => setPartner({ ...partner, birthHour: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-2 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#00E5FF]"
                    />
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="MM"
                      value={partner.birthMinute}
                      onChange={(e) => setPartner({ ...partner, birthMinute: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-2 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#00E5FF]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setPartner({ ...partner, birthAmPm: partner.birthAmPm === 'AM' ? 'PM' : 'AM' })
                      }
                      className="h-11 rounded-xl bg-[#080E21]/90 border border-[#00E5FF]/40 text-sm font-mono-tech font-bold text-[#00E5FF] cursor-pointer"
                    >
                      {partner.birthAmPm}
                    </button>
                  </div>
                </div>
              </div>

              {partnerIssue && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-300">
                  {partnerIssue}
                </div>
              )}

              {partnerReady ? (
                <div className="rounded-2xl border border-[#00E5FF]/25 bg-[#00E5FF]/[0.04] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-[#F5F2EB]/55 block">{d.janmaLabel}</span>
                    <span className="font-semibold text-[#00E5FF] mt-0.5 block">
                      {partnerJanmaNak.name} (#{partnerJanmaNak.id})
                    </span>
                  </div>
                  <div>
                    <span className="text-[#F5F2EB]/55 block">
                      {d.colPada} & {t.home.aksharLabel}
                    </span>
                    <span className="font-mono-tech font-semibold text-[#F5F2EB] mt-0.5 block">
                      P{partnerAstro.moonPada} · {partnerNaamAkshar}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#F5F2EB]/55 block">{d.colRashi}</span>
                    <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{partnerJanmaRashi.name}</span>
                  </div>
                  <div>
                    <span className="text-[#F5F2EB]/55 block">{d.legendLagna}</span>
                    <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{partnerLagnaNak.name}</span>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.04] p-4 flex items-start gap-3 text-xs text-[#F5F2EB]/75 leading-relaxed">
                  <Sparkles className="w-4 h-4 text-[#FFD700] shrink-0 mt-0.5" />
                  <span>{d.enterPartnerPrompt}</span>
                </div>
              )}
            </div>

            <div
              key={partnerReady ? `gauge-card-${matchRevealSig}` : 'gauge-card-idle'}
              className={`lg:col-span-6 rounded-[20px] border bg-[#0B1226]/85 backdrop-blur-xl p-5 sm:p-6 flex flex-col items-center justify-center space-y-5 min-h-[340px] ${
                partnerReady
                  ? 'border-[#FFD700]/55 animate-gold-reveal'
                  : 'border-[#D4AF37]/30'
              }`}
            >
              {partnerReady ? (
                <>
                  <div className="w-full flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F5F2EB]/65">{d.synastryChordTitle}</span>
                    <span className={`font-semibold ${toneTextColor(compatibility.tierColor)}`}>
                      {compatibility.tierLabel}
                    </span>
                  </div>

                  <SynastryWheel
                    userNakId={janmaNakshatra.id}
                    partnerNakId={partnerJanmaNak.id}
                    userSiderealDeg={natalAstro.siderealMoon}
                    partnerSiderealDeg={partnerAstro.siderealMoon}
                    liveSiderealDeg={liveAstro.siderealMoon}
                    userName={profile.name}
                    partnerName={partner.name}
                    overallScore={compatibility.overallScore}
                    selectedSectorId={matchSectorId}
                    onSelectSector={setMatchSectorId}
                    revealKey={matchRevealSig}
                  />

                  <div className="w-full rounded-xl border border-white/10 bg-[#080E21]/85 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#F5F2EB]/65">{d.inspectedSectorTara}</span>
                      <span className="font-mono-tech text-[#FFD700] font-semibold">
                        #{inspectedMatchSector.id} {inspectedMatchSector.name}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <div className="rounded-lg bg-white/[0.03] px-3 py-2">
                        <span className="text-[11px] text-[#F5F2EB]/55 block truncate">{profile.name}</span>
                        <span className={`font-semibold ${toneTextColor(TARA_TABLE[inspectedUserTaraNum].tone)}`}>
                          {TARA_TABLE[inspectedUserTaraNum].name} ({TARA_COMPAT_SCORES[inspectedUserTaraNum]}%)
                        </span>
                      </div>
                      <div className="rounded-lg bg-white/[0.03] px-3 py-2">
                        <span className="text-[11px] text-[#F5F2EB]/55 block truncate">{partner.name}</span>
                        <span className={`font-semibold ${toneTextColor(TARA_TABLE[inspectedPartnerTaraNum].tone)}`}>
                          {TARA_TABLE[inspectedPartnerTaraNum].name} ({TARA_COMPAT_SCORES[inspectedPartnerTaraNum]}%)
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#F5F2EB]/50">{d.wheelTapHint}</p>
                  </div>

                  <p className="text-sm text-[#F5F2EB]/80 text-center leading-relaxed border-t border-white/10 pt-4 w-full">
                    {compatibility.summary}
                  </p>
                </>
              ) : (
                <div className="text-center space-y-3 max-w-sm py-8">
                  <div className="w-16 h-16 mx-auto rounded-full border border-[#00E5FF]/35 bg-[#00E5FF]/10 flex items-center justify-center text-[#00E5FF]">
                    <Users className="w-7 h-7" />
                  </div>
                  <h3 className="font-display text-2xl font-bold text-[#FFD700]">{d.synastryChordTitle}</h3>
                  <p className="text-xs sm:text-sm text-[#F5F2EB]/70 leading-relaxed">{d.enterPartnerPrompt}</p>
                </div>
              )}
            </div>
          </div>

          {partnerReady && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="rounded-[20px] border border-[#D4AF37]/35 bg-[#0B1226]/85 backdrop-blur-xl p-5 space-y-3 shadow-[0_0_24px_rgba(212,175,55,0.08)]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#F5F2EB]/60">{d.taraHarmony}</span>
                    <span className="font-mono-tech text-lg font-bold text-[#FFD700]">
                      {compatibility.relationshipHarmony}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#D4AF37] via-[#FFD700] to-[#FFF0A8] transition-all duration-1000 ease-out shadow-[0_0_12px_rgba(255,215,0,0.45)]"
                      style={{ width: barsRevealed ? `${compatibility.relationshipHarmony}%` : '0%' }}
                    />
                  </div>
                  <div className="text-xs text-[#F5F2EB]/75">{compatibility.elementSynergy.label}</div>
                </div>

                <div className="rounded-[20px] border border-[#00E5FF]/30 bg-[#0B1226]/85 backdrop-blur-xl p-5 space-y-3 shadow-[0_0_24px_rgba(0,229,255,0.07)]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#F5F2EB]/60">{d.commFlow}</span>
                    <span className="font-mono-tech text-lg font-bold text-[#00E5FF]">
                      {compatibility.communicationFlow}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#00E5FF] transition-all duration-1000 ease-out"
                      style={{ width: barsRevealed ? `${compatibility.communicationFlow}%` : '0%' }}
                    />
                  </div>
                  <div className="text-xs text-[#F5F2EB]/75">
                    {compatibility.planetHarmony.label} · {compatibility.rashiAxis.axisLabel}
                  </div>
                </div>

                <div className="rounded-[20px] border border-[#D4AF37]/35 bg-[#0B1226]/85 backdrop-blur-xl p-5 space-y-3 shadow-[0_0_24px_rgba(212,175,55,0.08)]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#F5F2EB]/60">{d.firmwareAlign}</span>
                    <span className="font-mono-tech text-lg font-bold text-[#FFD700]">
                      {compatibility.firmwareAlignment}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#00E5FF] via-[#D4AF37] to-[#FFD700] transition-all duration-1000 ease-out shadow-[0_0_12px_rgba(255,215,0,0.4)]"
                      style={{ width: barsRevealed ? `${compatibility.firmwareAlignment}%` : '0%' }}
                    />
                  </div>
                  <div className="text-xs text-[#F5F2EB]/75">
                    {d.legendLagna}: {TARA_TABLE[compatibility.lagnaTara].name} · {d.layerSunRow}:{' '}
                    {TARA_TABLE[compatibility.sunTara].name}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 rounded-[20px] border border-white/10 bg-[#0B1226]/85 backdrop-blur-xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-2xl font-bold text-[#F5F2EB]">{d.bidirMatrix}</h3>
                    <ArrowLeftRight className="w-4 h-4 text-[#D4AF37]" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-[#FFD700]/25 bg-white/[0.02] p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[#F5F2EB]/60">
                        <span>
                          {partner.name} → {profile.name}
                        </span>
                        <span className="font-mono-tech text-[#FFD700]">{compatibility.taraScoreA}%</span>
                      </div>
                      <div
                        className={`text-lg font-bold ${toneTextColor(
                          TARA_TABLE[compatibility.taraUserToPartner].tone
                        )}`}
                      >
                        {TARA_TABLE[compatibility.taraUserToPartner].name}
                      </div>
                      <div className="font-mono-tech text-[11px] text-[#F5F2EB]/55">
                        {d.stepCountLabel}: {compatibility.stepsUserToPartner}/27 · Tara #{compatibility.taraUserToPartner}
                      </div>
                      <p className="text-xs text-[#F5F2EB]/75">
                        {TARA_TABLE[compatibility.taraUserToPartner].coreMeaningByLang[lang]}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-[#00E5FF]/25 bg-white/[0.02] p-4 space-y-1.5">
                      <div className="flex items-center justify-between text-xs text-[#F5F2EB]/60">
                        <span>
                          {profile.name} → {partner.name}
                        </span>
                        <span className="font-mono-tech text-[#00E5FF]">{compatibility.taraScoreB}%</span>
                      </div>
                      <div
                        className={`text-lg font-bold ${toneTextColor(
                          TARA_TABLE[compatibility.taraPartnerToUser].tone
                        )}`}
                      >
                        {TARA_TABLE[compatibility.taraPartnerToUser].name}
                      </div>
                      <div className="font-mono-tech text-[11px] text-[#F5F2EB]/55">
                        {d.stepCountLabel}: {compatibility.stepsPartnerToUser}/27 · Tara #{compatibility.taraPartnerToUser}
                      </div>
                      <p className="text-xs text-[#F5F2EB]/75">
                        {TARA_TABLE[compatibility.taraPartnerToUser].coreMeaningByLang[lang]}
                      </p>
                    </div>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-sm text-[#F5F2EB]/80 pt-2">
                    {compatibility.mutualProtocol.map((line, i) => (
                      <li key={i} className="flex items-start gap-2.5">
                        <span className="font-mono-tech text-xs text-[#00E5FF] mt-0.5">0{i + 1}</span>
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="lg:col-span-5 rounded-[20px] border border-[#00E5FF]/25 bg-[#0B1226]/85 backdrop-blur-xl p-6 space-y-4">
                  <h3 className="font-display text-2xl font-bold text-[#F5F2EB]">{d.todaysSharedWindow}</h3>
                  <div className="space-y-3">
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-xs text-[#F5F2EB]/55 block">
                          {profile.name} · {d.todayLabel}
                        </span>
                        <span className={`text-sm font-bold ${toneTextColor(todayTara.tone)}`}>{todayTara.name}</span>
                      </div>
                      <span className="text-xs text-[#F5F2EB]/70 text-right">
                        {todayTara.coreMeaningByLang[lang]}
                      </span>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-xs text-[#F5F2EB]/55 block">
                          {partner.name} · {d.todayLabel}
                        </span>
                        <span className={`text-sm font-bold ${toneTextColor(partnerTodayTara.tone)}`}>
                          {partnerTodayTara.name}
                        </span>
                      </div>
                      <span className="text-xs text-[#F5F2EB]/70 text-right">
                        {partnerTodayTara.coreMeaningByLang[lang]}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.06] p-4 text-xs leading-relaxed text-[#F5F2EB]/85">
                    <strong className="text-[#FFD700] block mb-1">{d.jointVerdict}</strong>
                    {TARA_COMPAT_SCORES[taraNumber] >= 78 && TARA_COMPAT_SCORES[partnerTodayTaraNum] >= 78
                      ? d.jointGreen
                      : TARA_COMPAT_SCORES[taraNumber] < 60 || TARA_COMPAT_SCORES[partnerTodayTaraNum] < 60
                      ? d.jointCaution
                      : d.jointMixed}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* SUBVIEW 4: FULL CLICKABLE 27 NAKSHATRAS DIRECTORY */}
      {subView === 'directory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {NAKSHATRAS.map((nak) => {
              const isSelected = nak.id === selectedSectorId;
              const isJanma = nak.id === janmaNakshatra.id;
              const isLive = nak.id === liveNakshatra.id;
              return (
                <button
                  key={nak.id}
                  onClick={() => setSelectedSectorId(nak.id)}
                  className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#FFD700] bg-[#D4AF37]/15'
                      : 'border-white/10 bg-[#0B1226]/85 backdrop-blur-xl hover:border-[#D4AF37]/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono-tech">
                    <span className="text-[#D4AF37]">#{nak.id}</span>
                    {isLive && <span className="text-[#00E5FF]">{d.liveTag}</span>}
                    {!isLive && isJanma && <span className="text-[#FFD700]">{d.youTag}</span>}
                  </div>
                  <div className="text-sm font-semibold text-[#F5F2EB] mt-1 truncate">{nak.name}</div>
                  <div className="text-[11px] text-[#F5F2EB]/55 mt-0.5 truncate">
                    {nak.planet} · {nak.gana}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-5 rounded-[20px] border border-[#D4AF37]/30 bg-[#0B1226]/85 backdrop-blur-xl p-5 sm:p-6 space-y-4 sticky top-20">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono-tech text-[#00E5FF]">
                {d.sectorPrefix} #{inspectedNakshatra.id} / 27 · {inspectedNakshatra.startDeg.toFixed(2)}°–
                {inspectedNakshatra.endDeg.toFixed(2)}°
              </span>
              <span className="text-[#FFD700] font-semibold">
                Tara: {TARA_TABLE[calculateTaraBala(inspectedNakshatra.id, janmaNakshatra.id)].name}
              </span>
            </div>
            <h3 className="font-display text-3xl font-bold text-[#FFD700]">{inspectedNakshatra.name}</h3>
            <p className="text-sm text-[#F5F2EB]/80 leading-relaxed">{inspectedNakshatra.archetype}</p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs">
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.rulingPlanet}</span>
                <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{inspectedNakshatra.planet}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.deity}</span>
                <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{inspectedNakshatra.deity}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.symbol}</span>
                <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{inspectedNakshatra.symbol}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.element}</span>
                <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{inspectedNakshatra.element}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.quality}</span>
                <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{inspectedNakshatra.quality}</span>
              </div>
              <div>
                <span className="text-[#F5F2EB]/50 block">{d.gana}</span>
                <span className="font-semibold text-[#FFD700] mt-0.5 block">{inspectedNakshatra.gana}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-white/10">
              <span className="text-xs text-[#F5F2EB]/55 block mb-2">{d.fourPadaAkshar}</span>
              <div className="grid grid-cols-4 gap-2 text-center">
                {inspectedNakshatra.akshar.map((ak, idx) => (
                  <div key={idx} className="rounded-xl border border-[#D4AF37]/25 bg-white/[0.03] py-2">
                    <span className="text-[10px] font-mono-tech text-[#F5F2EB]/50 block">P{idx + 1}</span>
                    <span className="text-sm font-bold text-[#FFD700]">{ak}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
