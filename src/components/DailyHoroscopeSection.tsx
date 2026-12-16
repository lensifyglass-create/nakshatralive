import React, { useState } from 'react';
import { Briefcase, ChevronDown, Coins, Compass, Heart, Orbit, Shield } from 'lucide-react';
import type {
  DailyHoroscopePillar,
  DailyMoonHoroscopeBundle,
  LanguageMode,
  TransitTone,
} from '../nakshatraData';

interface DailyHoroscopeSectionProps {
  lang: LanguageMode;
  istDate: string;
  horoscope: DailyMoonHoroscopeBundle;
}

function getToneClasses(tone: TransitTone): {
  text: string;
  bar: string;
  border: string;
} {
  if (tone === 'supportive') {
    return {
      text: 'text-[#FFD700]',
      bar: 'from-[#D4AF37] to-[#FFD700]',
      border: 'border-[#D4AF37]/35',
    };
  }
  if (tone === 'mindful') {
    return {
      text: 'text-amber-300',
      bar: 'from-amber-500 to-amber-300',
      border: 'border-amber-400/30',
    };
  }
  return {
    text: 'text-[#00E5FF]',
    bar: 'from-[#00B8D4] to-[#00E5FF]',
    border: 'border-[#00E5FF]/30',
  };
}

function PillarIcon({ pillarKey }: { pillarKey: DailyHoroscopePillar['key'] }) {
  if (pillarKey === 'career') return <Briefcase className="w-4 h-4 text-[#FFD700]" />;
  if (pillarKey === 'wealth') return <Coins className="w-4 h-4 text-[#FFD700]" />;
  if (pillarKey === 'love') return <Heart className="w-4 h-4 text-[#FFD700]" />;
  return <Shield className="w-4 h-4 text-[#FFD700]" />;
}

