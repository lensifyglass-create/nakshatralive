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

const CHAT_ENDPOINT = '/.netlify/functions/saathi-chat';
const FREE_DAILY_LIMIT = 5;
const USAGE_STORAGE_KEY = 'nakshatralive_saathi_chat_usage_v1';

const GURU_WELCOME = 'नमस्ते 🙏 मैं आपका नक्षत्र साथी हूँ। बोलिए, आज क्या जानना है?';
const LIMIT_MESSAGE = 'आज के 5 सवाल पूरे हो गए 🙏 कल फिर बात करते हैं, या प्रीमियम लेकर बिना रुके पूछें।';
const NETWORK_ERROR_MESSAGE = 'माफ़ कीजिए, अभी संपर्क नहीं हो पा रहा। एक बार फिर भेजें।';

const CHIPS = ['आज का दिन कैसा है?', 'मेरा प्रेम योग?', 'प्रॉपर्टी योग है?'];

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

export function NakshatraSaathiBot({ kundli }: NakshatraSaathiBotProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'guru', text: GURU_WELCOME },
  ]);
  const [inputDraft, setInputDraft] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [usage, setUsage] = useState<StoredUsage>(() => loadUsage());
  const [guruImageFailed, setGuruImageFailed] = useState(false);

  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const limitReached = usage.count >= FREE_DAILY_LIMIT;

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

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

    if (nextUsage.count >= FREE_DAILY_LIMIT) {
      setIsTyping(false);
      setMessages((prev) => [...prev, { role: 'guru', text: LIMIT_MESSAGE }]);
      return;
    }

    try {
      const resp = await fetch(CHAT_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          history: history.slice(-7),
          context: {
            nakshatra: kundli.janmaNakshatraName,
            pada: kundli.janmaPada,
            rashi: kundli.janmaRashiName,
            tara: kundli.todayTaraName,
            taraNumber: kundli.todayTaraNumber,
            goldEnergyPct: kundli.todayGoldEnergyPct,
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
    <article className="rounded-[20px] border border-[#D4AF37]/30 bg-[#0B1226]/85 backdrop-blur-xl overflow-hidden shadow-[0_0_50px_rgba(212,175,55,0.08)] flex flex-col h-full">
      <div className="p-5 sm:p-6 space-y-4 flex flex-col flex-1">
        <div>
          <span className="font-mono-tech text-[11px] text-[#00E5FF] uppercase tracking-wider">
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

        <div className="relative w-fit mx-auto">
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-gradient-to-br from-[#D4AF37] via-[#FFD700] to-[#8a6d1f] p-[3px] shadow-[0_0_36px_rgba(255,215,0,0.45)]">
            <div className="w-full h-full rounded-full bg-[#080E21] overflow-hidden flex items-center justify-center">
              {guruImageFailed ? (
                <span className="font-display text-4xl sm:text-5xl text-[#FFD700]">ॐ</span>
              ) : (
                <img
                  src="/guru.jpg"
                  alt="Astro Guru"
                  className="w-full h-full object-cover"
                  onError={() => setGuruImageFailed(true)}
                />
              )}
            </div>
          </div>
          <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-[#22C55E] border-2 border-[#0B1226]" />
          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap inline-flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold text-[#22C55E] border border-[#22C55E]/40 bg-[#07131D]/95 px-2.5 py-0.5 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E] animate-pulse" />
            AI गुरु जी ऑनलाइन हैं
          </span>
        </div>

        <div
          ref={chatScrollRef}
          className="flex-1 min-h-[220px] max-h-[340px] overflow-y-auto rounded-2xl border border-white/10 bg-[#080E21]/70 p-3.5 space-y-3"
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
                <span className="text-xs text-[#F5F2EB]/75 mr-1">गुरु जी टाइप कर रहे हैं...</span>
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
              className="min-h-[36px] px-3 py-1.5 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#FFD700] text-xs font-semibold hover:bg-[#D4AF37]/20 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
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
            className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#080E21]/90 border border-[#FFD700]/35 text-sm text-[#F5F2EB] placeholder:text-[#F5F2EB]/40 focus:outline-none focus:border-[#FFD700] disabled:opacity-55"
          />
          <button
            type="button"
            onClick={handleSendClick}
            disabled={limitReached || isTyping || !inputDraft.trim()}
            className="min-h-[48px] px-5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold flex items-center gap-2 cursor-pointer shadow-[0_0_24px_rgba(255,215,0,0.3)] hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
            <span>Send</span>
          </button>
        </div>
        <p className="text-[10px] text-[#F5F2EB]/45 text-center">
          {Math.min(usage.count, FREE_DAILY_LIMIT)}/{FREE_DAILY_LIMIT} आज के मुफ्त सवाल
        </p>
      </div>
    </article>
  );
}

export default NakshatraSaathiBot;
