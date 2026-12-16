import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, PlusCircle, Search, AlertCircle, Check } from 'lucide-react';
import { filterCitiesByQuery, formatCityFullLabel, type CityOption } from '../cities';
import type { LanguageMode } from '../nakshatraData';

interface CitySearchPickerProps {
  selectedCity: CityOption | null;
  onSelectCity: (city: CityOption) => void;
  language: LanguageMode;
  accent?: 'gold' | 'cyan';
  label?: string;
}

const PICKER_TEXT: Record<
  LanguageMode,
  {
    placeholder: string;
    typeHint: string;
    selectFromListWarning: string;
    addCustomPrefix: string;
    customTitle: string;
    latLabel: string;
    lonLabel: string;
    saveCustom: string;
    delhiFallback: string;
    cancel: string;
    notSelected: string;
    selectedPrefix: string;
    autoTz: string;
  }
> = {
  English: {
    placeholder: 'Type your Birth City...',
    typeHint: 'Type at least 2 letters to search cities',
    selectFromListWarning: 'Please select a city from the list',
    addCustomPrefix: 'Add Custom City',
    customTitle: 'Enter Custom Coordinates',
    latLabel: 'Latitude',
    lonLabel: 'Longitude',
    saveCustom: 'Use Custom City',
    delhiFallback: 'Use Delhi, India (28.61, 77.20)',
    cancel: 'Cancel',
    notSelected: 'Select City',
    selectedPrefix: 'Selected',
    autoTz: 'Timezone',
  },
  Hindi: {
    placeholder: 'अपना जन्म शहर लिखें...',
    typeHint: 'खोजने के लिए कम से कम 2 अक्षर लिखें',
    selectFromListWarning: 'सूची से शहर चुनें',
    addCustomPrefix: 'कस्टम शहर जोड़ें',
    customTitle: 'कस्टम अक्षांश और देशांतर दर्ज करें',
    latLabel: 'अक्षांश',
    lonLabel: 'देशांतर',
    saveCustom: 'कस्टम शहर चुनें',
    delhiFallback: 'दिल्ली, भारत उपयोग करें (28.61, 77.20)',
    cancel: 'रद्द करें',
    notSelected: 'शहर चुनें',
    selectedPrefix: 'चयनित',
    autoTz: 'समय क्षेत्र',
  },
  Hinglish: {
    placeholder: 'Apna Janm Sheher Likho...',
    typeHint: 'Search ke liye kam se kam 2 letters likho',
    selectFromListWarning: 'List se city select karo',
    addCustomPrefix: 'Add Custom City',
    customTitle: 'Custom Lat / Long Daalo',
    latLabel: 'Latitude',
    lonLabel: 'Longitude',
    saveCustom: 'Custom City Save Karo',
    delhiFallback: 'Delhi, India Fallback Lo (28.61, 77.20)',
    cancel: 'Cancel',
    notSelected: 'City Select Karo',
    selectedPrefix: 'Selected',
    autoTz: 'Timezone',
  },
};

