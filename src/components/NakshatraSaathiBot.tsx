import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { LanguageMode } from '../nakshatraData';

export interface SaathiLocalizedText {
  English: string;
  Hindi: string;
  Hinglish: string;
}

export interface SaathiKundliContext {
  userName: string;
  dob: string;
  birthTime: string;
  birthPlace: string;
  janmaNakshatraName: string;
  janmaNakshatraNumber: number;
  janmaPada: number;
  janmaRashiName: string;
  naamAkshar: string;
  janmaPlanet: string;
  janmaGana: string;
  janmaElement: string;
  lagnaRashiName: string;
  lagnaNakshatraName: string;
  sunRashiName: string;
  venusRashiName: string;
  venusNakshatraName: string;
  venusHouseFromLagna: number;
  fourthHouseRashiName: string;
  fourthHouseLord: string;
  seventhHouseRashiName: string;
  seventhHouseLord: string;
  liveMoonNakshatraName: string;
  liveMoonPada: number;
  todayIstDate: string;
  todayTaraName: string;
  todayTaraNumber: number;
  todayGoldEnergyPct: number;
  todayMeaningByLang: SaathiLocalizedText;
  todayDoByLang: SaathiLocalizedText;
  todayAvoidByLang: SaathiLocalizedText;
  premYogPct: number;
  propertyYogPct: number;
  signalMoneyPct: number;
  signalCareerPct: number;
  signalHealthPct: number;
  signalMoneyAdviceByLang: SaathiLocalizedText;
  signalCareerAdviceByLang: SaathiLocalizedText;
  signalHealthAdviceByLang: SaathiLocalizedText;
}

interface NakshatraSaathiBotProps {
  uiLang: LanguageMode;
  kundli: SaathiKundliContext;
}

interface ChatMessage {
  role: 'user' | 'guru';
  text: string;
}

interface Guru {
  id: string;
  name: string;
  shortName: string;
  age: number;
  image: string;
  style: string;
}

const GURUS: Guru[] = [
  { id: 'rohit', name: 'गुरु रोहित जी', shortName: 'रोहित जी', age: 32, image: '/guru-rohit.webp', style: 'dost jaisa, simple aur seedha andaaz' },
  { id: 'sanjay', name: 'गुरु संजय जी', shortName: 'संजय जी', age: 48, image: '/guru.webp', style: 'shant, samjhane wala andaaz' },
  { id: 'vishwanath', name: 'आचार्य विश्वनाथ जी', shortName: 'विश्वनाथ जी', age: 68, image: '/guru-vishwanath.webp', style: 'buzurgon jaisa anubhav bhara, shant andaaz' },
  { id: 'shanti', name: 'गुरु माँ शांति देवी', shortName: 'शांति देवी', age: 62, image: '/guru-shanti.webp', style: 'maa jaisa pyar bhara, naram andaaz' },
];

const CHAT_ENDPOINT = '/.netlify/functions/saathi-chat';
const FREE_DAILY_LIMIT = 5;
const USAGE_STORAGE_KEY = 'nakshatralive_saathi_chat_usage_v1';

const LIMIT_MESSAGE = 'आज के 5 सवाल पूरे हो गए 🙏 कल फिर बात करते हैं, या प्रीमियम लेकर बिना रुके पूछें।';
const NETWORK_ERROR_MESSAGE = 'माफ़ कीजिए, अभी संपर्क नहीं हो पा रहा। एक बार फिर भेजें।';

const CHIPS = ['आज का दिन कैसा है?', 'मेरा प्रेम योग?', 'प्रॉपर्टी योग है?'];

function welcomeMessage(guru: Guru): string {
  return `नमस्ते 🙏 अब आपकी बात ${guru.name} से हो रही है। आपकी कुंडली मेरे सामने है, बोलिए आज क्या जानना है?`;
}

function getTodayIstDate(): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

interface StoredUsage {
  date: string;
  count: number;
}

