import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, Loader2, Mic, MicOff, Pause, Play, Send } from 'lucide-react';
import { auth } from '../firebase';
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

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type SpeechRecognitionResultEventLike = {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

declare global {
  interface Window {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  }
}

interface SaathiAnswerPayload {
  text: string;
  meter?: {
    label: string;
    pct: number;
  };
}

const SUGGESTION_CHIPS_BY_LANG: Record<LanguageMode, readonly string[]> = {
  English: ['How is today for me?', 'My Prem Yog?', 'Property Yog today?'],
  Hindi: ['आज का दिन कैसा है?', 'मेरा प्रेम योग?', 'प्रॉपर्टी योग है?'],
  Hinglish: ['Aaj ka din kaisa hai?', 'Mera Prem Yog?', 'Property Yog hai?'],
};

const SAATHI_BUSY_MSG_BY_LANG: Record<LanguageMode, string> = {
  English: 'Saathi is slightly busy, please try again.',
  Hindi: 'साथी अभी व्यस्त है, कृपया दोबारा प्रयास करें।',
  Hinglish: 'Saathi thoda busy hai, dobara try karein',
};

const SAATHI_UNMATCHED_MSG_BY_LANG: Record<LanguageMode, string> = {
  English: 'I am checking your Kundli details for this question; please ask again in a moment or tap a quick topic below.',
  Hindi: 'मैं आपकी कुंडली से इसका उत्तर निकाल रहा हूँ, कृपया थोड़ी देर में दोबारा पूछें या नीचे दिए विषय चुनें।',
  Hinglish: 'Iska jawab main abhi apne Kundli se nikal raha hoon, thodi der me dobara poochho.',
};

const CONSTELLATION_STARS = [
  { cx: 64, cy: 58, r: 1.7, delay: '0s' },
  { cx: 142, cy: 38, r: 2.2, delay: '0.7s' },
  { cx: 235, cy: 76, r: 1.5, delay: '1.3s' },
  { cx: 345, cy: 46, r: 2.3, delay: '0.4s' },
  { cx: 438, cy: 96, r: 1.8, delay: '1.8s' },
  { cx: 525, cy: 52, r: 2.1, delay: '1.1s' },
  { cx: 98, cy: 190, r: 1.8, delay: '0.9s' },
  { cx: 198, cy: 158, r: 1.5, delay: '2.2s' },
  { cx: 392, cy: 168, r: 2.0, delay: '0.3s' },
  { cx: 492, cy: 205, r: 1.6, delay: '1.6s' },
  { cx: 76, cy: 308, r: 2.0, delay: '1.4s' },
  { cx: 184, cy: 286, r: 1.5, delay: '0.5s' },
  { cx: 416, cy: 294, r: 2.2, delay: '2.0s' },
  { cx: 518, cy: 325, r: 1.7, delay: '0.8s' },
];

const SAATHI_VOICE_UNAVAILABLE_MSG = 'Voice thodi der me aayegi';

function formatSaathiSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function detectLanguageForInput(rawInput: string, fallbackLang: LanguageMode): LanguageMode {
  const trimmed = rawInput.trim();
  if (/[\u0900-\u097F]/.test(trimmed)) {
    return 'Hindi';
  }
  const hinglishRegex =
    /\b(aaj|kal|din|subah|raat|sham|mera|meri|mere|apna|apni|kaisa|kaisi|kaise|kya|kyun|kyon|kab|kahan|kaun|hai|hain|hoga|hogi|honge|tha|thi|the|karo|karna|chahiye|chahie|lena|kharidna|bechna|sahi|galat|baat|batao|bataiye|poochho|puchho|upay|yog|prem|pyar|pyaar|shadi|shaadi|vivah|paisa|paise|naukri|kaam|vyapar|vyapaar|ghar|makan|makaan|zameen|bhumi|sehat|tabiyat|parivar|dost|mitra|saathi|sathi|safalta|bharosa|shanti|kismat|samay|waqt|behtar|accha|achha|acha|bura|thoda|bahut|madad|nakshatra|rashi|kundli|tara|lagna|shukra|mangal|guru|shani|rahu|ketu|naam)\b/i;
  if (hinglishRegex.test(trimmed)) {
    return 'Hinglish';
  }
  if (/[a-zA-Z]{2,}/.test(trimmed)) {
    return 'English';
  }
  return fallbackLang;
}

function buildOfflineKundliAnswer(
  rawQuestion: string,
  targetLang: LanguageMode,
  kundli: SaathiKundliContext
): SaathiAnswerPayload {
  const q = rawQuestion.toLowerCase();

  const isPrem =
    /(prem|pyar|pyaar|love|shadi|shaadi|vivah|marriage|partner|spouse|wife|husband|relationship|shukra|venus|प्रेम|प्यार|शादी|विवाह)/.test(
      q
    );
  const isProperty =
    /(property|ghar|makan|makaan|zameen|bhumi|flat|plot|house|home|real estate|kharid|प्रॉपर्टी|घर|मकान|जमीन|भूमि)/.test(
      q
    );
  const isDin =
    /(aaj|din|today|day|tara|nakshatra|kaisa|rashifal|horoscope|kal|आज|दिन|कैसा)/.test(q);
  const isCareer =
    /(career|naukri|job|kaam|business|vyapar|vyapaar|work|office|promotion|dhandha|करियर|नौकरी|काम|व्यापार)/.test(
      q
    );
  const isHealth =
    /(health|sehat|tabiyat|bimar|bimari|sharir|stress|mind|sleep|neend|स्वास्थ्य|सेहत|तबीयत)/.test(
      q
    );
  const isPaisa =
    /(paisa|paise|dhan|money|income|finance|wealth|laxmi|rupay|karz|investment|पैसा|पैसे|धन)/.test(
      q
    );

  // 1) PREM YOG
  if (isPrem) {
    const pct = kundli.premYogPct;
    const label =
      targetLang === 'Hindi'
        ? 'प्रेम योग मीटर'
        : targetLang === 'English'
          ? 'Prem Yog Meter'
          : 'Prem Yog Meter';

    if (targetLang === 'Hindi') {
      return {
        meter: { label, pct },
        text: `${kundli.janmaNakshatraName} नक्षत्र और ${kundli.venusRashiName} शुक्र से आपका प्रेम योग ${pct} प्रतिशत है। 7वें भाव (${kundli.seventhHouseRashiName}) और आज के ${kundli.todayTaraName} तारा के अनुसार रिश्तों में शांत बातचीत से अपनापन बढ़ेगा। आज अपने साथी या परिवार से मीठे शब्दों में बात करें और पुरानी बात न दोहराएं।`,
      };
    }
    if (targetLang === 'English') {
      return {
        meter: { label, pct },
        text: `With your ${kundli.janmaNakshatraName} Moon and Venus in ${kundli.venusRashiName}, your Prem Yog stands at ${pct} percent today. Your 7th house in ${kundli.seventhHouseRashiName} and ${kundli.todayTaraName} Tara favor calm, warm conversation over rushing decisions. Speak gently with your loved one today and keep expectations simple and clear.`,
      };
    }
    return {
      meter: { label, pct },
      text: `Aapke ${kundli.janmaNakshatraName} Nakshatra aur ${kundli.venusRashiName} Shukra ke hisaab se aapka Prem Yog ${pct} percent hai. 7th house (${kundli.seventhHouseRashiName}) aur aaj ka ${kundli.todayTaraName} Tara batata hai ki pyar aur rishte mein shanti aur meethi baat se bharosa badhega. Aaj jaldbazi na karein aur dil ki baat pyaar se bolein.`,
    };
  }

  // 2) PROPERTY YOG
  if (isProperty) {
    const pct = kundli.propertyYogPct;
    const label =
      targetLang === 'Hindi'
        ? 'प्रॉपर्टी योग मीटर'
        : targetLang === 'English'
          ? 'Property Yog Meter'
          : 'Property Yog Meter';

    if (targetLang === 'Hindi') {
      return {
        meter: { label, pct },
        text: `आपके लग्न ${kundli.lagnaRashiName} के चतुर्थ भाव (${kundli.fourthHouseRashiName}, स्वामी ${kundli.fourthHouseLord}) से प्रॉपर्टी योग ${pct} प्रतिशत दिख रहा है। ${kundli.janmaNakshatraName} नक्षत्र और आज के ${kundli.todayTaraName} तारा में जमीन या घर के कागज़ात ध्यान से देखना शुभ रहेगा। बड़ा टोकन देने से पहले परिवार की सलाह और पूरा पेपरवर्क जरूर जांचें।`,
      };
    }
    if (targetLang === 'English') {
      return {
        meter: { label, pct },
        text: `Your 4th house in ${kundli.fourthHouseRashiName} ruled by ${kundli.fourthHouseLord} gives a ${pct} percent Property Yog today. Under ${kundli.janmaNakshatraName} Nakshatra and ${kundli.todayTaraName} Tara, inspecting documents and shortlisting homes or land is favorable. Verify every paper calmly with family before paying any large advance.`,
      };
    }
    return {
      meter: { label, pct },
      text: `Aapke ${kundli.lagnaRashiName} Lagna ke 4th house (${kundli.fourthHouseRashiName}, lord ${kundli.fourthHouseLord}) ke hisaab se Property Yog ${pct} percent hai. ${kundli.janmaNakshatraName} Nakshatra aur aaj ke ${kundli.todayTaraName} Tara mein ghar ya zameen dekhna aur papers check karna accha rahega. Bada token dene se pehle kagaz aur parivar ki salah zaroor lein.`,
    };
  }

  // 3) AAJ KA DIN
  if (isDin) {
    const meaning = kundli.todayMeaningByLang[targetLang];
    const action = kundli.todayDoByLang[targetLang];
    if (targetLang === 'Hindi') {
      return {
        text: `आज ${kundli.todayIstDate} को चंद्रमा ${kundli.liveMoonNakshatraName} में है और आपके ${kundli.janmaNakshatraName} नक्षत्र पर ${kundli.todayTaraName} तारा (${meaning}) चल रहा है। आज आपकी ऊर्जा ${kundli.todayGoldEnergyPct} प्रतिशत है, जो दिन को संतुलित और उपयोगी बनाती है। आज का सरल कदम: ${action}`,
      };
    }
    if (targetLang === 'English') {
      return {
        text: `Today on ${kundli.todayIstDate}, the Moon transits ${kundli.liveMoonNakshatraName}, activating ${kundli.todayTaraName} Tara (${meaning}) for your ${kundli.janmaNakshatraName} Nakshatra. Your daily energy is ${kundli.todayGoldEnergyPct} percent, giving you steady ground for thoughtful progress. Simple guidance for today: ${action}`,
      };
    }
    return {
      text: `Aaj ${kundli.todayIstDate} ko Moon ${kundli.liveMoonNakshatraName} mein hai aur aapke ${kundli.janmaNakshatraName} Nakshatra par ${kundli.todayTaraName} Tara (${meaning}) chal raha hai. Aaj aapki energy ${kundli.todayGoldEnergyPct} percent hai, jo din ko shant aur steady rakhegi. Aaj ka simple kaam: ${action}`,
    };
  }

  // 4) CAREER / KAAM / VYAPAR
  if (isCareer) {
    const advice = kundli.signalCareerAdviceByLang[targetLang];
    if (targetLang === 'Hindi') {
      return {
        text: `${kundli.janmaNakshatraName} नक्षत्र और ${kundli.lagnaRashiName} लग्न के अनुसार आज कार्यक्षेत्र की ऊर्जा ${kundli.signalCareerPct} प्रतिशत है। ${kundli.todayTaraName} तारा बताता है कि शांत योजना से काम बनेंगे। सुझाव: ${advice}`,
      };
    }
    if (targetLang === 'English') {
      return {
        text: `Based on your ${kundli.janmaNakshatraName} Nakshatra and ${kundli.lagnaRashiName} Lagna, your career alignment is ${kundli.signalCareerPct} percent today. With ${kundli.todayTaraName} Tara active, steady planning brings smooth results. Guidance: ${advice}`,
      };
    }
    return {
      text: `Aapke ${kundli.janmaNakshatraName} Nakshatra aur ${kundli.lagnaRashiName} Lagna ke hisaab se aaj career energy ${kundli.signalCareerPct} percent hai. ${kundli.todayTaraName} Tara ke kaaran shant planning se kaam aasani se banega. Salah: ${advice}`,
    };
  }

  // 5) HEALTH / SEHAT
  if (isHealth) {
    const advice = kundli.signalHealthAdviceByLang[targetLang];
    if (targetLang === 'Hindi') {
      return {
        text: `आपकी ${kundli.janmaRashiName} चंद्र राशि (${kundli.janmaElement} तत्व) में आज स्वास्थ्य ऊर्जा ${kundli.signalHealthPct} प्रतिशत है। ${kundli.todayTaraName} तारा में हल्का भोजन, समय पर पानी और गहरी नींद लाभ देगी। ध्यान रखें: ${advice}`,
      };
    }
    if (targetLang === 'English') {
      return {
        text: `For your ${kundli.janmaRashiName} Moon sign (${kundli.janmaElement} element), your vitality index is ${kundli.signalHealthPct} percent today. Under ${kundli.todayTaraName} Tara, calm rest and light hydration support your balance. Note: ${advice}`,
      };
    }
    return {
      text: `Aapki ${kundli.janmaRashiName} Rashi (${kundli.janmaElement} tatva) mein aaj sehat ki energy ${kundli.signalHealthPct} percent hai. ${kundli.todayTaraName} Tara mein halka khana, paani aur time par aaram fayda dega. Dhyan dein: ${advice}`,
    };
  }

  // 6) PAISA / MONEY / DHAN
  if (isPaisa) {
    const advice = kundli.signalMoneyAdviceByLang[targetLang];
    if (targetLang === 'Hindi') {
      return {
        text: `आज ${kundli.todayTaraName} तारा और ${kundli.janmaNakshatraName} नक्षत्र के अनुसार धन-प्रवाह ऊर्जा ${kundli.signalMoneyPct} प्रतिशत है। पैसों के फैसले सोच-समझकर और बिना हड़बड़ी के लेना सुरक्षित रहेगा। सलाह: ${advice}`,
      };
    }
    if (targetLang === 'English') {
      return {
        text: `Under today’s ${kundli.todayTaraName} Tara and your ${kundli.janmaNakshatraName} Nakshatra, financial flow stands at ${kundli.signalMoneyPct} percent. Careful review before spending keeps your savings steady. Guidance: ${advice}`,
      };
    }
    return {
      text: `Aaj ${kundli.todayTaraName} Tara aur ${kundli.janmaNakshatraName} Nakshatra ke hisaab se paison ki energy ${kundli.signalMoneyPct} percent hai. Kharch aur len-den soch samajhkar karna safe rahega. Salah: ${advice}`,
    };
  }

  // 7) UNMATCHED FALLBACK
  return {
    text: SAATHI_UNMATCHED_MSG_BY_LANG[targetLang],
  };
}

export const NakshatraSaathiBot: React.FC<NakshatraSaathiBotProps> = ({
  uiLang,
  kundli,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [typedInput, setTypedInput] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');
  const [answerPayload, setAnswerPayload] = useState<SaathiAnswerPayload | null>(null);
  const [answerLang, setAnswerLang] = useState<LanguageMode>(uiLang);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsNotice, setTtsNotice] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const latestTranscriptRef = useRef('');
  const submittedForTurnRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const ttsSessionRef = useRef<number>(0);
  const ttsAbortRef = useRef<AbortController | null>(null);

  const revokeCurrentAudioUrl = () => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  };

  const stopAudio = (resetTime = false) => {
    ttsSessionRef.current += 1;
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        if (resetTime) {
          audioRef.current.currentTime = 0;
        }
      } catch {
        // ignore audio pause errors
      }
    }
    setIsSpeaking(false);
    setTtsLoading(false);
    if (resetTime) {
      setAudioCurrentTime(0);
    }
  };

  useEffect(() => {
    return () => {
      stopAudio(true);
      revokeCurrentAudioUrl();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore cleanup abort error
        }
        recognitionRef.current = null;
      }
    };
  }, []);

  const fetchAndPlayGeminiTts = async (textToSpeak: string, targetLang: LanguageMode) => {
    stopAudio(true);
    const sessionId = ttsSessionRef.current;
    const controller = new AbortController();
    ttsAbortRef.current = controller;

    setTtsNotice(null);
    setTtsLoading(true);
    setAudioDuration(0);
    setAudioCurrentTime(0);

    try {
      const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }

      const resp = await fetch('/api/saathi/tts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: textToSpeak, language: targetLang }),
        signal: controller.signal,
      });

      if (ttsSessionRef.current !== sessionId) return;

      if (!resp.ok) {
        setTtsLoading(false);
        setIsSpeaking(false);
        setTtsNotice(SAATHI_VOICE_UNAVAILABLE_MSG);
        return;
      }

      const blob = await resp.blob();
      if (ttsSessionRef.current !== sessionId) return;

      if (!blob || blob.size < 32) {
        setTtsLoading(false);
        setIsSpeaking(false);
        setTtsNotice(SAATHI_VOICE_UNAVAILABLE_MSG);
        return;
      }

      revokeCurrentAudioUrl();
      const nextUrl = URL.createObjectURL(blob);
      audioUrlRef.current = nextUrl;
      setAudioUrl(nextUrl);
      setTtsLoading(false);

      const audioEl = audioRef.current;
      if (audioEl) {
        audioEl.src = nextUrl;
        audioEl.currentTime = 0;
        audioEl.load();
        try {
          await audioEl.play();
          if (ttsSessionRef.current === sessionId) {
            setIsSpeaking(true);
          }
        } catch {
          if (ttsSessionRef.current === sessionId) {
            setIsSpeaking(false);
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      if (ttsSessionRef.current !== sessionId) return;
      setTtsLoading(false);
      setIsSpeaking(false);
      setTtsNotice(SAATHI_VOICE_UNAVAILABLE_MSG);
    }
  };

  const askNakshatraSaathiOffline = (rawQuestion: string, useSelectedUiLangOnly: boolean) => {
    try {
      const trimmed = rawQuestion.trim();
      if (!trimmed) return;

      setErrorMsg(null);
      setTtsNotice(null);
      setLastQuestion(trimmed);

      const targetLang = useSelectedUiLangOnly
        ? uiLang
        : detectLanguageForInput(trimmed, uiLang);

      const payload = buildOfflineKundliAnswer(trimmed, targetLang, kundli);
      revokeCurrentAudioUrl();
      setAudioUrl(null);
      setAudioCurrentTime(0);
      setAudioDuration(0);
      setAnswerLang(targetLang);
      setAnswerPayload(payload);
      void fetchAndPlayGeminiTts(payload.text, targetLang);
    } catch {
      setErrorMsg(SAATHI_BUSY_MSG_BY_LANG[uiLang]);
    }
  };

  const handleMicToggle = () => {
    try {
      if (isListening) {
        if (recognitionRef.current) {
          try {
            recognitionRef.current.stop();
          } catch {
            // ignore
          }
        }
        setIsListening(false);
        return;
      }

      setErrorMsg(null);
      stopAudio(false);

      const SpeechRecCtor =
        typeof window !== 'undefined'
          ? window.SpeechRecognition || window.webkitSpeechRecognition
          : undefined;

      if (!SpeechRecCtor) {
        setShowKeyboard(true);
        setErrorMsg(SAATHI_BUSY_MSG_BY_LANG[uiLang]);
        return;
      }

      const recognition = new SpeechRecCtor();
      recognition.lang = uiLang === 'English' ? 'en-IN' : 'hi-IN';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      latestTranscriptRef.current = '';
      submittedForTurnRef.current = false;
      setLiveTranscript('');
      setIsListening(true);

      recognition.onresult = (event) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          combined += (combined ? ' ' : '') + (item[0]?.transcript || '');
          if (item.isFinal) hasFinal = true;
        }
        const cleaned = combined.trim();
        latestTranscriptRef.current = cleaned;
        setLiveTranscript(cleaned);

        if (hasFinal && cleaned && !submittedForTurnRef.current) {
          submittedForTurnRef.current = true;
          setIsListening(false);
          try {
            recognition.stop();
          } catch {
            // ignore
          }
          askNakshatraSaathiOffline(cleaned, false);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        const code = event?.error || '';
        if (code !== 'aborted') {
          setShowKeyboard(true);
          setErrorMsg(SAATHI_BUSY_MSG_BY_LANG[uiLang]);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
        const finalText = latestTranscriptRef.current.trim();
        if (finalText && !submittedForTurnRef.current) {
          submittedForTurnRef.current = true;
          askNakshatraSaathiOffline(finalText, false);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setShowKeyboard(true);
      setErrorMsg(SAATHI_BUSY_MSG_BY_LANG[uiLang]);
    }
  };

  const handleKeyboardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = typedInput.trim();
    if (!q) return;
    setTypedInput('');
    askNakshatraSaathiOffline(q, false);
  };

  const handlePlayPauseToggle = async () => {
    if (!answerPayload?.text || ttsLoading) return;
    const audioEl = audioRef.current;

    if (audioUrl && audioEl) {
      if (isSpeaking) {
        audioEl.pause();
        setIsSpeaking(false);
      } else {
        try {
          if (audioDuration > 0 && audioEl.currentTime >= audioDuration - 0.15) {
            audioEl.currentTime = 0;
          }
          await audioEl.play();
          setIsSpeaking(true);
        } catch {
          setIsSpeaking(false);
        }
      }
      return;
    }

    await fetchAndPlayGeminiTts(answerPayload.text, answerLang);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audioEl = audioRef.current;
    const nextTime = Number(e.target.value);
    if (!audioEl || !Number.isFinite(nextTime)) return;
    audioEl.currentTime = nextTime;
    setAudioCurrentTime(nextTime);
  };

  const subtitleText =
    uiLang === 'Hindi'
      ? `${kundli.janmaNakshatraName} नक्षत्र - ${kundli.todayTaraName} तारा · बोलकर तुरंत उत्तर सुनें`
      : uiLang === 'English'
        ? `${kundli.janmaNakshatraName} Nakshatra - ${kundli.todayTaraName} Tara · Ask your Kundli guide directly`
        : `${kundli.janmaNakshatraName} Nakshatra - ${kundli.todayTaraName} Tara par seedha jawaab`;

  const saathiUi =
    uiLang === 'Hindi'
      ? {
          title: 'नक्षत्र साथी - बोल के पूछें',
          tapMic: 'दबाएं और बोलें',
          listening: 'सुन रहा हूँ... (रोकने के लिए दबाएं)',
          typeBtn: 'लिख कर पूछें',
          placeholder: 'अपना प्रश्न शुद्ध हिन्दी में लिखें...',
          askBtn: 'पूछें',
          questionPrefix: 'प्रश्न:',
          pauseBtn: 'रोकें',
          playBtn: 'सुनें',
          loadingVoice: 'आवाज़ तैयार हो रही है...',
        }
      : uiLang === 'English'
        ? {
            title: 'Nakshatra Saathi - Ask by Voice',
            tapMic: 'Tap & Speak',
            listening: 'Listening... (Tap to Stop)',
            typeBtn: 'Type / Write',
            placeholder: 'Type your question in English...',
            askBtn: 'Ask',
            questionPrefix: 'Question:',
            pauseBtn: 'Pause',
            playBtn: 'Play',
            loadingVoice: 'Preparing calm voice...',
          }
        : {
            title: 'Nakshatra Saathi - Bol Ke Poochho',
            tapMic: 'Dabao Aur Bolo',
            listening: 'Sun raha hoon... (Tap to Stop)',
            typeBtn: 'Type / Likhe',
            placeholder: 'Apna sawaal Hindi, English ya Hinglish mein likhein...',
            askBtn: 'Poochho',
            questionPrefix: 'Sawaal:',
            pauseBtn: 'Pause',
            playBtn: 'Suno',
            loadingVoice: 'Awaaz ready ho rahi hai...',
          };

  const suggestionChips = SUGGESTION_CHIPS_BY_LANG[uiLang];
  const micBright = isListening || isSpeaking;

  return (
    <article
      className={`relative h-full rounded-[24px] overflow-hidden backdrop-blur-2xl p-6 sm:p-8 flex flex-col justify-between gap-5 transition-all duration-300 border ${
        micBright
          ? 'border-[#FFD700] bg-[#070E24]/95 shadow-[0_0_80px_rgba(255,215,0,0.34),inset_0_0_52px_rgba(255,215,0,0.14)]'
          : 'border-[#FFD700]/60 bg-[#070E24]/92 shadow-[0_0_58px_rgba(212,175,55,0.22),inset_0_0_40px_rgba(212,175,55,0.09)]'
      }`}
    >
      {/* Pure-Code Animated Dark + Gold Liquid Silk + Moving Constellation Lines & Twinkling Stars */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className={`absolute inset-0 transition-opacity duration-300 ${
            micBright ? 'opacity-100' : 'opacity-85'
          } bg-[radial-gradient(circle_at_50%_46%,rgba(255,215,0,0.20),rgba(212,175,55,0.07)_42%,rgba(5,10,31,0.92)_78%)]`}
        />

        <svg
          viewBox="0 0 600 400"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full"
        >
          <defs>
            <linearGradient id="saathiSilkGradA" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#050A1F" stopOpacity="0.1" />
              <stop offset="38%" stopColor="#D4AF37" stopOpacity="0.34" />
              <stop offset="68%" stopColor="#FFD700" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#050A1F" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="saathiSilkGradB" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#050A1F" stopOpacity="0.1" />
              <stop offset="45%" stopColor="#FFD700" stopOpacity="0.26" />
              <stop offset="80%" stopColor="#B8860B" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#050A1F" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="saathiSilkHighlight" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#FFD700" stopOpacity="0" />
              <stop offset="50%" stopColor="#FFF0A8" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#FFD700" stopOpacity="0" />
            </linearGradient>
          </defs>

          <g className="animate-silk-flow-a">
            <path
              d="M-60,120 C80,35 210,205 340,125 C455,55 545,155 660,90 L660,245 C525,310 420,185 295,255 C175,320 65,190 -60,255 Z"
              fill="url(#saathiSilkGradA)"
            />
            <path
              d="M-50,145 C90,65 215,215 345,140 C460,74 545,170 655,108"
              fill="none"
              stroke="url(#saathiSilkHighlight)"
              strokeWidth="1.6"
            />
          </g>

          <g className="animate-silk-flow-b">
            <path
              d="M-50,275 C95,205 225,355 375,265 C485,200 565,285 655,220 L655,390 L-50,390 Z"
              fill="url(#saathiSilkGradB)"
            />
            <path
              d="M-40,285 C105,215 235,345 380,262 C490,202 565,280 650,224"
              fill="none"
              stroke="url(#saathiSilkHighlight)"
              strokeWidth="1.2"
              strokeOpacity="0.7"
            />
          </g>

          <g className="animate-hero-constellation">
            <path
              d="M64,58 L142,38 L235,76 L345,46 L438,96 L525,52 M142,38 L198,158 L98,190 L76,308 L184,286 M345,46 L392,168 L492,205 L416,294 L518,325"
              fill="none"
              stroke="#FFD700"
              strokeOpacity="0.24"
              strokeWidth="0.9"
              strokeDasharray="3 4"
            />
            {CONSTELLATION_STARS.map((st, idx) => (
              <g key={idx}>
                <circle
                  cx={st.cx}
                  cy={st.cy}
                  r={st.r * 2.4}
                  fill="#FFD700"
                  fillOpacity="0.16"
                  className="animate-star-twinkle"
                  style={{ animationDelay: st.delay }}
                />
                <circle
                  cx={st.cx}
                  cy={st.cy}
                  r={st.r}
                  fill={idx % 2 === 0 ? '#FFF6CC' : '#FFD700'}
                  className="animate-star-twinkle"
                  style={{ animationDelay: st.delay }}
                />
              </g>
            ))}
          </g>
        </svg>
      </div>

      {/* Top Row: Title + Subtitle */}
      <div className="relative z-10 space-y-1.5">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FFD700] leading-tight drop-shadow-[0_0_16px_rgba(255,215,0,0.35)]">
          {saathiUi.title}
        </h2>
        <p className="text-xs sm:text-sm text-[#FFF6D6]/85 leading-relaxed">
          {subtitleText}
        </p>
      </div>

      {/* Center Stage: Big Glowing Gold Mic with Pulsing Glow Ring */}
      <div className="relative z-10 flex flex-col items-center text-center gap-3.5 py-2">
        <div className="relative flex items-center justify-center">
          <span
            aria-hidden="true"
            className={`absolute rounded-full pointer-events-none transition-all duration-300 ${
              micBright
                ? 'w-36 h-36 sm:w-40 sm:h-40 bg-[#FFD700]/40 blur-md animate-ping'
                : 'w-32 h-32 sm:w-36 sm:h-36 border-2 border-[#FFD700]/55 bg-[#FFD700]/18 animate-mic-halo-slow'
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute rounded-full pointer-events-none transition-all duration-300 ${
              micBright
                ? 'w-28 h-28 sm:w-32 sm:h-32 border-2 border-[#FFF3B0] shadow-[0_0_45px_rgba(255,215,0,0.9)]'
                : 'w-28 h-28 sm:w-32 sm:h-32 border border-[#FFD700]/35'
            }`}
          />

          <button
            type="button"
            onClick={handleMicToggle}
            aria-label={saathiUi.tapMic}
            className={`relative w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-all duration-200 cursor-pointer ${
              micBright
                ? 'bg-gradient-to-br from-[#FFF6B3] via-[#FFD700] to-[#D4AF37] text-[#050505] shadow-[0_0_72px_rgba(255,215,0,0.95),0_0_24px_rgba(255,245,180,0.85)] scale-105'
                : 'bg-gradient-to-br from-[#FFE875] via-[#FFD700] to-[#B8860B] text-[#050505] shadow-[0_0_44px_rgba(255,215,0,0.62)] hover:shadow-[0_0_62px_rgba(255,215,0,0.85)] hover:scale-105 active:scale-95'
            }`}
          >
            {isListening ? <MicOff className="w-10 h-10" /> : <Mic className="w-10 h-10" />}
          </button>
        </div>

        <div className="space-y-1">
          <button
            type="button"
            onClick={handleMicToggle}
            className="text-lg sm:text-xl font-bold text-[#FFD700] tracking-wide cursor-pointer hover:underline drop-shadow-[0_0_12px_rgba(255,215,0,0.4)]"
          >
            {isListening ? saathiUi.listening : saathiUi.tapMic}
          </button>
          {isListening && liveTranscript && (
            <p className="text-base text-[#00E5FF] font-medium max-w-md mx-auto">
              “{liveTranscript}”
            </p>
          )}
        </div>
      </div>

      {/* Bottom Area: 4 Quick Chips + Optional Keyboard Input + Answer Box */}
      <div className="relative z-10 space-y-3.5">
        <div className="flex flex-wrap items-center justify-center gap-2">
          {suggestionChips.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => askNakshatraSaathiOffline(chip, true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#FFD700]/40 bg-[#050A1F]/80 text-xs sm:text-sm font-medium text-[#FFF4CC] hover:bg-[#D4AF37]/20 hover:border-[#FFD700] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {chip}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setShowKeyboard((prev) => !prev)}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showKeyboard
                ? 'border-[#00E5FF]/65 bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'border-[#FFD700]/35 bg-[#050A1F]/80 text-[#F5F2EB]/85 hover:border-[#FFD700]'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            <span>{saathiUi.typeBtn}</span>
          </button>
        </div>

        {showKeyboard && (
          <form onSubmit={handleKeyboardSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={typedInput}
              onChange={(e) => setTypedInput(e.target.value)}
              placeholder={saathiUi.placeholder}
              className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#050A1F]/90 border border-[#FFD700]/45 text-sm sm:text-base text-[#F5F2EB] placeholder:text-[#F5F2EB]/40 focus:outline-none focus:border-[#FFD700]"
            />
            <button
              type="submit"
              disabled={!typedInput.trim()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] font-bold text-sm flex items-center gap-1.5 hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{saathiUi.askBtn}</span>
            </button>
          </form>
        )}

        {errorMsg && (
          <div className="p-3.5 rounded-xl border border-[#FFD700]/65 bg-[#D4AF37]/15 text-sm sm:text-base text-[#FFF3B8] text-center font-medium">
            {errorMsg}
          </div>
        )}

        <audio
          ref={audioRef}
          playsInline
          preload="auto"
          onLoadedMetadata={() => {
            const d = audioRef.current?.duration;
            if (d && Number.isFinite(d)) setAudioDuration(d);
          }}
          onTimeUpdate={() => {
            const c = audioRef.current?.currentTime;
            if (c !== undefined && Number.isFinite(c)) setAudioCurrentTime(c);
          }}
          onEnded={() => {
            setIsSpeaking(false);
            setAudioCurrentTime(audioDuration);
          }}
          onError={() => {
            setIsSpeaking(false);
            setTtsLoading(false);
            setTtsNotice(SAATHI_VOICE_UNAVAILABLE_MSG);
          }}
        />

        {answerPayload && (
          <div className="p-4 sm:p-5 rounded-2xl border border-[#FFD700]/45 bg-[#050A1F]/90 shadow-[0_0_24px_rgba(212,175,55,0.14)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <p className="text-xs sm:text-sm text-[#F5F2EB]/80 min-w-0">
                <span className="text-[#D4AF37] font-semibold">{saathiUi.questionPrefix} </span>
                “{lastQuestion}”
              </p>

              <button
                type="button"
                onClick={handlePlayPauseToggle}
                disabled={ttsLoading}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#FFD700]/55 bg-[#D4AF37]/15 text-[#FFD700] text-xs sm:text-sm font-bold flex items-center gap-1.5 hover:bg-[#D4AF37]/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {ttsLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{saathiUi.loadingVoice}</span>
                  </>
                ) : isSpeaking ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-[#FFD700]" />
                    <span>{saathiUi.pauseBtn}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-[#FFD700]" />
                    <span>{saathiUi.playBtn}</span>
                  </>
                )}
              </button>
            </div>

            {audioUrl && !ttsNotice && (
              <div className="rounded-xl border border-[#FFD700]/25 bg-[#080E24]/85 px-3 py-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={handlePlayPauseToggle}
                  aria-label={isSpeaking ? saathiUi.pauseBtn : saathiUi.playBtn}
                  className="w-8 h-8 rounded-full bg-gradient-to-br from-[#FFD700] to-[#B8860B] text-[#050505] flex items-center justify-center shrink-0 cursor-pointer hover:brightness-110"
                >
                  {isSpeaking ? (
                    <Pause className="w-3.5 h-3.5 fill-[#050505]" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-[#050505] ml-0.5" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={audioDuration > 0 ? audioDuration : 1}
                  step={0.1}
                  value={Math.min(audioCurrentTime, audioDuration > 0 ? audioDuration : 1)}
                  onChange={handleSeek}
                  aria-label="Audio progress"
                  className="flex-1 h-1.5 accent-[#FFD700] cursor-pointer"
                />
                <span className="text-[11px] font-mono-tech text-[#FFD700]/90 tabular-nums shrink-0">
                  {formatSaathiSeconds(audioCurrentTime)} / {formatSaathiSeconds(audioDuration)}
                </span>
              </div>
            )}

            {ttsNotice && (
              <p className="text-xs text-[#FFD700]/85 font-medium">
                {ttsNotice}
              </p>
            )}

            {answerPayload.meter && (
              <div className="rounded-xl border border-[#D4AF37]/35 bg-[#0B1226]/90 px-3.5 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-[#FFF4CC]">{answerPayload.meter.label}</span>
                  <span className="font-mono-tech font-bold text-[#FFD700]">
                    {answerPayload.meter.pct}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#B8860B] via-[#D4AF37] to-[#FFD700] transition-all duration-500"
                    style={{ width: `${answerPayload.meter.pct}%` }}
                  />
                </div>
              </div>
            )}

            <p className="text-lg sm:text-xl font-medium leading-relaxed text-[#FFF9E6]">
              {answerPayload.text}
            </p>
          </div>
        )}
      </div>
    </article>
  );
};