export function CitySearchPicker({
  selectedCity,
  onSelectCity,
  language,
  accent = 'gold',
  label,
}: CitySearchPickerProps) {
  const txt = PICKER_TEXT[language];
  const [inputValue, setInputValue] = useState<string>(() =>
    selectedCity ? formatCityFullLabel(selectedCity) : ''
  );
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [unconfirmedTyping, setUnconfirmedTyping] = useState<boolean>(false);
  const [showCustomForm, setShowCustomForm] = useState<boolean>(false);
  const [customLat, setCustomLat] = useState<string>('28.61');
  const [customLon, setCustomLon] = useState<string>('77.20');

  useEffect(() => {
    if (selectedCity) {
      setInputValue(formatCityFullLabel(selectedCity));
      setUnconfirmedTyping(false);
    } else {
      setInputValue('');
      setUnconfirmedTyping(false);
    }
  }, [selectedCity]);

  const matches = useMemo(() => filterCitiesByQuery(inputValue), [inputValue]);
  const trimmed = inputValue.trim();
  const hasTwoChars = trimmed.length >= 2;
  const accentBorder = accent === 'cyan' ? 'focus:border-[#00E5FF]' : 'focus:border-[#D4AF37]';
  const accentText = accent === 'cyan' ? 'text-[#00E5FF]' : 'text-[#D4AF37]';
  const dropdownBorder = accent === 'cyan' ? 'border-[#00E5FF]/40' : 'border-[#D4AF37]/40';

  const handleSelect = (city: CityOption) => {
    onSelectCity(city);
    setInputValue(formatCityFullLabel(city));
    setIsOpen(false);
    setUnconfirmedTyping(false);
    setShowCustomForm(false);
  };

  const handleSaveCustom = () => {
    const cityName = trimmed.slice(0, 60) || 'Custom City';
    const latNum = parseFloat(customLat);
    const lonNum = parseFloat(customLon);
    const validLat = Number.isFinite(latNum) && latNum >= -90 && latNum <= 90 ? latNum : 28.61;
    const validLon = Number.isFinite(lonNum) && lonNum >= -180 && lonNum <= 180 ? lonNum : 77.2;

    handleSelect({
      name: cityName,
      region: 'Custom',
      country: 'India',
      lat: validLat,
      lon: validLon,
      tzOffsetHours: 5.5,
      tzLabel: 'IST (+05:30)',
    });
  };

  return (
    <div className="relative space-y-1.5">
      {label && <label className="text-xs font-medium text-[#F5F2EB]/75 block">{label}</label>}

      <div className="relative">
        <Search className={`w-4 h-4 ${accentText} absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none`} />
        <input
          type="text"
          value={inputValue}
          onFocus={() => {
            if (trimmed.length >= 2) setIsOpen(true);
          }}
          onChange={(e) => {
            const val = e.target.value;
            setInputValue(val);
            setShowCustomForm(false);
            const selectedLabel = selectedCity ? formatCityFullLabel(selectedCity) : '';
            if (val.trim() !== selectedLabel) {
              setUnconfirmedTyping(val.trim().length > 0);
            } else {
              setUnconfirmedTyping(false);
            }
            setIsOpen(val.trim().length >= 2);
          }}
          placeholder={txt.placeholder}
          className={`w-full h-11 pl-10 pr-4 rounded-xl bg-[#080E21]/90 border ${
            unconfirmedTyping ? 'border-amber-400/70' : 'border-white/15'
          } text-sm text-[#F5F2EB] focus:outline-none ${accentBorder}`}
        />
      </div>

      {unconfirmedTyping && (
        <div className="flex items-center gap-1.5 text-xs text-amber-300">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{txt.selectFromListWarning}</span>
        </div>
      )}

      {isOpen && hasTwoChars && !showCustomForm && (
        <div
          className={`absolute z-30 left-0 right-0 mt-1 max-h-[200px] overflow-y-auto rounded-xl border ${dropdownBorder} bg-[#0B1226]/95 backdrop-blur-xl divide-y divide-white/5 shadow-2xl`}
        >
          {matches.map((c) => (
            <button
              key={`${c.name}-${c.region}-${c.lat}`}
              type="button"
              onClick={() => handleSelect(c)}
              className="w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2 hover:bg-[#D4AF37]/15 cursor-pointer"
            >
              <span className="text-[#F5F2EB] font-medium truncate">
                {c.name}, <span className="text-[#F5F2EB]/60">{c.region}, {c.country}</span>
              </span>
              <span className="font-mono-tech text-[11px] text-[#00E5FF] shrink-0">{c.tzLabel}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => setShowCustomForm(true)}
            className="w-full px-3.5 py-2.5 text-left text-xs flex items-center gap-2 text-[#FFD700] bg-[#D4AF37]/[0.06] hover:bg-[#D4AF37]/15 cursor-pointer font-semibold"
          >
            <PlusCircle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {txt.addCustomPrefix}: {trimmed}
            </span>
          </button>
        </div>
      )}

      {!isOpen && !hasTwoChars && !selectedCity && (
        <p className="text-[11px] text-[#F5F2EB]/50">{txt.typeHint}</p>
      )}

      {showCustomForm && (
        <div className="rounded-xl border border-[#D4AF37]/40 bg-[#0B1226]/95 p-3.5 space-y-3">
          <div className="text-xs font-semibold text-[#FFD700]">
            {txt.customTitle}: {trimmed}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] text-[#F5F2EB]/60 block mb-1">{txt.latLabel}</label>
              <input
                type="text"
                value={customLat}
                onChange={(e) => setCustomLat(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#080E21] border border-white/15 text-xs font-mono-tech text-[#F5F2EB]"
              />
            </div>
            <div>
              <label className="text-[11px] text-[#F5F2EB]/60 block mb-1">{txt.lonLabel}</label>
              <input
                type="text"
                value={customLon}
                onChange={(e) => setCustomLon(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg bg-[#080E21] border border-white/15 text-xs font-mono-tech text-[#F5F2EB]"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSaveCustom}
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-xs font-bold cursor-pointer"
            >
              {txt.saveCustom}
            </button>
            <button
              type="button"
              onClick={() =>
                handleSelect({
                  name: trimmed.slice(0, 60) || 'Delhi',
                  region: 'Delhi',
                  country: 'India',
                  lat: 28.61,
                  lon: 77.2,
                  tzOffsetHours: 5.5,
                  tzLabel: 'IST (+05:30)',
                })
              }
              className="px-3 py-1.5 rounded-lg border border-[#00E5FF]/40 text-[#00E5FF] text-xs font-semibold cursor-pointer"
            >
              {txt.delhiFallback}
            </button>
            <button
              type="button"
              onClick={() => setShowCustomForm(false)}
              className="px-2.5 py-1.5 text-xs text-[#F5F2EB]/60 hover:text-[#F5F2EB] cursor-pointer"
            >
              {txt.cancel}
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-[#F5F2EB]/60 pt-0.5">
        <span className="flex items-center gap-1.5 truncate">
          {selectedCity ? (
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
          )}
          <span className="truncate">
            {selectedCity
              ? `${txt.selectedPrefix}: ${formatCityFullLabel(selectedCity)}`
              : txt.notSelected}
          </span>
        </span>
        {selectedCity && (
          <span className="font-mono-tech text-[#00E5FF] shrink-0 ml-2">
            {selectedCity.lat.toFixed(2)}°, {selectedCity.lon.toFixed(2)}° · {selectedCity.tzLabel}
          </span>
        )}
      </div>
    </div>
  );
}