function loadUsage(): StoredUsage {
  try {
    const raw = localStorage.getItem(USAGE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredUsage;
      if (parsed.date === getTodayIstDate() && typeof parsed.count === 'number') {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return { date: getTodayIstDate(), count: 0 };
}

function saveUsage(usage: StoredUsage): void {
  try {
    localStorage.setItem(USAGE_STORAGE_KEY, JSON.stringify(usage));
  } catch {
    // ignore
  }
}

export function NakshatraSaathiBot({ uiLang, kundli }: NakshatraSaathiBotProps) {
  const [selectedGuru, setSelectedGuru] = useState<Guru>(GURUS[1]);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'guru', text: welcomeMessage(GURUS[1]) },
  ]);
  const [inputDraft, setInputDraft] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [usage, setUsage] = useState<StoredUsage>(() => loadUsage());
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const limitReached = usage.count >= FREE_DAILY_LIMIT;

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const chooseGuru = (guru: Guru) => {
    if (guru.id === selectedGuru.id || isTyping) return;
    setSelectedGuru(guru);
    setMessages((prev) => [...prev, { role: 'guru', text: welcomeMessage(guru) }]);
  };

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isTyping || limitReached) return;

    const nextUsage: StoredUsage = { date: getTodayIstDate(), count: usage.count + 1 };
    setUsage(nextUsage);
    saveUsage(nextUsage);

    const userMsg: ChatMessage = { role: 'user', text: question };
    const history = [...messages, userMsg].slice(-7);
    setMessages((prev) => [...prev, userMsg]);
    setInputDraft('');
    setIsTyping(true);

    try {
      const resp = await fetch(CHAT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          history,
          language: uiLang,
          guru: {
            name: selectedGuru.name,
            age: selectedGuru.age,
            style: selectedGuru.style,
          },
          context: {
            userName: kundli.userName,
            dob: kundli.dob,
            birthTime: kundli.birthTime,
            birthPlace: kundli.birthPlace,
            nakshatra: kundli.janmaNakshatraName,
            nakshatraNumber: kundli.janmaNakshatraNumber,
            pada: kundli.janmaPada,
            rashi: kundli.janmaRashiName,
            naamAkshar: kundli.naamAkshar,
            janmaPlanet: kundli.janmaPlanet,
            janmaGana: kundli.janmaGana,
            janmaElement: kundli.janmaElement,
            lagnaRashi: kundli.lagnaRashiName,
            lagnaNakshatra: kundli.lagnaNakshatraName,
            sunRashi: kundli.sunRashiName,
            venusRashi: kundli.venusRashiName,
            venusNakshatra: kundli.venusNakshatraName,
            venusHouseFromLagna: kundli.venusHouseFromLagna,
            fourthHouseRashi: kundli.fourthHouseRashiName,
            fourthHouseLord: kundli.fourthHouseLord,
            seventhHouseRashi: kundli.seventhHouseRashiName,
            seventhHouseLord: kundli.seventhHouseLord,
            liveMoonNakshatra: kundli.liveMoonNakshatraName,
            liveMoonPada: kundli.liveMoonPada,
            todayIstDate: kundli.todayIstDate,
            tara: kundli.todayTaraName,
            taraNumber: kundli.todayTaraNumber,
            goldEnergyPct: kundli.todayGoldEnergyPct,
            todayMeaning: kundli.todayMeaningByLang,
            todayDo: kundli.todayDoByLang,
            todayAvoid: kundli.todayAvoidByLang,
            premYogPct: kundli.premYogPct,
            propertyYogPct: kundli.propertyYogPct,
            signalMoneyPct: kundli.signalMoneyPct,
            signalCareerPct: kundli.signalCareerPct,
            signalHealthPct: kundli.signalHealthPct,
            signalMoneyAdvice: kundli.signalMoneyAdviceByLang,
            signalCareerAdvice: kundli.signalCareerAdviceByLang,
            signalHealthAdvice: kundli.signalHealthAdviceByLang,
          },
        }),
      });

      const data = (await resp.json().catch(() => null)) as { reply?: string; error?: string } | null;

      if (resp.ok && data && typeof data.reply === 'string' && data.reply.trim()) {
        setMessages((prev) => [...prev, { role: 'guru', text: data.reply!.trim() }]);
      } else if (data && typeof data.error === 'string' && data.error.trim()) {
        setMessages((prev) => [...prev, { role: 'guru', text: data.error!.trim() }]);
      } else {
        setMessages((prev) => [...prev, { role: 'guru', text: NETWORK_ERROR_MESSAGE }]);
      }
    } catch {
      setMessages((prev) => [...prev, { role: 'guru', text: NETWORK_ERROR_MESSAGE }]);
    } finally {
      setIsTyping(false);
      window.setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleSendClick = () => {
    void sendQuestion(inputDraft);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void sendQuestion(inputDraft);
    }
  };

  return (
    <article className="rounded-3xl border border-[#D4AF37]/30 bg-[#0B1226]/85 backdrop-blur-xl overflow-hidden shadow-[0_0_50px_rgba(212,175,55,0.08)] flex flex-col h-full">
      <div className="p-5 sm:p-6 space-y-4 flex flex-col flex-1">
        <div>
          <span className="font-mono-tech text- text-[#00E5FF] uppercase tracking-wider">
            लाइव चैट · Live Chat
          </span>
          <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F2EB] mt-1">
            नक्षत्र साथी - लाइव चैट
          </h3>
          <p className="text-xs text-[#F5F2EB]/65 mt-1">
            आपका नक्षत्र: <strong className="text-[#FFD700]">{kundli.janmaNakshatraName}</strong> · आज की
            तारा: <strong className="text-[#FFD700]">{kundli.todayTaraName}</strong> · राशि:{' '}
            <strong className="text-[#FFD700]">{kundli.janmaRashiName}</strong>
          </p>
        </div>

        <div className="flex justify-center gap-3 sm:gap-4">
          {GURUS.map((guru) => {
            const isSelected = guru.id === selectedGuru.id;
            return (
              <button
                key={guru.id}
                type="button"
                onClick={() => chooseGuru(guru)}
                className="flex flex-col items-center gap-1 cursor-pointer bg-transparent border-0 p-0"
              >
                <span
                  className={`block w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden bg-[#080E21] transition-all ${
                    isSelected
                      ? 'ring-2 ring-[#FFD700] shadow-[0_0_20px_rgba(255,215,0,0.55)] scale-105'
                      : 'ring-1 ring-white/20 opacity-70 hover:opacity-100'
                  }`}
                >
                  {failedImages[guru.id] ? (
                    <span className="w-full h-full flex items-center justify-center font-display text-2xl text-[#FFD700]">ॐ</span>
                  ) : (
                    <img
                      src={guru.image}
                      alt={guru.name}
                      className="w-full h-full object-cover"
                      onError={() => setFailedImages((prev) => ({ ...prev, [guru.id]: true }))}
                    />
                  )}
                </span>
                <span className={`text- leading-tight text-center ${isSelected ? 'text-[#FFD700] font-bold' : 'text-[#F5F2EB]/60'}`}>
                  {guru.shortName}
                  <br />
                  {guru.age} साल
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-fit mx-auto text-center">
          <div className="w-24 h-24 sm:w-28 sm:h-28 mx-auto rounded-full bg-gradient-to-br from-[#D4AF37] via-[#FFD700] to-[#8a6d1f] p- shadow-[0_0_36px_rgba(255,215,0,0.45)]">
            <div className="w-full h-full rounded-full bg-[#080E21] overflow-hidden flex items-center justify-center">
              {failedImages[selectedGuru.id] ? (
                <span className="font-display text-4xl sm:text-5xl text-[#FFD700]">ॐ</span>
              ) : (
                <img
                  src={selectedGuru.image}
                  alt={selectedGuru.name}
                  className="w-full h-full object-cover"
                  onError={() => setFailedImages((prev) => ({ ...prev, [selectedGuru.id]: true }))}
                />
              )}
            </div>
          </div>
          <p className="mt-3 font-display text-lg font-bold text-[#F5F2EB]">
            {selectedGuru.name} <span className="text-sm text-[#F5F2EB]/60">· {selectedGuru.age} साल</span>
          </p>
          <span className="mt-1 inline-flex items-center gap-1.5 text- sm:text-xs font-semibold text-[#22C55E] border border-[#22C55E]/40 bg-[#07131D]/95 px-2.5 py-0.5 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
            ऑनलाइन हैं
          </span>
        </div>

        <div
          ref={chatScrollRef}
          className="flex-1 min-h- max-h- overflow-y-auto rounded-2xl border border-white/10 bg-[#080E21]/70 p-3.5 space-y-3"
        >
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] font-semibold rounded-br-md'
                    : 'bg-[#0B1226] border border-[#D4AF37]/25 text-[#F5F2EB] rounded-bl-md'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {isTyping && (
            <div className="flex justify-start">
              <div className="bg-[#0B1226] border border-[#D4AF37]/25 px-3.5 py-2.5 rounded-2xl rounded-bl-md flex items-center gap-1.5">
                <span className="text-xs text-[#F5F2EB]/75 mr-1">{selectedGuru.shortName} टाइप कर रहे हैं...</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#FFD700] animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-[#FFD700] animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-[#FFD700] animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={limitReached || isTyping}
              onClick={() => void sendQuestion(chip)}
              className="min-h- px-3 py-1.5 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#FFD700] text-xs font-semibold hover:bg-[#D4AF37]/20 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {chip}
            </button>
          ))}
        </div>

        <div className="sticky bottom-0 flex gap-2 pt-1">
          <input
            ref={inputRef}
            type="text"
            value={inputDraft}
            disabled={limitReached || isTyping}
            onChange={(e) => setInputDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={limitReached ? 'आज के सवाल पूरे हो गए' : 'अपना सवाल लिखें...'}
            className="flex-1 min-h- px-4 rounded-xl bg-[#080E21]/90 border border-[#FFD700]/35 text-sm text-[#F5F2EB] placeholder:text-[#F5F2EB]/40 focus:outline-none focus:border-[#FFD700] disabled:opacity-55"
          />
          <button
            type="button"
            onClick={handleSendClick}
            disabled={limitReached || isTyping || !inputDraft.trim()}
            className="min-h- px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold flex items-center gap-2 cursor-pointer shadow-[0_0_24px_rgba(255,215,0,0.3)] hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </div>
        <p className="text- text-[#F5F2EB]/45 text-center">
          {Math.min(usage.count, FREE_DAILY_LIMIT)}/{FREE_DAILY_LIMIT} आज के मुफ्त सवाल
        </p>
      </div>
    </article>
  );
}

export default NakshatraSaathiBot;