export const DailyHoroscopeSection: React.FC<DailyHoroscopeSectionProps> = ({
  lang,
  istDate,
  horoscope,
}) => {
  const [showAllTransits, setShowAllTransits] = useState(true);

  const labels = {
    eyebrow:
      lang === 'Hindi'
        ? 'दैनिक गोचर राशिफल'
        : lang === 'Hinglish'
          ? 'Daily Gochar Horoscope'
          : 'Daily Planetary Transit Horoscope',
    title:
      lang === 'Hindi'
        ? 'आज का चंद्र राशिफल एवं ग्रह गोचर'
        : lang === 'Hinglish'
          ? 'Aaj ka Chandra Rashifal & Planet Transits'
          : 'Daily Moon-Sign Horoscope',
    moonSignPrefix:
      lang === 'Hindi' ? 'चंद्र राशि' : lang === 'Hinglish' ? 'Moon Sign' : 'Moon Sign',
    rulerPrefix:
      lang === 'Hindi' ? 'स्वामी' : lang === 'Hinglish' ? 'Lord' : 'Ruler',
    alignmentScoreLabel:
      lang === 'Hindi'
        ? 'गोचर अनुकूलता'
        : lang === 'Hinglish'
          ? 'Transit Alignment'
          : 'Transit Alignment',
    transitsHeading:
      lang === 'Hindi'
        ? 'लाइव ग्रह गोचर (आपकी चंद्र राशि से भाव)'
        : lang === 'Hinglish'
          ? 'Live Planet Transits (Aapki Moon Sign se House)'
          : 'Live Planetary Alignments (Houses from Moon Sign)',
    toggleShow:
      lang === 'Hindi'
        ? 'सभी 8 ग्रह देखें'
        : lang === 'Hinglish'
          ? '8 Planets Dekhein'
          : 'Show 8 Planets',
    toggleHide:
      lang === 'Hindi'
        ? 'तालिका समेटें'
        : lang === 'Hinglish'
          ? 'Transits Chhupayein'
          : 'Hide Table',
    housePrefix:
      lang === 'Hindi' ? 'भाव' : lang === 'Hinglish' ? 'House' : 'House',
    padaPrefix: lang === 'Hindi' ? 'पद' : 'P',
    varaLabel: lang === 'Hindi' ? 'वार' : lang === 'Hinglish' ? 'Vara (Day)' : 'Planetary Day',
    colorLabel:
      lang === 'Hindi' ? 'शुभ रंग' : lang === 'Hinglish' ? 'Focus Color' : 'Focus Color',
    windowLabel:
      lang === 'Hindi'
        ? 'शुभ समय'
        : lang === 'Hinglish'
          ? 'Auspicious Window'
          : 'Auspicious Window',
    lahiriNote:
      lang === 'Hindi'
        ? 'लाहिरि अयनांश आधारित वास्तविक गोचर गणना'
        : lang === 'Hinglish'
          ? 'Real Lahiri Sidereal Gochar Calculation'
          : 'Calculated with Live Lahiri Sidereal Ephemeris',
  };

  const getLocalizedPlanetDisplay = (id: string, name: string, vedicName: string): string => {
    if (lang === 'English') return name;
    if (lang === 'Hinglish') return vedicName;
    const hiMap: Record<string, string> = {
      sun: 'सूर्य',
      moon: 'चंद्र',
      mars: 'मंगल',
      mercury: 'बुध',
      jupiter: 'गुरु',
      venus: 'शुक्र',
      saturn: 'शनि',
      rahu: 'राहु',
    };
    return hiMap[id] || vedicName;
  };

  const getLocalizedLordName = (lord: string): string => {
    if (lang === 'Hinglish') return lord;
    if (lang === 'English') {
      const enMap: Record<string, string> = {
        Surya: 'Sun',
        Chandra: 'Moon',
        Mangal: 'Mars',
        Budh: 'Mercury',
        Guru: 'Jupiter',
        Shukra: 'Venus',
        Shani: 'Saturn',
      };
      return enMap[lord] || lord;
    }
    const hiMap: Record<string, string> = {
      Surya: 'सूर्य',
      Chandra: 'चंद्र',
      Mangal: 'मंगल',
      Budh: 'बुध',
      Guru: 'गुरु',
      Shukra: 'शुक्र',
      Shani: 'शनि',
    };
    return hiMap[lord] || lord;
  };

  return (
    <section
      aria-label={labels.title}
      className="rounded-[20px] border border-[#D4AF37]/30 bg-[#0B1226]/85 backdrop-blur-xl overflow-hidden shadow-[0_0_45px_rgba(212,175,55,0.08)] p-5 sm:p-7 space-y-6"
    >
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#F5F2EB]/65">
            <span className="text-[#D4AF37] font-semibold">{labels.eyebrow}</span>
            <span aria-hidden="true">·</span>
            <span>{istDate}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#00E5FF]">
              {labels.moonSignPrefix}:{' '}
              {lang === 'English'
                ? `${horoscope.moonRashiName} (${horoscope.moonRashiEnglish})`
                : horoscope.moonRashiName}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {labels.rulerPrefix}: {getLocalizedLordName(horoscope.moonRashiLord)}
            </span>
          </div>

          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F2EB]">
            {labels.title}{' '}
            <span className="text-[#FFD700]">— {horoscope.moonRashiName}</span>
          </h2>
        </div>

        <div className="flex items-center gap-5 shrink-0">
          <div className="text-left lg:text-right">
            <span className="text-xs text-[#F5F2EB]/55 block">{labels.alignmentScoreLabel}</span>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="font-mono-tech text-2xl font-bold text-[#FFD700]">
                {horoscope.overallScore}%
              </span>
              <span className="text-xs font-medium text-[#00E5FF]">{horoscope.overallLabel}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Moon-Sign + Planetary Overview */}
      <p className="text-sm sm:text-base text-[#F5F2EB]/88 leading-relaxed max-w-4xl">
        {horoscope.overviewText}
      </p>

      {/* 4 Domain Horoscope Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {horoscope.pillars.map((pillar) => {
          const toneStyle = getToneClasses(pillar.tone);
          return (
            <article
              key={pillar.key}
              className={`rounded-2xl border ${toneStyle.border} bg-[#080E21]/85 p-4 flex flex-col justify-between gap-3`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <PillarIcon pillarKey={pillar.key} />
                    <h3 className="text-sm font-bold text-[#F5F2EB] truncate">{pillar.title}</h3>
                  </div>
                  <span className={`font-mono-tech text-xs font-bold shrink-0 ${toneStyle.text}`}>
                    {pillar.score}%
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full bg-gradient-to-r ${toneStyle.bar}`}
                    style={{ width: `${pillar.score}%` }}
                  />
                </div>

                <p className="text-[11px] font-mono-tech text-[#F5F2EB]/55">{pillar.drivers}</p>
              </div>

              <p className="text-xs sm:text-sm text-[#F5F2EB]/82 leading-relaxed">
                {pillar.reading}
              </p>
            </article>
          );
        })}
      </div>

      {/* Live Transiting Planetary Alignments Grid */}
      <div className="pt-2 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Orbit className="w-4 h-4 text-[#00E5FF]" />
            <h3 className="text-sm font-semibold text-[#F5F2EB]">{labels.transitsHeading}</h3>
          </div>

          <button
            type="button"
            onClick={() => setShowAllTransits((prev) => !prev)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-white/15 bg-[#080E21]/80 text-xs font-medium text-[#FFD700] hover:border-[#D4AF37]/50 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{showAllTransits ? labels.toggleHide : labels.toggleShow}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                showAllTransits ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>

        {showAllTransits && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {horoscope.planets.map((planet) => {
              const toneStyle = getToneClasses(planet.tone);
              return (
                <div
                  key={planet.id}
                  className="rounded-xl border border-white/10 bg-[#080E21]/75 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-[#F5F2EB] truncate">
                      {getLocalizedPlanetDisplay(planet.id, planet.name, planet.vedicName)}
                    </span>
                    <span className={`font-mono-tech text-[11px] font-semibold shrink-0 ${toneStyle.text}`}>
                      {lang === 'Hindi'
                        ? `भाव ${planet.houseFromMoon}`
                        : lang === 'English'
                        ? `House ${planet.houseFromMoon}`
                        : `H${planet.houseFromMoon}`}
                    </span>
                  </div>

                  <div className="text-xs text-[#F5F2EB]/80">
                    {planet.rashiName}{' '}
                    <span className="font-mono-tech text-[#F5F2EB]/55">
                      {planet.degreeInSign.toFixed(1)}°
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-1 text-[11px]">
                    <span className="text-[#F5F2EB]/55 truncate">
                      {planet.nakshatraName} {labels.padaPrefix}
                      {planet.pada}
                    </span>
                    <span className={`font-medium shrink-0 ${toneStyle.text}`}>
                      {planet.statusLabel}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Daily Cosmic Cues */}
      <div className="pt-4 border-t border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 flex-1">
          <div>
            <span className="text-[#F5F2EB]/50 block">{labels.varaLabel}</span>
            <span className="font-semibold text-[#F5F2EB] mt-0.5 block">
              {horoscope.dailyCue.varaLabel}
            </span>
          </div>
          <div>
            <span className="text-[#F5F2EB]/50 block">{labels.colorLabel}</span>
            <span className="font-semibold text-[#FFD700] mt-0.5 block">
              {horoscope.dailyCue.luckyColor}
            </span>
          </div>
          <div>
            <span className="text-[#F5F2EB]/50 block">{labels.windowLabel}</span>
            <span className="font-mono-tech text-[#00E5FF] mt-0.5 block">
              {horoscope.dailyCue.auspiciousWindow}
            </span>
          </div>
        </div>

        <div className="lg:max-w-sm space-y-1">
          <div className="flex items-center gap-1.5 text-[#D4AF37] font-medium">
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>{horoscope.dailyCue.groundingGuidance}</span>
          </div>
          <span className="text-[11px] font-mono-tech text-[#00E5FF]/75 block">
            {labels.lahiriNote}
          </span>
        </div>
      </div>
    </section>
  );
};
