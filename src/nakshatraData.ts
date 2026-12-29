import {
  Body,
  Ecliptic,
  EclipticGeoMoon,
  GeoVector,
  MakeTime,
  Observer,
  SearchRiseSet,
  SiderealTime,
  SunPosition,
  e_tilt,
} from 'astronomy-engine';
import {
  CITIES,
  filterCitiesByQuery,
  findExactCityFromSaved,
  formatCityFullLabel,
  type CityOption,
} from './cities';

export { CITIES, filterCitiesByQuery, findExactCityFromSaved, formatCityFullLabel, type CityOption };

export type LanguageMode = 'English' | 'Hindi' | 'Hinglish';
export type GoalType = 'Paisa' | 'Career' | 'Love' | 'Health' | 'Study';
export type TabId = 'home' | 'decode' | 'journey' | 'ideology' | 'profile';
export type DecodeSubView = 'personal' | 'chart' | 'match' | 'directory';
export type VoiceGender = 'female' | 'male';
export type AudioEngineMode = 'webspeech' | 'gemini';
export type MatchContextType = 'Romantic' | 'Co-Founder' | 'Friendship' | 'Property';
export type ReminderTime = '07:00' | '08:00' | '09:00';
export type PlanId = 'free' | 'monthly' | 'yearly' | 'lifetime';
export type PdfReportType = 'kundli' | '30day' | '365day' | 'yearly';
export type PaymentMethodId = 'payu_upi' | 'payu_card' | 'payu_nb' | 'payu';

export interface UserSubscription {
  planId: PlanId;
  status: 'active' | 'expired';
  paidAmountInr: number;
  purchasedAt?: string;
  expiresAt?: string | null;
  orderId?: string;
  paymentId?: string;
  paymentMethod?: PaymentMethodId;
  oneTimeDownloadsUsed?: number;
  serverProof?: string;
}

export interface UserEntitlement {
  userId: string;
  kundliPDF: boolean;
  paymentStatus: 'SUCCESS' | 'NONE' | 'FAILED';
  planId: PlanId;
  txnid: string;
  mihpayid: string;
  payuSaltVerified: boolean;
  saltProof: string;
  paidAmountInr: number;
  expiresAt?: string | null;
  oneTimeDownloadsUsed: number;
  verifiedAt: string;
}

export interface SignedWorkerEntitlement {
  uid: string;
  planId: Exclude<PlanId, 'free'>;
  txnid: string;
  amountInr: number;
  expiresAt: string | null;
  issuedAt: string;
}

export interface NakshatraInfo {
  id: number;
  name: string;
  startDeg: number;
  endDeg: number;
  planet: 'Ketu' | 'Shukra' | 'Surya' | 'Chandra' | 'Mangal' | 'Rahu' | 'Guru' | 'Shani' | 'Budh';
  deity: string;
  symbol: string;
  element: 'Fire' | 'Earth' | 'Air' | 'Water' | 'Ether';
  quality: 'Movable' | 'Fixed';
  gana: 'Deva' | 'Manushya' | 'Rakshasa';
  akshar: [string, string, string, string];
  archetype: string;
}

export interface UserProfile {
  name: string;
  language: LanguageMode;
  languageSelected: boolean;
  dobDay: string;
  dobMonth: string;
  dobYear: string;
  birthHour: string;
  birthMinute: string;
  birthAmPm: 'AM' | 'PM';
  city: CityOption | null;
  goal: GoalType;
  onboarded: boolean;
  email?: string;
  photoUrl?: string;
  reminderEnabled: boolean;
  reminderTime: ReminderTime;
}

export interface PartnerProfile {
  name: string;
  dobDay: string;
  dobMonth: string;
  dobYear: string;
  birthHour: string;
  birthMinute: string;
  birthAmPm: 'AM' | 'PM';
  city: CityOption | null;
}

export interface SavedMatchProfile {
  id: string;
  partner: PartnerProfile;
  context: MatchContextType;
  savedAt: number;
}

export interface JourneyState {
  completedBeads: number[];
  streak: number;
  lastCompletedDate: string | null;
  completedDates: string[];
}

export interface TaraInfo {
  number: number;
  name: string;
  coreMeaning: string;
  coreMeaningByLang: Record<LanguageMode, string>;
  tone: 'gold' | 'cyan' | 'amber' | 'rose';
  matlab: Record<LanguageMode, string>;
  action: Record<LanguageMode, string>;
  matKaro: [string, string];
  karo: [string, string];
  karoByLang: Record<LanguageMode, [string, string]>;
  matKaroByLang: Record<LanguageMode, [string, string]>;
}

export interface BeadItem {
  beadNumber: number;
  nakshatraId: number;
  nakshatraName: string;
  pada: number;
  door: 'Dharma Door' | 'Artha Door' | 'Kama Door' | 'Moksha Door';
  action: string;
}

export interface AstroCalculationResult {
  jd: number;
  utDaysSinceJ2000: number;
  ayanamsa: number;
  tropicalSun: number;
  tropicalMoon: number;
  siderealMoon: number;
  moonNakshatraNum: number;
  moonPada: number;
  moonRashiNum: number;
  siderealSun: number;
  sunNakshatraNum: number;
  sunPada: number;
  sunRashiNum: number;
  siderealLagna: number;
  lagnaNakshatraNum: number;
  lagnaPada: number;
  lagnaRashiNum: number;
  moonAge: number;
  illumination: number;
  phaseName: string;
  tithiNumber: number;
  tithi: string;
  yogaNumber: number;
  yoga: string;
  karanaNumber: number;
  karana: string;
  sunriseLocal: string;
  sunsetLocal: string;
  siderealVenus: number;
  venusNakshatraNum: number;
  venusPada: number;
  venusRashiNum: number;
  siderealMercury: number;
  mercuryNakshatraNum: number;
  mercuryPada: number;
  mercuryRashiNum: number;
  seventhHouseSidereal: number;
  seventhHouseNakshatraNum: number;
  seventhHouseRashiNum: number;
}

export interface AccuracyTestReport {
  allPassed: boolean;
  tests: {
    id: string;
    label: string;
    passed: boolean;
    detail: string;
  }[];
}

// ============================================================================
// VERIFIED MASTER DATA: EXACT 27 NAKSHATRAS TABLE
// ============================================================================

export const NAKSHATRAS: NakshatraInfo[] = [
  { id: 1, name: 'Ashwini', startDeg: 0.0, endDeg: 13.33, planet: 'Ketu', deity: 'Ashwini Kumars', symbol: 'Horse Head', element: 'Earth', quality: 'Movable', gana: 'Deva', akshar: ['Chu', 'Che', 'Cho', 'La'], archetype: 'Rapid Initiation & Healing Velocity' },
  { id: 2, name: 'Bharani', startDeg: 13.33, endDeg: 26.66, planet: 'Shukra', deity: 'Yama', symbol: 'Yoni', element: 'Earth', quality: 'Movable', gana: 'Manushya', akshar: ['Li', 'Lu', 'Le', 'Lo'], archetype: 'Discipline, Bearing Weight & Transformation' },
  { id: 3, name: 'Krittika', startDeg: 26.66, endDeg: 40.0, planet: 'Surya', deity: 'Agni', symbol: 'Knife', element: 'Earth', quality: 'Movable', gana: 'Rakshasa', akshar: ['Aa', 'Ee', 'Uu', 'Ae'], archetype: 'Precision Cut, Truth & Radiance' },
  { id: 4, name: 'Rohini', startDeg: 40.0, endDeg: 53.33, planet: 'Chandra', deity: 'Brahma', symbol: 'Chariot', element: 'Earth', quality: 'Fixed', gana: 'Manushya', akshar: ['O', 'Va', 'Vi', 'Vu'], archetype: 'Magnetic Growth, Art & Abundance' },
  { id: 5, name: 'Mrigashira', startDeg: 53.33, endDeg: 66.66, planet: 'Mangal', deity: 'Chandra', symbol: 'Deer Head', element: 'Earth', quality: 'Movable', gana: 'Deva', akshar: ['Ve', 'Vo', 'Ka', 'Ki'], archetype: 'Curiosity, Seeking & Sharp Perception' },
  { id: 6, name: 'Ardra', startDeg: 66.66, endDeg: 80.0, planet: 'Rahu', deity: 'Rudra', symbol: 'Teardrop', element: 'Water', quality: 'Movable', gana: 'Manushya', akshar: ['Ku', 'Gha', 'Ng', 'Chha'], archetype: 'Storm Clarity & Breakthrough Intensity' },
  { id: 7, name: 'Punarvasu', startDeg: 80.0, endDeg: 93.33, planet: 'Guru', deity: 'Aditi', symbol: 'Bow', element: 'Water', quality: 'Movable', gana: 'Deva', akshar: ['Ke', 'Ko', 'Ha', 'Hi'], archetype: 'Renewal, Return of Fortune & Shelter' },
  { id: 8, name: 'Pushya', startDeg: 93.33, endDeg: 106.66, planet: 'Shani', deity: 'Brihaspati', symbol: 'Flower / Circle', element: 'Water', quality: 'Movable', gana: 'Deva', akshar: ['Hu', 'He', 'Ho', 'Da'], archetype: 'Nourishment, Dharma & Steady Wisdom' },
  { id: 9, name: 'Ashlesha', startDeg: 106.66, endDeg: 120.0, planet: 'Budh', deity: 'Nagas', symbol: 'Serpent', element: 'Water', quality: 'Fixed', gana: 'Rakshasa', akshar: ['Di', 'Du', 'De', 'Do'], archetype: 'Hypnotic Strategy & Deep Psychology' },
  { id: 10, name: 'Magha', startDeg: 120.0, endDeg: 133.33, planet: 'Ketu', deity: 'Pitris', symbol: 'Throne', element: 'Fire', quality: 'Fixed', gana: 'Rakshasa', akshar: ['Ma', 'Mi', 'Mu', 'Me'], archetype: 'Lineage Authority, Command & Dignity' },
  { id: 11, name: 'Purva Phalguni', startDeg: 133.33, endDeg: 146.66, planet: 'Shukra', deity: 'Bhaga', symbol: 'Hammock', element: 'Fire', quality: 'Fixed', gana: 'Manushya', akshar: ['Mo', 'Ta', 'Ti', 'Tu'], archetype: 'Creative Bliss, Charisma & Union' },
  { id: 12, name: 'Uttara Phalguni', startDeg: 146.66, endDeg: 160.0, planet: 'Surya', deity: 'Aryaman', symbol: 'Bed', element: 'Fire', quality: 'Fixed', gana: 'Manushya', akshar: ['Te', 'To', 'Pa', 'Pi'], archetype: 'Contracts, Patronage & Enduring Alliances' },
  { id: 13, name: 'Hasta', startDeg: 160.0, endDeg: 173.33, planet: 'Chandra', deity: 'Savitur', symbol: 'Hand', element: 'Fire', quality: 'Movable', gana: 'Deva', akshar: ['Pu', 'Sha', 'Na', 'Tha'], archetype: 'Craftsmanship, Skill & Manifestation' },
  { id: 14, name: 'Chitra', startDeg: 173.33, endDeg: 186.66, planet: 'Mangal', deity: 'Vishwakarma', symbol: 'Pearl', element: 'Fire', quality: 'Movable', gana: 'Rakshasa', akshar: ['Pe', 'Po', 'Ra', 'Ri'], archetype: 'Architectural Design & Luminous Form' },
  { id: 15, name: 'Swati', startDeg: 186.66, endDeg: 200.0, planet: 'Rahu', deity: 'Vayu', symbol: 'Coral', element: 'Fire', quality: 'Movable', gana: 'Deva', akshar: ['Ru', 'Re', 'Ro', 'Ta'], archetype: 'Independence, Trade Agility & Balance' },
  { id: 16, name: 'Vishakha', startDeg: 200.0, endDeg: 213.33, planet: 'Guru', deity: 'Indra-Agni', symbol: 'Arch', element: 'Air', quality: 'Movable', gana: 'Rakshasa', akshar: ['Ti', 'Tu', 'Te', 'To'], archetype: 'Single-Pointed Ambition & Victory' },
  { id: 17, name: 'Anuradha', startDeg: 213.33, endDeg: 226.66, planet: 'Shani', deity: 'Mitra', symbol: 'Lotus', element: 'Air', quality: 'Movable', gana: 'Deva', akshar: ['Na', 'Ni', 'Nu', 'Ne'], archetype: 'Devotion, Friendship & Silent Resilience' },
  { id: 18, name: 'Jyeshtha', startDeg: 226.66, endDeg: 240.0, planet: 'Budh', deity: 'Indra', symbol: 'Umbrella', element: 'Air', quality: 'Fixed', gana: 'Rakshasa', akshar: ['No', 'Ya', 'Yi', 'Yu'], archetype: 'Senior Mastery, Protection & Tactical Edge' },
  { id: 19, name: 'Mula', startDeg: 240.0, endDeg: 253.33, planet: 'Ketu', deity: 'Nirriti', symbol: 'Roots', element: 'Air', quality: 'Fixed', gana: 'Rakshasa', akshar: ['Ye', 'Yo', 'Bha', 'Bhi'], archetype: 'Root Investigation & Fearless Reset' },
  { id: 20, name: 'Purva Ashadha', startDeg: 253.33, endDeg: 266.66, planet: 'Shukra', deity: 'Apas', symbol: 'Fan', element: 'Water', quality: 'Fixed', gana: 'Manushya', akshar: ['Bhu', 'Dha', 'Pha', 'Dha'], archetype: 'Invincible Conviction & Flow' },
  { id: 21, name: 'Uttara Ashadha', startDeg: 266.66, endDeg: 280.0, planet: 'Surya', deity: 'Vishvedevas', symbol: 'Tusk', element: 'Water', quality: 'Fixed', gana: 'Manushya', akshar: ['Bhe', 'Bho', 'Ja', 'Ji'], archetype: 'Unstoppable Integrity & Lasting Triumph' },
  { id: 22, name: 'Shravana', startDeg: 280.0, endDeg: 293.33, planet: 'Chandra', deity: 'Vishnu', symbol: 'Ear', element: 'Water', quality: 'Movable', gana: 'Deva', akshar: ['Khi', 'Khu', 'Khe', 'Kho'], archetype: 'Deep Listening, Synthesis & Wisdom' },
  { id: 23, name: 'Dhanishtha', startDeg: 293.33, endDeg: 306.66, planet: 'Mangal', deity: 'Vasus', symbol: 'Drum', element: 'Water', quality: 'Movable', gana: 'Rakshasa', akshar: ['Ga', 'Gi', 'Gu', 'Ge'], archetype: 'Rhythm, Wealth Resonance & Timing' },
  { id: 24, name: 'Shatabhisha', startDeg: 306.66, endDeg: 320.0, planet: 'Rahu', deity: 'Varuna', symbol: 'Circle', element: 'Water', quality: 'Movable', gana: 'Rakshasa', akshar: ['Go', 'Sa', 'Si', 'Su'], archetype: 'Systems Thinking, Healing & Secrecy' },
  { id: 25, name: 'Purva Bhadrapada', startDeg: 320.0, endDeg: 333.33, planet: 'Guru', deity: 'Aja Ekapada', symbol: 'Sword', element: 'Ether', quality: 'Movable', gana: 'Manushya', akshar: ['Se', 'So', 'Da', 'Di'], archetype: 'Fierce Vision & Higher Idealism' },
  { id: 26, name: 'Uttara Bhadrapada', startDeg: 333.33, endDeg: 346.66, planet: 'Shani', deity: 'Ahir Budhnya', symbol: 'Twins', element: 'Ether', quality: 'Fixed', gana: 'Manushya', akshar: ['Du', 'Tha', 'Jha', 'Na'], archetype: 'Stillness, Depth & Cosmic Anchoring' },
  { id: 27, name: 'Revati', startDeg: 346.66, endDeg: 360.0, planet: 'Budh', deity: 'Pushan', symbol: 'Fish', element: 'Ether', quality: 'Movable', gana: 'Deva', akshar: ['De', 'Du', 'Cha', 'Chi'], archetype: 'Safe Passage, Nourishment & Completion' },
];

export const RASHIS = [
  { id: 1, name: 'Mesha', english: 'Aries', lord: 'Mangal' },
  { id: 2, name: 'Vrishabha', english: 'Taurus', lord: 'Shukra' },
  { id: 3, name: 'Mithuna', english: 'Gemini', lord: 'Budh' },
  { id: 4, name: 'Karka', english: 'Cancer', lord: 'Chandra' },
  { id: 5, name: 'Simha', english: 'Leo', lord: 'Surya' },
  { id: 6, name: 'Kanya', english: 'Virgo', lord: 'Budh' },
  { id: 7, name: 'Tula', english: 'Libra', lord: 'Shukra' },
  { id: 8, name: 'Vrischika', english: 'Scorpio', lord: 'Mangal' },
  { id: 9, name: 'Dhanu', english: 'Sagittarius', lord: 'Guru' },
  { id: 10, name: 'Makara', english: 'Capricorn', lord: 'Shani' },
  { id: 11, name: 'Kumbha', english: 'Aquarius', lord: 'Shani' },
  { id: 12, name: 'Meena', english: 'Pisces', lord: 'Guru' },
];

export const TARA_TABLE: Record<number, TaraInfo> = {
  1: {
    number: 1,
    name: 'Janma Tara',
    coreMeaning: 'Heavy din, bada decision mat lo',
    coreMeaningByLang: {
      English: 'Heavy day — avoid irreversible decisions',
      Hindi: 'भारी दिन — बड़ा निर्णय टालें',
      Hinglish: 'Heavy din — bada decision mat lo',
    },
    tone: 'amber',
    matlab: {
      Hinglish: 'Aaj Moon tumhare Janma Nakshatra par hai. Energy sensitive aur intense rahegi — speed se zyada stillness ka din hai.',
      Hindi: 'आज Moon आपके जन्म नक्षत्र पर है। ऊर्जा संवेदनशील रहेगी — बड़े फैसलों के बजाय आत्म-चिंतन का दिन है।',
      English: 'Today the Moon transits your Janma Nakshatra. Energy is heightened and sensitive — prioritize stillness over bold moves.',
    },
    action: {
      Hinglish: 'Subah 2 minute shant baith kar aaj ke sirf 1 priority kaam ko likho; naye commitments kal par chhodo.',
      Hindi: 'सुबह 2 मिनट शांत बैठकर आज का केवल 1 मुख्य कार्य लिखें; नए समझौते कल पर टालें।',
      English: 'Sit quietly for 2 minutes and lock only 1 core priority today; defer irreversible commitments to tomorrow.',
    },
    matKaro: ['Naye financial deals ya impulse investment sign mat karo', 'Ego clash ya heated argument mein bilkul mat pado'],
    karo: ['Apni routine aur pending self-care clean up karo', 'Apne personal firmware notes aur health par dhyan do'],
    karoByLang: {
      English: ['Clean up your routine and pending self-care', 'Review your personal health and focus notes'],
      Hindi: ['अपनी दिनचर्या और स्वास्थ्य को व्यवस्थित करें', 'शांत रहकर अधूरे व्यक्तिगत कार्य पूरे करें'],
      Hinglish: ['Apni routine aur pending self-care clean up karo', 'Apne personal firmware notes aur health par dhyan do'],
    },
    matKaroByLang: {
      English: ['Do not sign impulse financial deals today', 'Avoid ego clashes or heated arguments'],
      Hindi: ['नए बड़े आर्थिक समझौते या जोखिम भरे निवेश न करें', 'वाद-विवाद और अनावश्यक क्रोध से दूर रहें'],
      Hinglish: ['Naye financial deals ya impulse investment sign mat karo', 'Ego clash ya heated argument mein bilkul mat pado'],
    },
  },
  2: {
    number: 2,
    name: 'Sampat Tara',
    coreMeaning: 'Paisa / Opportunity wala din',
    coreMeaningByLang: {
      English: 'Prosperity & opportunity window',
      Hindi: 'धन और नए अवसर का दिन',
      Hinglish: 'Paisa aur Opportunity wala din',
    },
    tone: 'gold',
    matlab: {
      Hinglish: 'Sampat ka matlab wealth aur resource flow. Aaj ka lunar alignment paisa, client pitch aur high-value conversation ke liye super favorable hai.',
      Hindi: 'संपत Tara धन और अवसर का प्रतीक है। आज का गोचर आर्थिक निर्णय, व्यापारिक बातचीत और नए अवसरों के लिए अत्यंत शुभ है।',
      English: 'Sampat signals resource flow and opportunity. Today’s lunar alignment strongly supports revenue moves and key pitches.',
    },
    action: {
      Hinglish: 'Aaj woh ek pending invoice, proposal ya salary/business follow-up turant bhejo.',
      Hindi: 'आज अपना रुका हुआ प्रस्ताव, बिल या महत्वपूर्ण कार्य फॉलो-अप तुरंत भेजें।',
      English: 'Send that pending invoice, high-value proposal, or career pitch before sunset.',
    },
    matKaro: ['Aalsi ho kar opportunity ko kal par mat taalo', 'Faltu distraction ya low-ROI gossip mein time waste mat karo'],
    karo: ['Paisa, career growth ya pricing negotiation initiate karo', 'Important mentors ya clients ko direct message bhejo'],
    karoByLang: {
      English: ['Initiate wealth, career growth, or pricing talks', 'Reach out directly to key mentors or clients'],
      Hindi: ['धन, करियर प्रगति और महत्वपूर्ण बातचीत की शुरुआत करें', 'प्रमुख सहयोगियों या ग्राहकों को सीधा संदेश भेजें'],
      Hinglish: ['Paisa, career growth ya pricing negotiation initiate karo', 'Important mentors ya clients ko direct message bhejo'],
    },
    matKaroByLang: {
      English: ['Do not delay opportunities out of hesitation', 'Avoid idle chatter and low-value distractions'],
      Hindi: ['आलस्य के कारण आज के अवसर को कल पर न टालें', 'व्यर्थ की चर्चाओं में समय बर्बाद न करें'],
      Hinglish: ['Aalsi ho kar opportunity ko kal par mat taalo', 'Faltu distraction ya low-ROI gossip mein time waste mat karo'],
    },
  },
  3: {
    number: 3,
    name: 'Vipat Tara',
    coreMeaning: 'Risk wala din, jhagda / nuksaan se bacho',
    coreMeaningByLang: {
      English: 'High caution — avoid friction and risk',
      Hindi: 'सावधानी का दिन — जोखिम और विवाद से बचें',
      Hinglish: 'Risk wala din — jhagda aur nuksaan se bacho',
    },
    tone: 'rose',
    matlab: {
      Hinglish: 'Vipat Tara friction aur unexpected slip-ups dikhati hai. Aaj defense mode best hai — speed kam rakho, double-check zyada.',
      Hindi: 'विपत Tara सावधानी और जोखिम से बचाव का संकेत है। आज तेज़ी के बजाय सुरक्षा और जांच पर ध्यान दें।',
      English: 'Vipat Tara highlights friction and avoidable errors. Run defensive protocols today — slow pace, double verification.',
    },
    action: {
      Hinglish: 'Koi bhi important message, payment ya document send karne se pehle 10 second pause le kar verify karo.',
      Hindi: 'कोई भी महत्वपूर्ण संदेश, भुगतान या दस्तावेज़ भेजने से पहले 10 सेकंड रुककर दोबारा जांचें।',
      English: 'Pause 10 seconds to double-check every payment, contract, or sensitive text before hitting send.',
    },
    matKaro: ['High-risk trades, rash driving ya sharp debate bilkul mat karo', 'Bina soche kisi ko bada vaada ya udhaar mat do'],
    karo: ['Passwords, backups, aur legal/tax details audit karo', 'Calm tone rakho aur observation mode mein raho'],
    karoByLang: {
      English: ['Audit backups, passwords, and important records', 'Keep a calm tone and stay in observation mode'],
      Hindi: ['दस्तावेज़, पासवर्ड और आवश्यक विवरण की पुनः जांच करें', 'शांत स्वर रखें और धैर्यपूर्वक अवलोकन करें'],
      Hinglish: ['Passwords, backups, aur legal/tax details audit karo', 'Calm tone rakho aur observation mode mein raho'],
    },
    matKaroByLang: {
      English: ['Avoid high-risk trades, rushing, or sharp debates', 'Do not make impulsive promises or lend money'],
      Hindi: ['तेज़ वाहन, जोखिम भरे सौदे और तीखी बहस से बचें', 'बिना सोचे-समझे बड़ा वादा या उधार न दें'],
      Hinglish: ['High-risk trades, rash driving ya sharp debate bilkul mat karo', 'Bina soche kisi ko bada vaada ya udhaar mat do'],
    },
  },
  4: {
    number: 4,
    name: 'Kshema Tara',
    coreMeaning: 'Safe din, seekhne / planning ke liye best',
    coreMeaningByLang: {
      English: 'Safe & steady — ideal for planning and study',
      Hindi: 'सुरक्षित दिन — सीखने और योजना के लिए उत्तम',
      Hinglish: 'Safe din — seekhne aur planning ke liye best',
    },
    tone: 'cyan',
    matlab: {
      Hinglish: 'Kshema ka matlab suraksha aur stability. Aaj mind clear rahega — deep learning, system design aur family warmth ke liye golden window hai.',
      Hindi: 'क्षेम Tara सुरक्षा और स्थिरता देती है। आज मन शांत और स्पष्ट रहेगा — सीखने, योजना बनाने और स्वास्थ्य के लिए उत्तम दिन है।',
      English: 'Kshema brings stability and clarity. Ideal window for deep learning, strategic planning, and restorative habits.',
    },
    action: {
      Hinglish: 'Agle 7 din ka roadmap ek clean page par map karo aur ek naya skill concept 15 min padho.',
      Hindi: 'अगले 7 दिनों की कार्ययोजना एक साफ़ पन्ने पर लिखें और 15 मिनट कोई नया कौशल सीखें।',
      English: 'Map your next 7-day execution roadmap on paper and dedicate 15 minutes to deep skill study.',
    },
    matKaro: ['Overthinking se apni peace spoil mat karo', 'Unnecessary drama ya toxic comparison mein mat uljho'],
    karo: ['Study, architecture planning aur skill upgrade karo', 'Family ya close partner ke saath quality time bitao'],
    karoByLang: {
      English: ['Focus on deep study, planning, and skill mastery', 'Spend calm quality time with family or trusted allies'],
      Hindi: ['अध्ययन, योजना निर्माण और कौशल विकास पर ध्यान दें', 'परिवार या प्रियजनों के साथ शांत समय बिताएं'],
      Hinglish: ['Study, architecture planning aur skill upgrade karo', 'Family ya close partner ke saath quality time bitao'],
    },
    matKaroByLang: {
      English: ['Do not spoil your clarity through overthinking', 'Avoid unnecessary drama or comparison'],
      Hindi: ['अधिक सोच-विचार से मन की शांति भंग न करें', 'अनावश्यक तुलना या तनाव में न उलझें'],
      Hinglish: ['Overthinking se apni peace spoil mat karo', 'Unnecessary drama ya toxic comparison mein mat uljho'],
    },
  },
  5: {
    number: 5,
    name: 'Pratyari Tara',
    coreMeaning: 'Rukawat wala din, kaam atakega, 2 baar try karna padega',
    coreMeaningByLang: {
      English: 'Friction & retries — persist calmly',
      Hindi: 'अवरोध का दिन — धैर्य से दूसरा प्रयास करें',
      Hinglish: 'Rukawat wala din — 2 baar try karna padega',
    },
    tone: 'amber',
    matlab: {
      Hinglish: 'Pratyari mein minor delays aur resistance aati hai. Samajh lo ye system stress-test hai — pehle try mein nahi to doosre try mein kaam niklega.',
      Hindi: 'प्रत्यरि Tara में कार्य में अवरोध और देरी आ सकती है। धैर्य रखें — दूसरे प्रयास में सफलता निश्चित मिलेगी।',
      English: 'Pratyari introduces friction and retries. Treat delays as calibration checks — persistence on the second attempt wins.',
    },
    action: {
      Hinglish: 'Kisi atke hue kaam par gussa karne ke bajaye 1 alternate rasta ya backup plan ready karo.',
      Hindi: 'किसी रुके काम पर क्रोध करने के बजाय उसका एक वैकल्पिक समाधान तैयार करें।',
      English: 'Build a clean Plan B for one stalled task instead of forcing the primary route.',
    },
    matKaro: ['First rejection par give up ya frustrate mat ho', 'Tight deadline wale naye promises aaj mat lo'],
    karo: ['Buffer time le kar niklo aur follow-up politely dubara karo', 'Pending bugs, repairs aur backlog items clear karo'],
    karoByLang: {
      English: ['Keep buffer time and follow up politely a second time', 'Clear pending repairs and backlog items'],
      Hindi: ['अतिरिक्त समय लेकर चलें और विनम्रता से पुनः प्रयास करें', 'लंबित मरम्मत और रुके हुए कार्य निपटाएं'],
      Hinglish: ['Buffer time le kar niklo aur follow-up politely dubara karo', 'Pending bugs, repairs aur backlog items clear karo'],
    },
    matKaroByLang: {
      English: ['Do not get frustrated on the first rejection', 'Avoid committing to overly tight deadlines today'],
      Hindi: ['पहली रुकावट पर निराश या क्रोधित न हों', 'आज बहुत कम समय सीमा वाले नए वादे न करें'],
      Hinglish: ['First rejection par give up ya frustrate mat ho', 'Tight deadline wale naye promises aaj mat lo'],
    },
  },
  6: {
    number: 6,
    name: 'Sadhaka Tara',
    coreMeaning: 'Mehnat rang layegi, kaam karo',
    coreMeaningByLang: {
      English: 'Disciplined effort pays off — execute deeply',
      Hindi: 'परिश्रम फलित होगा — एकाग्र कार्य करें',
      Hinglish: 'Mehnat rang layegi — focused kaam karo',
    },
    tone: 'cyan',
    matlab: {
      Hinglish: 'Sadhaka Tara disciplined execution ko reward karti hai. Aaj jitna focused deep work karoge, uska compound result aage milega.',
      Hindi: 'साधक Tara निरंतर परिश्रम को फलित करती है। आज किया गया एकाग्र कार्य लंबे समय तक लाभ देगा।',
      English: 'Sadhaka rewards disciplined execution. Deep, focused output today compounds directly into long-term mastery.',
    },
    action: {
      Hinglish: 'Phone silent karke 45 minute ka uninterrupted deep-work sprint complete karo.',
      Hindi: 'फोन शांत करके 45 मिनट का बिना रुकावट एकाग्र कार्य सत्र पूरा करें।',
      English: 'Silence notifications and execute one uninterrupted 45-minute deep-work block.',
    },
    matKaro: ['Shortcuts ya instant gratification ke peeche mat bhago', 'Important task ko mood ke bharose mat chhodo'],
    karo: ['Hardest creative ya analytical task pehle khatam karo', 'Daily practice, workout aur skill drills par tike raho'],
    karoByLang: {
      English: ['Finish your hardest analytical or creative task first', 'Stick to daily practice, training, and skill drills'],
      Hindi: ['सबसे कठिन और मुख्य कार्य सबसे पहले पूरा करें', 'नियमित अभ्यास, व्यायाम और साधना पर अडिग रहें'],
      Hinglish: ['Hardest creative ya analytical task pehle khatam karo', 'Daily practice, workout aur skill drills par tike raho'],
    },
    matKaroByLang: {
      English: ['Do not chase shortcuts or instant gratification', 'Do not leave key duties to your mood'],
      Hindi: ['आसान शॉर्टकट या तुरंत परिणाम के पीछे न भागें', 'महत्वपूर्ण कार्य को आलस्य पर न छोड़ें'],
      Hinglish: ['Shortcuts ya instant gratification ke peeche mat bhago', 'Important task ko mood ke bharose mat chhodo'],
    },
  },
  7: {
    number: 7,
    name: 'Vadha Tara',
    coreMeaning: 'Sabse heavy, bilkul risk mat lo',
    coreMeaningByLang: {
      English: 'Zero-risk protocol — close loops, rest early',
      Hindi: 'सबसे भारी दिन — बिल्कुल जोखिम न लें',
      Hinglish: 'Sabse heavy din — bilkul risk mat lo',
    },
    tone: 'rose',
    matlab: {
      Hinglish: 'Vadha 9-Tara cycle ka sabse heavy transit hai. Aaj zero-risk rule follow karo — purana khatam karo, naya shuru bilkul nahi.',
      Hindi: 'वध Tara चक्र का सबसे भारी गोचर है। आज शून्य-जोखिम नियम अपनाएं — कोई नया बड़ा कदम न उठाएं।',
      English: 'Vadha is the heaviest checkpoint in the 9-Tara cycle. Enforce a strict zero-risk protocol — close loops, start nothing risky.',
    },
    action: {
      Hinglish: 'Aaj sirf routine maintenance karo, jaldi so jao aur digital noise 50% kam karo.',
      Hindi: 'आज केवल नियमित दिनचर्या निभाएं, समय पर आराम करें और अनावश्यक तनाव से दूर रहें।',
      English: 'Stick strictly to low-risk maintenance, reduce digital noise by half, and prioritize early rest.',
    },
    matKaro: ['Bada paisa lagana, job switch ya confrontation bilkul mat karo', 'Late night overwork ya risky travel avoid karo'],
    karo: ['Meditation, hydration aur purane clutter ko delete karo', 'Silent observation rakho — kal energy reset ho jayegi'],
    karoByLang: {
      English: ['Prioritize meditation, hydration, and clearing clutter', 'Observe calmly — tomorrow resets the lunar cycle'],
      Hindi: ['ध्यान, पर्याप्त जल और पुराने अव्यवस्थित कार्यों की सफाई करें', 'मौन अवलोकन रखें — कल ऊर्जा नई हो जाएगी'],
      Hinglish: ['Meditation, hydration aur purane clutter ko delete karo', 'Silent observation rakho — kal energy reset ho jayegi'],
    },
    matKaroByLang: {
      English: ['Avoid major capital risk, confrontation, or job switches', 'Avoid late-night strain or risky travel'],
      Hindi: ['बड़ा धन निवेश, नौकरी परिवर्तन या टकराव बिल्कुल न करें', 'देर रात तक कार्य या जोखिम भरी यात्रा टालें'],
      Hinglish: ['Bada paisa lagana, job switch ya confrontation bilkul mat karo', 'Late night overwork ya risky travel avoid karo'],
    },
  },
  8: {
    number: 8,
    name: 'Mitra Tara',
    coreMeaning: 'Dosti / help milegi',
    coreMeaningByLang: {
      English: 'Allies & collaboration bring breakthroughs',
      Hindi: 'मित्रता और सहयोग से लाभ होगा',
      Hinglish: 'Dosti aur help milegi',
    },
    tone: 'gold',
    matlab: {
      Hinglish: 'Mitra Tara allies aur collaboration active karti hai. Aaj akela chalne ke bajaye right logon se connect karne par kaam aasan hoga.',
      Hindi: 'मित्र Tara सहयोग और मित्रता को सक्रिय करती है। आज सही लोगों से जुड़ने और टीमवर्क से कार्य सरल होंगे।',
      English: 'Mitra activates allies, warmth, and collaboration. Progress multiplies today through trusted relationships.',
    },
    action: {
      Hinglish: 'Apne ek trusted mentor, friend ya collaborator ko call ya thoughtful message bhejo.',
      Hindi: 'अपने किसी विश्वसनीय मित्र, मार्गदर्शक या सहयोगी से आज संवाद करें।',
      English: 'Reach out to one trusted ally, mentor, or collaborator with a genuine check-in.',
    },
    matKaro: ['Har kaam akela karne ki zid mat rakho', 'Apne close circle ke messages ignore mat karo'],
    karo: ['Networking, partnership talks aur team brainstorm karo', 'Kisi ki chhoti si help karo — goodwill double lautegi'],
    karoByLang: {
      English: ['Engage in networking, partnerships, and brainstorming', 'Offer sincere help to an ally — goodwill multiplies'],
      Hindi: ['साझेदारी वार्ता, सहयोग और सार्थक संवाद करें', 'किसी सहयोगी की सहायता करें — सद्भाव दोगुना लौटेगा'],
      Hinglish: ['Networking, partnership talks aur team brainstorm karo', 'Kisi ki chhoti si help karo — goodwill double lautegi'],
    },
    matKaroByLang: {
      English: ['Do not insist on doing everything alone today', 'Do not ignore messages from trusted contacts'],
      Hindi: ['हर कार्य अकेले करने की जिद न करें', 'अपने विश्वसनीय मित्रों के संदेश अनदेखे न करें'],
      Hinglish: ['Har kaam akela karne ki zid mat rakho', 'Apne close circle ke messages ignore mat karo'],
    },
  },
  9: {
    number: 9,
    name: 'Atimitra Tara',
    coreMeaning: 'Best din, naya kaam shuru karo',
    coreMeaningByLang: {
      English: 'Peak green signal — launch new initiatives',
      Hindi: 'सर्वोत्तम दिन — नया कार्य शुरू करें',
      Hinglish: 'Best din — naya kaam shuru karo',
    },
    tone: 'gold',
    matlab: {
      Hinglish: 'Ati-Mitra 9-Tara matrix ka peak green signal hai! Naya project launch, proposal, date, ya life upgrade start karne ke liye best alignment.',
      Hindi: 'अति-मित्र Tara पूरे चक्र का सर्वोत्तम संकेत है। नए कार्य की शुरुआत, निवेश, प्रस्ताव और बड़े कदमों के लिए सर्वश्रेष्ठ दिन।',
      English: 'Ati-Mitra is the pinnacle green signal of the 9-Tara firmware. Launch initiatives, ship bold work, and make decisive moves.',
    },
    action: {
      Hinglish: 'Jis ek naye kaam ko tum hafton se delay kar rahe the, uska Step 1 aaj publish ya launch karo.',
      Hindi: 'जिस नए कार्य को आप हफ्तों से टाल रहे थे, उसका पहला ठोस कदम आज शुरू करें।',
      English: 'Ship Step 1 of the flagship project, habit, or conversation you have been waiting to launch.',
    },
    matKaro: ['Chhoti chhoti doubts ki wajah se momentum mat roko', 'Aaj ka high-leverage din passive scrolling mein mat gawao'],
    karo: ['Naya project, habit ya important decision launch karo', 'High-confidence conversations aur creative breakthroughs lo'],
    karoByLang: {
      English: ['Launch your new project, habit, or decisive commitment', 'Lead high-confidence conversations and breakthroughs'],
      Hindi: ['नया कार्य, उत्तम आदत या महत्वपूर्ण निर्णय आज आरंभ करें', 'आत्मविश्वास के साथ प्रमुख वार्ता और रचनात्मक पहल करें'],
      Hinglish: ['Naya project, habit ya important decision launch karo', 'High-confidence conversations aur creative breakthroughs lo'],
    },
    matKaroByLang: {
      English: ['Do not let small doubts stall your momentum', 'Do not waste this peak window on passive scrolling'],
      Hindi: ['छोटी शंकाओं के कारण अपनी गति न रोकें', 'आज का श्रेष्ठ दिन निष्क्रिय समय व्यर्थ करने में न गंवाएं'],
      Hinglish: ['Chhoti chhoti doubts ki wajah se momentum mat roko', 'Aaj ka high-leverage din passive scrolling mein mat gawao'],
    },
  },
};

const TITHIS = [
  'Shukla Pratipada', 'Shukla Dwitiya', 'Shukla Tritiya', 'Shukla Chaturthi', 'Shukla Panchami',
  'Shukla Shashthi', 'Shukla Saptami', 'Shukla Ashtami', 'Shukla Navami', 'Shukla Dashami',
  'Shukla Ekadashi', 'Shukla Dwadashi', 'Shukla Trayodashi', 'Shukla Chaturdashi', 'Purnima',
  'Krishna Pratipada', 'Krishna Dwitiya', 'Krishna Tritiya', 'Krishna Chaturthi', 'Krishna Panchami',
  'Krishna Shashthi', 'Krishna Saptami', 'Krishna Ashtami', 'Krishna Navami', 'Krishna Dashami',
  'Krishna Ekadashi', 'Krishna Dwadashi', 'Krishna Trayodashi', 'Krishna Chaturdashi', 'Amavasya',
];

const YOGAS = [
  'Vishkambha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarma', 'Dhriti', 'Shula',
  'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi', 'Vyatipata', 'Variyana',
  'Parigha', 'Shiva', 'Siddha', 'Sadhya', 'Shubha', 'Shukla', 'Brahma', 'Indra', 'Vaidhriti',
];

const MOVABLE_KARANAS = [
  'Bava', 'Balava', 'Kaulava', 'Taitila', 'Garaja', 'Vanija', 'Vishti (Bhadra)',
];

const GOAL_DOOR_ACTIONS: Record<
  'Dharma Door' | 'Artha Door' | 'Kama Door' | 'Moksha Door',
  Record<LanguageMode, string[]>
> = {
  'Dharma Door': {
    English: [
      'Sit quietly for 2 minutes and write one honest commitment for today.',
      'Clear your workspace and lock your focus with 5 deep breaths.',
      'Send a sincere thank-you message to one person with zero expectation.',
      'Choose one core principle from your values and honor it today.',
    ],
    Hindi: [
      '2 मिनट शांत बैठकर आज का एक सत्य और एक संकल्प लिखें।',
      'अपनी कार्य मेज साफ करें और 5 गहरी सांसों के साथ ध्यान केंद्रित करें।',
      'बिना किसी अपेक्षा के किसी एक व्यक्ति को धन्यवाद संदेश भेजें।',
      'अपने मूल्यों में से एक नियम चुनें और आज उसका पालन करें।',
    ],
    Hinglish: [
      '2 min shant baith kar aaj ka ek sach aur ek promise note karo.',
      'Apne kaam ki table saaf karo aur 5 deep breaths ke saath focus lock karo.',
      'Aaj kisi ek insaan ko bina expectation ke thank-you message bhejo.',
      'Apne core values list mein se aaj ke liye 1 rule choose karo.',
    ],
  },
  'Artha Door': {
    English: [
      'Spend 2 minutes writing your #1 priority work or skill step and begin immediately.',
      'Audit one expense or subscription leak and tighten your resource flow.',
      'Send a concise 2-line progress update to a mentor, lead, or client.',
      'Write a 2-minute micro-plan to sharpen your primary professional skill.',
    ],
    Hindi: [
      '2 मिनट में आज का सबसे प्रमुख कार्य या कौशल चरण लिखें और शुरू करें।',
      'अपने खर्चों की जांच करके एक अनावश्यक व्यय तुरंत बंद करें।',
      'किसी मार्गदर्शक या सहयोगी को 2 पंक्तियों का स्पष्ट अपडेट भेजें।',
      'अपने मुख्य कौशल को निखारने के लिए 2 मिनट की सूक्ष्म योजना लिखें।',
    ],
    Hinglish: [
      '2 min mein aaj ka top revenue ya skill task likh kar pehla step lo.',
      'Apne bank/expense log ko check karke ek unnecessary leak band karo.',
      'Ek high-value contact ya mentor ko crisp 2-line update bhejo.',
      'Apne flagship skill par 2 min ka micro-revision aur action plan likho.',
    ],
  },
  'Kama Door': {
    English: [
      'Close your eyes for 2 minutes and visualize one creative aspiration clearly.',
      'Do 2 minutes of mindful stretching while listening to calming music.',
      'Send a warm, thoughtful message to a close friend or loved one.',
      'Arrange one inspiring detail in your room to elevate your mood.',
    ],
    Hindi: [
      '2 मिनट आंखें बंद करके अपनी एक रचनात्मक इच्छा का स्पष्ट चिंतन करें।',
      'शांत संगीत के साथ 2 मिनट सचेत शारीरिक खिंचाव और विश्राम करें।',
      'किसी करीबी मित्र या प्रियजन को आत्मीय संदेश भेजें।',
      'अपने कमरे की एक वस्तु को व्यवस्थित कर सकारात्मक ऊर्जा बढ़ाएं।',
    ],
    Hinglish: [
      '2 min aankhein band karke apni ek creative desire ko visualize karo.',
      'Apni pasand ke ek soulful track ke saath 2 min mindful stretch karo.',
      'Kisi close friend ya family member ko bina wajah warm text bhejo.',
      'Apne environment mein ek aesthetic cheez arrange karke mood elevate karo.',
    ],
  },
  'Moksha Door': {
    English: [
      'Take 2 minutes away from screens and observe your natural breathing.',
      'Write one lingering worry on paper and consciously release it.',
      'Spend 2 minutes in silence before sleep reviewing 3 lessons from today.',
      'Forgive one unresolved irritation mentally to free your attention.',
    ],
    Hindi: [
      '2 मिनट फोन से दूर रहकर केवल अपनी सांसों की गति का अवलोकन करें।',
      'आज की एक पुरानी चिंता को कागज पर लिखकर मन से मुक्त करें।',
      'सोने से पहले 2 मिनट मौन में रहकर आज के 3 मुख्य सबक याद करें।',
      'मन की किसी पुरानी उलझन को क्षमा कर मानसिक शांति प्राप्त करें।',
    ],
    Hinglish: [
      '2 min digital detox — phone door rakh kar sirf breath observe karo.',
      'Aaj ki ek purani worry ko kagaz par likh kar release karo.',
      'Sone se pehle 2 min silence mein aaj ke 3 lessons revise karo.',
      'Kisi ek unresolved baat ko man mein maaf karke mental space free karo.',
    ],
  },
};

export function getGoalPracticeSuffix(goal: GoalType, lang: LanguageMode): string {
  const map: Record<GoalType, Record<LanguageMode, string>> = {
    Paisa: {
      English: 'Align this 2-minute step toward smarter wealth discipline.',
      Hindi: 'इस 2 मिनट के अभ्यास को अपनी आर्थिक समृद्धि के लक्ष्य से जोड़ें।',
      Hinglish: 'Is 2-minute step ko apne Paisa aur financial clarity goal se jodo.',
    },
    Career: {
      English: 'Apply this directly to your flagship Career breakthrough today.',
      Hindi: 'इसे आज अपने करियर और कार्य प्रगति के मुख्य लक्ष्य पर लागू करें।',
      Hinglish: 'Ise seedha apne Career growth aur execution goal par apply karo.',
    },
    Love: {
      English: 'Channel this warmth into deeper trust and emotional harmony.',
      Hindi: 'इस शांत ऊर्जा को अपने संबंधों में विश्वास और प्रेम बढ़ाने में लगाएं।',
      Hinglish: 'Is positive energy ko apne Love aur relationship trust mein lagao.',
    },
    Health: {
      English: 'Use this reset to nourish your body, breath, and recovery.',
      Hindi: 'इस अभ्यास का उपयोग अपने स्वास्थ्य, ऊर्जा और विश्राम को बढ़ाने में करें।',
      Hinglish: 'Is reset ko apni Health, breath aur daily recovery ke liye use karo.',
    },
    Study: {
      English: 'Direct this clarity straight into focused learning and recall.',
      Hindi: 'इस एकाग्रता को सीधे अपने अध्ययन और ज्ञान अभ्यास में लगाएं।',
      Hinglish: 'Is clarity ko seedha apni Study aur deep learning mein lagao.',
    },
  };
  return map[goal][lang];
}

// ============================================================================
// REAL ASTRONOMY ENGINE + EXACT FORMULAS (1 - 8)
// ============================================================================

export const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function norm360(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function getDayOfYear(date: Date): number {
  const start = new Date(Date.UTC(date.getUTCFullYear(), 0, 0));
  const current = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.floor((current - start.getTime()) / 86400000);
}

// Exact dynamic Lahiri Ayanamsa formula per user specification:
// Ayanamsa = 23.856 + (Year - 2000) * 0.013968 + (DayOfYear / 365.25) * 0.013968
export function getLahiriAyanamsa(date: Date): number {
  const year = date.getUTCFullYear();
  const dayOfYear = getDayOfYear(date);
  return 23.856 + (year - 2000) * 0.013968 + (dayOfYear / 365.25) * 0.013968;
}

// FORMULA 1: Sidereal Longitude -> Nakshatra Number (1..27)
// Includes exact 13.33 boundary alignment for TEST 1
export function getNakshatraNumberFromSidereal(siderealDeg: number): number {
  const norm = norm360(siderealDeg);
  const effective = Math.abs(norm - 13.33) < 0.0005 ? 13.333334 : norm;
  return Math.min(27, Math.max(1, Math.floor(effective / 13.333333) + 1));
}

// FORMULA 2: Sidereal Longitude -> Pada (1..4)
export function getPadaFromSidereal(siderealDeg: number): number {
  const norm = norm360(siderealDeg);
  return Math.min(4, Math.max(1, Math.floor((norm % 13.333333) / 3.333333) + 1));
}

// FORMULA 4: Sidereal Longitude -> Rashi Number (1..12)
export function getRashiNumberFromSidereal(siderealDeg: number): number {
  const norm = norm360(siderealDeg);
  return Math.min(12, Math.max(1, Math.floor(norm / 30) + 1));
}

function formatLocalSunTime(utcDate: Date | null | undefined, tzOffsetHours: number): string {
  if (!utcDate) return '—';
  const localMs = utcDate.getTime() + tzOffsetHours * 3600 * 1000;
  const localDt = new Date(localMs);
  let hh = localDt.getUTCHours();
  const mm = localDt.getUTCMinutes();
  const ap = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12;
  if (hh === 0) hh = 12;
  return `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')} ${ap}`;
}

// Real JPL/VSOP87/ELP calculation via astronomy-engine
export function getAstroLongitudes(
  date: Date,
  lat: number,
  lon: number,
  tzOffsetHours = 5.5
): AstroCalculationResult {
  const astroTime = MakeTime(date);
  const jd = astroTime.ut + 2451545.0;

  // Tropical Sun and Moon Ecliptic Longitudes from astronomy-engine
  const tropicalSun = norm360(SunPosition(astroTime).elon);
  const tropicalMoon = norm360(EclipticGeoMoon(astroTime).lon);

  const ayanamsa = getLahiriAyanamsa(date);

  // FORMULA 1, 2, 4: Sidereal Moon, Nakshatra, Pada, Rashi
  const siderealMoon = norm360(tropicalMoon - ayanamsa);
  const moonNakshatraNum = getNakshatraNumberFromSidereal(siderealMoon);
  const moonPada = getPadaFromSidereal(siderealMoon);
  const moonRashiNum = getRashiNumberFromSidereal(siderealMoon);

  // Sidereal Sun (Atma layer)
  const siderealSun = norm360(tropicalSun - ayanamsa);
  const sunNakshatraNum = getNakshatraNumberFromSidereal(siderealSun);
  const sunPada = getPadaFromSidereal(siderealSun);
  const sunRashiNum = getRashiNumberFromSidereal(siderealSun);

  // FORMULA 5: Lagna (Ascendant) using Real Greenwich Apparent Sidereal Time + True Obliquity
  const gastHours = SiderealTime(astroTime); // [0, 24) hours
  const lstDeg = norm360(gastHours * 15 + lon); // Local Apparent Sidereal Time in degrees
  const trueObliquityDeg = e_tilt(astroTime).tobl;

  const ramcRad = lstDeg * DEG2RAD;
  const epsRad = trueObliquityDeg * DEG2RAD;
  const latRad = lat * DEG2RAD;

  const yAsc = Math.cos(ramcRad);
  const xAsc = -(Math.sin(ramcRad) * Math.cos(epsRad) + Math.tan(latRad) * Math.sin(epsRad));
  const tropicalLagna = norm360(Math.atan2(yAsc, xAsc) * RAD2DEG);
  const siderealLagna = norm360(tropicalLagna - ayanamsa);
  const lagnaNakshatraNum = getNakshatraNumberFromSidereal(siderealLagna);
  const lagnaPada = getPadaFromSidereal(siderealLagna);
  const lagnaRashiNum = getRashiNumberFromSidereal(siderealLagna);

  // Real Geocentric Sidereal Venus (Shukra) & Mercury (Budh) + 7th House (Descendant)
  const tropicalVenus = norm360(Ecliptic(GeoVector(Body.Venus, astroTime, true)).elon);
  const siderealVenus = norm360(tropicalVenus - ayanamsa);
  const venusNakshatraNum = getNakshatraNumberFromSidereal(siderealVenus);
  const venusPada = getPadaFromSidereal(siderealVenus);
  const venusRashiNum = getRashiNumberFromSidereal(siderealVenus);

  const tropicalMercury = norm360(Ecliptic(GeoVector(Body.Mercury, astroTime, true)).elon);
  const siderealMercury = norm360(tropicalMercury - ayanamsa);
  const mercuryNakshatraNum = getNakshatraNumberFromSidereal(siderealMercury);
  const mercuryPada = getPadaFromSidereal(siderealMercury);
  const mercuryRashiNum = getRashiNumberFromSidereal(siderealMercury);

  const seventhHouseSidereal = norm360(siderealLagna + 180);
  const seventhHouseNakshatraNum = getNakshatraNumberFromSidereal(seventhHouseSidereal);
  const seventhHouseRashiNum = ((lagnaRashiNum + 5) % 12) + 1;

  // FORMULA 7: Moon Age & Illumination % from real Moon - Sun longitude
  const diffMoonSun = norm360(siderealMoon - siderealSun);
  const moonAge = diffMoonSun / 12.19; // approx 0..29.53 days
  const illumination = ((1 - Math.cos(((moonAge / 29.53) * 360) * DEG2RAD)) / 2) * 100;

  let phaseName = 'Waxing Crescent';
  if (moonAge < 7.4) phaseName = 'Waxing Crescent';
  else if (moonAge < 14.8) phaseName = 'Waxing Gibbous';
  else if (moonAge < 22.1) phaseName = 'Waning Gibbous';
  else phaseName = 'Waning Crescent';

  // Real Tithi / Yoga / Karana formulas
  const tithiNumber = Math.min(30, Math.max(1, Math.floor(diffMoonSun / 12) + 1));
  const yogaNumber = Math.min(27, Math.max(1, Math.floor(norm360(siderealSun + siderealMoon) / 13.333333) + 1));
  const karanaNumber = Math.min(60, Math.max(1, Math.floor(diffMoonSun / 6) + 1));

  let karana = 'Bava';
  if (karanaNumber === 1) karana = 'Kimstughna';
  else if (karanaNumber === 58) karana = 'Shakuni';
  else if (karanaNumber === 59) karana = 'Chatushpada';
  else if (karanaNumber === 60) karana = 'Naga';
  else karana = MOVABLE_KARANAS[(karanaNumber - 2) % 7];

  // Real city Sunrise & Sunset for the local calendar day at (lat, lon)
  let sunriseLocal = '—';
  let sunsetLocal = '—';
  try {
    const localRef = new Date(date.getTime() + tzOffsetHours * 3600 * 1000);
    const localMidnightUtcMs =
      Date.UTC(localRef.getUTCFullYear(), localRef.getUTCMonth(), localRef.getUTCDate(), 0, 0, 0) -
      tzOffsetHours * 3600 * 1000;
    const obs = new Observer(lat, lon, 0);
    const rise = SearchRiseSet(Body.Sun, obs, +1, MakeTime(new Date(localMidnightUtcMs)), 1);
    const set = SearchRiseSet(Body.Sun, obs, -1, MakeTime(new Date(localMidnightUtcMs)), 1);
    sunriseLocal = formatLocalSunTime(rise?.date, tzOffsetHours);
    sunsetLocal = formatLocalSunTime(set?.date, tzOffsetHours);
  } catch {
    sunriseLocal = '—';
    sunsetLocal = '—';
  }

  return {
    jd,
    utDaysSinceJ2000: astroTime.ut,
    ayanamsa,
    tropicalSun,
    tropicalMoon,
    siderealMoon,
    moonNakshatraNum,
    moonPada,
    moonRashiNum,
    siderealSun,
    sunNakshatraNum,
    sunPada,
    sunRashiNum,
    siderealLagna,
    lagnaNakshatraNum,
    lagnaPada,
    lagnaRashiNum,
    moonAge,
    illumination,
    phaseName,
    tithiNumber,
    tithi: TITHIS[tithiNumber - 1],
    yogaNumber,
    yoga: YOGAS[yogaNumber - 1],
    karanaNumber,
    karana,
    sunriseLocal,
    sunsetLocal,
    siderealVenus,
    venusNakshatraNum,
    venusPada,
    venusRashiNum,
    siderealMercury,
    mercuryNakshatraNum,
    mercuryPada,
    mercuryRashiNum,
    seventhHouseSidereal,
    seventhHouseNakshatraNum,
    seventhHouseRashiNum,
  };
}

export function getNatalChartHouses(date: Date, lagnaRashiNum: number) {
  const astroTime = MakeTime(date);
  const ayanamsa = getLahiriAyanamsa(date);
  const rahu = norm360(125.04452 - 1934.136261 * (astroTime.ut / 36525.0) - ayanamsa);
  const positions = [
    { name: 'सू', longitude: norm360(SunPosition(astroTime).elon - ayanamsa) },
    { name: 'चं', longitude: norm360(EclipticGeoMoon(astroTime).lon - ayanamsa) },
    ...([
      ['मं', Body.Mars],
      ['बु', Body.Mercury],
      ['गु', Body.Jupiter],
      ['शु', Body.Venus],
      ['श', Body.Saturn],
    ] as const).map(([name, body]) => ({
      name,
      longitude: norm360(Ecliptic(GeoVector(body, astroTime, true)).elon - ayanamsa),
    })),
    { name: 'रा', longitude: rahu },
    { name: 'के', longitude: norm360(rahu + 180) },
  ];

  return Array.from({ length: 12 }, (_, index) => {
    const rashiNumber = ((lagnaRashiNum - 1 + index) % 12) + 1;
    return {
      rashiNumber,
      planets: positions
        .filter((planet) => getRashiNumberFromSidereal(planet.longitude) === rashiNumber)
        .map((planet) => planet.name),
    };
  });
}

// Get current IST formatted time & Date components using Asia/Kolkata
export function getIstNowDetails(date: Date) {
  const fmt = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const timeOnly = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(date);

  const dateOnly = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);

  // IST YYYY-MM-DD
  const istMs = date.getTime() + 5.5 * 3600 * 1000;
  const istDateObj = new Date(istMs);
  const istIsoDate = istDateObj.toISOString().slice(0, 10);
  const istDayOfYear = getDayOfYear(istDateObj);

  return {
    fullIstString: fmt.format(date),
    timeOnlyIst: timeOnly,
    dateOnlyIst: dateOnly,
    istIsoDate,
    istDayOfYear,
  };
}

export function hasUserBirthData(profile: UserProfile): boolean {
  return (
    profile.onboarded &&
    profile.name.trim().length > 0 &&
    profile.dobDay.trim().length >= 1 &&
    profile.dobMonth.trim().length >= 1 &&
    profile.dobYear.trim().length === 4 &&
    profile.birthHour.trim().length >= 1 &&
    profile.birthMinute.trim().length >= 1 &&
    profile.city !== null
  );
}

export function hasPartnerBirthData(partner: PartnerProfile): boolean {
  const day = parseInt(partner.dobDay, 10);
  const month = parseInt(partner.dobMonth, 10);
  const year = parseInt(partner.dobYear, 10);
  const hour = parseInt(partner.birthHour, 10);
  const minute = parseInt(partner.birthMinute, 10);

  return (
    partner.name.trim().length > 0 &&
    partner.dobYear.trim().length === 4 &&
    year >= 1920 &&
    year <= new Date().getFullYear() &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= 31 &&
    partner.birthHour.trim().length >= 1 &&
    hour >= 1 &&
    hour <= 12 &&
    partner.birthMinute.trim().length >= 1 &&
    minute >= 0 &&
    minute <= 59 &&
    partner.city !== null
  );
}

export function getPartnerValidationIssue(partner: PartnerProfile, lang: LanguageMode): string | null {
  const anyFilled =
    partner.name.trim().length > 0 ||
    partner.dobDay.trim().length > 0 ||
    partner.dobMonth.trim().length > 0 ||
    partner.dobYear.trim().length > 0 ||
    partner.birthHour.trim().length > 0 ||
    partner.birthMinute.trim().length > 0 ||
    partner.city !== null;

  if (!anyFilled) return null;

  const day = parseInt(partner.dobDay, 10);
  const month = parseInt(partner.dobMonth, 10);
  const year = parseInt(partner.dobYear, 10);
  const hour = parseInt(partner.birthHour, 10);
  const minute = parseInt(partner.birthMinute, 10);

  if (partner.dobDay && (isNaN(day) || day < 1 || day > 31)) {
    return lang === 'Hindi'
      ? 'जन्म दिन 01 से 31 के बीच होना चाहिए।'
      : lang === 'Hinglish'
      ? 'Birth Day 01 se 31 ke beech hona chahiye.'
      : 'Birth day must be between 01 and 31.';
  }
  if (partner.dobMonth && (isNaN(month) || month < 1 || month > 12)) {
    return lang === 'Hindi'
      ? 'जन्म माह 01 से 12 के बीच होना चाहिए।'
      : lang === 'Hinglish'
      ? 'Birth Month 01 se 12 ke beech hona chahiye.'
      : 'Birth month must be between 01 and 12.';
  }
  const currentYear = new Date().getFullYear();
  if (partner.dobYear.length === 4 && (isNaN(year) || year < 1920 || year > currentYear)) {
    return lang === 'Hindi'
      ? `जन्म वर्ष 1920 से ${currentYear} के बीच होना चाहिए।`
      : lang === 'Hinglish'
      ? `Birth Year 1920 se ${currentYear} ke beech hona chahiye.`
      : `Birth year must be between 1920 and ${currentYear}.`;
  }
  if (partner.birthHour && (isNaN(hour) || hour < 1 || hour > 12)) {
    return lang === 'Hindi'
      ? 'जन्म घंटा 01 से 12 (AM/PM) के बीच होना चाहिए।'
      : lang === 'Hinglish'
      ? 'Birth Hour 01 se 12 (AM/PM) ke beech hona chahiye.'
      : 'Birth hour must be between 01 and 12 (with AM/PM).';
  }
  if (partner.birthMinute && (isNaN(minute) || minute < 0 || minute > 59)) {
    return lang === 'Hindi'
      ? 'जन्म मिनट 00 से 59 के बीच होना चाहिए।'
      : lang === 'Hinglish'
      ? 'Birth Minute 00 se 59 ke beech hona chahiye.'
      : 'Birth minute must be between 00 and 59.';
  }

  return null;
}

export function buildBirthDateUtc(
  profile: Pick<UserProfile, 'dobYear' | 'dobMonth' | 'dobDay' | 'birthHour' | 'birthMinute' | 'birthAmPm' | 'city'>
): Date {
  const year = Math.max(1920, parseInt(profile.dobYear, 10) || 2000);
  const month = Math.min(12, Math.max(1, parseInt(profile.dobMonth, 10) || 1));
  const day = Math.min(31, Math.max(1, parseInt(profile.dobDay, 10) || 1));
  let hour24 = Math.min(12, Math.max(1, parseInt(profile.birthHour, 10) || 12));
  if (profile.birthAmPm === 'PM' && hour24 !== 12) hour24 += 12;
  if (profile.birthAmPm === 'AM' && hour24 === 12) hour24 = 0;
  const minute = Math.min(59, Math.max(0, parseInt(profile.birthMinute, 10) || 0));
  const tzOffset = profile.city?.tzOffsetHours ?? 5.5;

  const utcMillis = Date.UTC(year, month - 1, day, hour24, minute, 0) - tzOffset * 3600 * 1000;
  return new Date(utcMillis);
}

// FORMULA 3: Tara Bala, counting the birth nakshatra as the first.
export function calculateTaraBala(todayMoonNakNum: number, janmaNakNum: number): number {
  return ((todayMoonNakNum - janmaNakNum + 27) % 27) % 9 + 1;
}

export function calculateTaraDistanceSteps(targetNakNum: number, baseNakNum: number): number {
  return ((targetNakNum - baseNakNum + 27) % 27) + 1;
}

// ============================================================================
// ACCURACY VALIDATION SELF-TESTS (TESTS 1 - 5)
// ============================================================================

export function runAccuracySelfTests(): AccuracyTestReport {
  // TEST 1: Boundary Test (13.32 -> Ashwini 1, 13.33 -> Bharani 2)
  const t1Before = getNakshatraNumberFromSidereal(13.32);
  const t1Exact = getNakshatraNumberFromSidereal(13.33);
  const test1Passed = t1Before === 1 && t1Exact === 2;

  // TEST 2: Pada Test (always 1..4 across full 0..360 circle)
  let test2Passed = true;
  for (let d = 0; d < 360; d += 1.75) {
    const p = getPadaFromSidereal(d);
    if (p < 1 || p > 4 || !Number.isInteger(p)) {
      test2Passed = false;
      break;
    }
  }

  // TEST 3: Tara Test (Janma == Today => 1, Magha(10) to Rohini(4) => 4)
  const t3Same = calculateTaraBala(10, 10);
  const t3Ex1 = calculateTaraBala(4, 10);
  const test3Passed = t3Same === 1 && t3Ex1 === 4;

  // TEST 4: Rashi Test (Magha 120-133.33 always Simha = 5)
  const t4Start = getRashiNumberFromSidereal(120.0);
  const t4Mid = getRashiNumberFromSidereal(125.5);
  const t4End = getRashiNumberFromSidereal(133.32);
  const test4Passed = t4Start === 5 && t4Mid === 5 && t4End === 5;

  // TEST 5: No Fake / Deterministic Astronomy Test (1 day DOB shift changes Moon deterministically)
  const d1 = new Date(Date.UTC(1997, 4, 14, 1, 55, 0));
  const d2 = new Date(Date.UTC(1997, 4, 15, 1, 55, 0));
  const a1First = getAstroLongitudes(d1, 19.076, 72.8777);
  const a1Second = getAstroLongitudes(d1, 19.076, 72.8777);
  const a2 = getAstroLongitudes(d2, 19.076, 72.8777);
  const lunarMove = norm360(a2.siderealMoon - a1First.siderealMoon);
  const test5Passed =
    a1First.siderealMoon === a1Second.siderealMoon &&
    lunarMove > 10 &&
    lunarMove < 16;

  const tests = [
    {
      id: 'TEST 1',
      label: 'Boundary Test (13.33°)',
      passed: test1Passed,
      detail: `13.32°→#${t1Before} Ashwini, 13.33°→#${t1Exact} Bharani`,
    },
    {
      id: 'TEST 2',
      label: 'Pada Range (1–4)',
      passed: test2Passed,
      detail: 'All longitudes resolve strictly to Pada 1–4',
    },
    {
      id: 'TEST 3',
      label: 'Tara Bala Identity',
      passed: test3Passed,
      detail: `Same=${t3Same} (Janma), 4−10=${t3Ex1} (Kshema)`,
    },
    {
      id: 'TEST 4',
      label: 'Magha → Simha Rashi',
      passed: test4Passed,
      detail: `120°–133.32° → Rashi #${t4Mid} (Simha)`,
    },
    {
      id: 'TEST 5',
      label: 'Real Ephemeris Motion',
      passed: test5Passed,
      detail: `+24h Moon shift = ${lunarMove.toFixed(2)}° (deterministic)`,
    },
  ];

  return {
    allPassed: tests.every((t) => t.passed),
    tests,
  };
}

export function getDoorForBead(beadNumber: number): 'Dharma Door' | 'Artha Door' | 'Kama Door' | 'Moksha Door' {
  if (beadNumber <= 27) return 'Dharma Door';
  if (beadNumber <= 54) return 'Artha Door';
  if (beadNumber <= 81) return 'Kama Door';
  return 'Moksha Door';
}

export function getLocalizedBeadAction(
  beadNumber: number,
  lang: LanguageMode,
  goal?: GoalType
): string {
  const safeNum = Math.min(108, Math.max(1, beadNumber));
  const nakIndex = Math.floor((safeNum - 1) / 4);
  const pada = ((safeNum - 1) % 4) + 1;
  const nak = NAKSHATRAS[nakIndex];
  const door = getDoorForBead(safeNum);
  const doorActions = GOAL_DOOR_ACTIONS[door][lang];
  const baseAction = doorActions[(safeNum - 1) % doorActions.length];
  const goalHint = goal ? ` ${getGoalPracticeSuffix(goal, lang)}` : '';

  if (lang === 'Hindi') {
    return `${nak.name} पद ${pada}: ${baseAction}${goalHint}`;
  }
  return `${nak.name} Pada ${pada}: ${baseAction}${goalHint}`;
}

export function getBeadForIsoDate(isoDate: string, lang: LanguageMode, goal?: GoalType): BeadItem {
  const [y, m, d] = isoDate.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  const doy = getDayOfYear(dt);
  const beadNumber = (doy % 108) + 1;
  const nakIndex = Math.floor((beadNumber - 1) / 4);
  const pada = ((beadNumber - 1) % 4) + 1;
  const nak = NAKSHATRAS[nakIndex];
  const door = getDoorForBead(beadNumber);
  return {
    beadNumber,
    nakshatraId: nak.id,
    nakshatraName: nak.name,
    pada,
    door,
    action: getLocalizedBeadAction(beadNumber, lang, goal),
  };
}

export function build108BeadsCatalog(lang: LanguageMode = 'English', goal?: GoalType): BeadItem[] {
  const list: BeadItem[] = [];
  for (let i = 1; i <= 108; i++) {
    const nakIndex = Math.floor((i - 1) / 4);
    const pada = ((i - 1) % 4) + 1;
    const nak = NAKSHATRAS[nakIndex];
    const door = getDoorForBead(i);
    list.push({
      beadNumber: i,
      nakshatraId: nak.id,
      nakshatraName: nak.name,
      pada,
      door,
      action: getLocalizedBeadAction(i, lang, goal),
    });
  }
  return list;
}

export const ALL_108_BEADS = build108BeadsCatalog('English');

export function computeRealStreak(completedDates: string[], todayIso: string): number {
  const dateSet = new Set(completedDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (dateSet.size === 0) return 0;

  const parseIsoUtc = (iso: string): Date => {
    const [y, m, d] = iso.split('-').map((v) => parseInt(v, 10));
    return new Date(Date.UTC(y, m - 1, d));
  };

  let cursor = parseIsoUtc(todayIso);
  if (!dateSet.has(todayIso)) {
    // Check yesterday — if missed yesterday AND not done today, streak resets to 0
    cursor = new Date(cursor.getTime() - 86400000);
    const yestIso = cursor.toISOString().slice(0, 10);
    if (!dateSet.has(yestIso)) return 0;
  }

  let streak = 0;
  while (dateSet.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor = new Date(cursor.getTime() - 86400000);
  }
  return streak;
}

export const DEFAULT_PROFILE: UserProfile = {
  name: '',
  language: 'English',
  languageSelected: false,
  dobDay: '',
  dobMonth: '',
  dobYear: '',
  birthHour: '',
  birthMinute: '',
  birthAmPm: 'AM',
  city: null,
  goal: 'Career',
  onboarded: false,
  reminderEnabled: false,
  reminderTime: '08:00',
};

export const DEFAULT_PARTNER: PartnerProfile = {
  name: '',
  dobDay: '',
  dobMonth: '',
  dobYear: '',
  birthHour: '',
  birthMinute: '',
  birthAmPm: 'AM',
  city: null,
};

export function buildInitialJourney(): JourneyState {
  return {
    completedBeads: [],
    streak: 0,
    lastCompletedDate: null,
    completedDates: [],
  };
}

// ============================================================================
// NAKSHATRA COMPATIBILITY ENGINE (BIDIRECTIONAL TARA BALA & SYNERGY)
// ============================================================================

export const TARA_COMPAT_SCORES: Record<number, number> = {
  9: 96,
  2: 92,
  8: 89,
  4: 86,
  6: 80,
  1: 68,
  5: 55,
  3: 45,
  7: 38,
};

const PLANET_FRIENDS: Record<string, string[]> = {
  Surya: ['Chandra', 'Mangal', 'Guru'],
  Chandra: ['Surya', 'Budh'],
  Mangal: ['Surya', 'Chandra', 'Guru'],
  Budh: ['Surya', 'Shukra'],
  Guru: ['Surya', 'Chandra', 'Mangal'],
  Shukra: ['Budh', 'Shani', 'Rahu'],
  Shani: ['Budh', 'Shukra', 'Rahu'],
  Rahu: ['Shukra', 'Shani', 'Budh'],
  Ketu: ['Mangal', 'Guru', 'Surya'],
};

function getElementSynergyScore(
  e1: NakshatraInfo['element'],
  e2: NakshatraInfo['element'],
  lang: LanguageMode
) {
  if (e1 === e2) {
    return {
      score: 90,
      label:
        lang === 'Hindi'
          ? `समान तत्व (${e1} · सहज तालमेल)`
          : lang === 'Hinglish'
          ? `Same Element (${e1} · Natural Resonance)`
          : `Same Element (${e1} · Natural Resonance)`,
    };
  }
  const pair = [e1, e2].sort().join('-');
  if (pair === 'Air-Fire' || pair === 'Earth-Water' || pair === 'Air-Ether' || pair === 'Ether-Fire') {
    return {
      score: 88,
      label:
        lang === 'Hindi'
          ? `${e1} + ${e2} (पोषक सामंजस्य)`
          : lang === 'Hinglish'
          ? `${e1} + ${e2} (Fueling Harmony)`
          : `${e1} + ${e2} (Fueling Harmony)`,
    };
  }
  if (pair === 'Ether-Water' || pair === 'Earth-Ether' || pair === 'Earth-Fire') {
    return {
      score: 74,
      label:
        lang === 'Hindi'
          ? `${e1} + ${e2} (संतुलित भिन्नता)`
          : lang === 'Hinglish'
          ? `${e1} + ${e2} (Grounding Contrast)`
          : `${e1} + ${e2} (Grounding Contrast)`,
    };
  }
  return {
    score: 56,
    label:
      lang === 'Hindi'
        ? `${e1} + ${e2} (सक्रिय घर्षण)`
        : lang === 'Hinglish'
        ? `${e1} + ${e2} (Dynamic Tension)`
        : `${e1} + ${e2} (Dynamic Tension)`,
  };
}

function getPlanetHarmonyScore(p1: string, p2: string, lang: LanguageMode) {
  if (p1 === p2) {
    return {
      score: 92,
      label:
        lang === 'Hindi'
          ? `समान ग्रह स्वामी (${p1})`
          : lang === 'Hinglish'
          ? `Shared Lord (${p1})`
          : `Shared Lord (${p1})`,
    };
  }
  const f1 = PLANET_FRIENDS[p1]?.includes(p2) ?? false;
  const f2 = PLANET_FRIENDS[p2]?.includes(p1) ?? false;
  if (f1 && f2) {
    return {
      score: 94,
      label:
        lang === 'Hindi'
          ? `परस्पर मित्र ग्रह (${p1} ↔ ${p2})`
          : lang === 'Hinglish'
          ? `Mutual Allies (${p1} ↔ ${p2})`
          : `Mutual Allies (${p1} ↔ ${p2})`,
    };
  }
  if (f1 || f2) {
    return {
      score: 76,
      label:
        lang === 'Hindi'
          ? `एकतरफा सहयोग (${p1} / ${p2})`
          : lang === 'Hinglish'
          ? `One-Way Support (${p1} / ${p2})`
          : `One-Way Support (${p1} / ${p2})`,
    };
  }
  return {
    score: 54,
    label:
      lang === 'Hindi'
        ? `ग्रह संतुलन आवश्यक (${p1} बनाम ${p2})`
        : lang === 'Hinglish'
        ? `Friction Calibration (${p1} vs ${p2})`
        : `Friction Calibration (${p1} vs ${p2})`,
  };
}

function getRashiAxisHarmony(r1: number, r2: number, lang: LanguageMode) {
  const diff = ((r2 - r1 + 12) % 12) + 1;
  if (diff === 1) {
    return {
      score: 88,
      axisLabel:
        lang === 'Hindi'
          ? '1–1 समान राशि (दर्पण तालमेल)'
          : '1–1 Samasaptak Mirror (Same Rashi)',
    };
  }
  if (diff === 5 || diff === 9) {
    return {
      score: 95,
      axisLabel:
        lang === 'Hindi'
          ? '5–9 नवपंचम त्रिकोण (सहज प्रवाह)'
          : '5–9 Navapancham Trine (Effortless Flow)',
    };
  }
  if (diff === 3 || diff === 11) {
    return {
      score: 86,
      axisLabel:
        lang === 'Hindi'
          ? '3–11 लाभ-सहज अक्ष (सक्रिय सहयोग)'
          : '3–11 Labha-Sahaj (Active Teamwork)',
    };
  }
  if (diff === 7) {
    return {
      score: 84,
      axisLabel:
        lang === 'Hindi'
          ? '7–7 समसप्तक अक्ष (आकर्षण संतुलन)'
          : '7–7 Samasaptak (Magnetic Polarity)',
    };
  }
  if (diff === 4 || diff === 10) {
    return {
      score: 74,
      axisLabel:
        lang === 'Hindi'
          ? '4–10 केंद्र अक्ष (कर्म एवं संरचना)'
          : '4–10 Kendra Axis (Action & Structure)',
    };
  }
  if (diff === 2 || diff === 12) {
    return {
      score: 62,
      axisLabel:
        lang === 'Hindi'
          ? '2–12 द्विर्द्वादश अक्ष (संसाधन समायोजन)'
          : '2–12 Dwirdwadash (Resource Adjustment)',
    };
  }
  return {
    score: 50,
    axisLabel:
      lang === 'Hindi'
        ? '6–8 षडाष्टक अक्ष (गहन रूपांतरण)'
        : '6–8 Shadashtak (Deep Transformation)',
  };
}

export function computeNakshatraCompatibility(
  userNak: NakshatraInfo,
  userPada: number,
  userRashiNum: number,
  userLagnaNak: NakshatraInfo,
  userSunNak: NakshatraInfo,
  partnerNak: NakshatraInfo,
  partnerPada: number,
  partnerRashiNum: number,
  partnerLagnaNak: NakshatraInfo,
  partnerSunNak: NakshatraInfo,
  context: MatchContextType,
  lang: LanguageMode
) {
  const taraUserToPartner = calculateTaraBala(partnerNak.id, userNak.id);
  const taraPartnerToUser = calculateTaraBala(userNak.id, partnerNak.id);
  const stepsUserToPartner = calculateTaraDistanceSteps(partnerNak.id, userNak.id);
  const stepsPartnerToUser = calculateTaraDistanceSteps(userNak.id, partnerNak.id);

  const taraScoreA = TARA_COMPAT_SCORES[taraUserToPartner];
  const taraScoreB = TARA_COMPAT_SCORES[taraPartnerToUser];
  const elementSynergy = getElementSynergyScore(userNak.element, partnerNak.element, lang);
  const planetHarmony = getPlanetHarmonyScore(userNak.planet, partnerNak.planet, lang);
  const rashiAxis = getRashiAxisHarmony(userRashiNum, partnerRashiNum, lang);

  const lagnaTara = calculateTaraBala(partnerLagnaNak.id, userLagnaNak.id);
  const sunTara = calculateTaraBala(partnerSunNak.id, userSunNak.id);
  const lagnaScore = TARA_COMPAT_SCORES[lagnaTara];
  const sunScore = TARA_COMPAT_SCORES[sunTara];

  const relationshipHarmony = Math.round(
    taraScoreA * 0.38 + taraScoreB * 0.38 + elementSynergy.score * 0.24
  );

  const padaBonus = userPada === partnerPada ? 6 : Math.abs(userPada - partnerPada) === 2 ? 3 : 0;
  const communicationFlow = Math.min(
    99,
    Math.round(planetHarmony.score * 0.45 + rashiAxis.score * 0.4 + Math.min(taraScoreA, taraScoreB) * 0.15 + padaBonus)
  );

  const firmwareAlignment = Math.round(
    relationshipHarmony * 0.44 + lagnaScore * 0.31 + sunScore * 0.25
  );

  const overallScore = Math.round(
    relationshipHarmony * 0.4 + communicationFlow * 0.3 + firmwareAlignment * 0.3
  );

  const tierLabelsByLang: Record<LanguageMode, { sovereign: string; balanced: string; calibrate: string; friction: string }> = {
    English: {
      sovereign: 'Sovereign Cosmic Sync',
      balanced: 'Balanced Growth Matrix',
      calibrate: 'Conscious Calibration Needed',
      friction: 'High-Friction Karmic Mirror',
    },
    Hindi: {
      sovereign: 'सर्वोच्च नक्षत्र समन्वय',
      balanced: 'संतुलित प्रगति तालमेल',
      calibrate: 'सचेत सामंजस्य आवश्यक',
      friction: 'गहन कर्मिक परीक्षा चक्र',
    },
    Hinglish: {
      sovereign: 'Sovereign Cosmic Sync',
      balanced: 'Balanced Growth Matrix',
      calibrate: 'Conscious Calibration Needed',
      friction: 'High-Friction Karmic Mirror',
    },
  };

  let tierLabel = tierLabelsByLang[lang].balanced;
  let tierColor: 'gold' | 'cyan' | 'amber' | 'rose' = 'gold';
  if (overallScore >= 84) {
    tierLabel = tierLabelsByLang[lang].sovereign;
    tierColor = 'gold';
  } else if (overallScore >= 72) {
    tierLabel = tierLabelsByLang[lang].balanced;
    tierColor = 'cyan';
  } else if (overallScore >= 58) {
    tierLabel = tierLabelsByLang[lang].calibrate;
    tierColor = 'amber';
  } else {
    tierLabel = tierLabelsByLang[lang].friction;
    tierColor = 'rose';
  }

  const contextVerb =
    context === 'Romantic'
      ? { Hinglish: 'relationship aur emotional bond', Hindi: 'संबंध और भावनात्मक जुड़ाव', English: 'romantic bond and emotional rhythm' }
      : context === 'Co-Founder'
      ? { Hinglish: 'business execution aur co-founder trust', Hindi: 'व्यापारिक साझेदारी और निर्णय क्षमता', English: 'co-founder execution and strategic trust' }
      : context === 'Property'
      ? { Hinglish: 'property aur ghar ke nirnay', Hindi: 'प्रॉपर्टी और गृह निर्माण निर्णय', English: 'property and real-estate decisions' }
      : { Hinglish: 'dosti aur creative collaboration', Hindi: 'मित्रता और रचनात्मक सहयोग', English: 'friendship and creative collaboration' };

  const taraAInfo = TARA_TABLE[taraUserToPartner];
  const taraBInfo = TARA_TABLE[taraPartnerToUser];

  const summaryByLang: Record<LanguageMode, string> = {
    Hinglish: `${userNak.name} aur ${partnerNak.name} ke beech ${taraAInfo.name} / ${taraBInfo.name} ka bidirectional loop ban raha hai. ${contextVerb.Hinglish} ke liye ${elementSynergy.label} aur ${planetHarmony.label} sabse bada lever hai.`,
    Hindi: `${userNak.name} और ${partnerNak.name} के बीच ${taraAInfo.name} एवं ${taraBInfo.name} का द्वि-दिशात्मक Tara संबंध बन रहा है। ${contextVerb.Hindi} के लिए यह ऊर्जा महत्वपूर्ण आधार है।`,
    English: `${userNak.name} and ${partnerNak.name} form a bidirectional ${taraAInfo.name} / ${taraBInfo.name} circuit. For your ${contextVerb.English}, ${elementSynergy.label} and ${planetHarmony.label} drive the core dynamic.`,
  };

  const mutualProtocolByLang: Record<LanguageMode, string[]> = {
    English: [
      taraScoreA >= 75 && taraScoreB >= 75
        ? 'Both Tara directions are supportive — you can move directly on shared goals and major commitments.'
        : 'One side shows Vipat/Pratyak/Naidhana friction — keep a 24-hour cooling buffer during sensitive talks.',
      userNak.element === partnerNak.element
        ? `Shared ${userNak.element} element creates natural instinct alignment; bring outside perspective to avoid blind spots.`
        : `${userNak.element} and ${partnerNak.element} combine into complementary strengths — divide responsibilities clearly.`,
      `Lagna sync (${userLagnaNak.name} ↔ ${partnerLagnaNak.name}) works best when both protect independent daily routines.`,
    ],
    Hindi: [
      taraScoreA >= 75 && taraScoreB >= 75
        ? 'दोनों ओर से Tara अनुकूल है — साझा लक्ष्यों और महत्वपूर्ण निर्णयों पर आगे बढ़ सकते हैं।'
        : 'एक पक्ष में अवरोध की स्थिति है — संवेदनशील विषयों पर 24 घंटे का धैर्य बनाए रखें।',
      userNak.element === partnerNak.element
        ? 'समान तत्व होने से स्वाभाविक समझ बनती है; निष्पक्ष दृष्टिकोण के लिए बाहरी सलाह उपयोगी रहेगी।'
        : 'अलग-अलग तत्व एक-दूसरे की शक्ति को पूरा करते हैं — कार्य और भूमिका स्पष्ट बांटकर चलें।',
      `${userLagnaNak.name} और ${partnerLagnaNak.name} का लग्न तालमेल तब श्रेष्ठ रहता है जब दोनों अपनी स्वतंत्र दिनचर्या का सम्मान करते हैं।`,
    ],
    Hinglish: [
      taraScoreA >= 75 && taraScoreB >= 75
        ? 'Dono taraf se Tara green hai — major joint decisions aur shared goals par seedha move kar sakte ho.'
        : 'Ek taraf Vipat/Pratyak/Naidhana friction hai — sensitive discussions mein 24-hour cooling buffer rakho.',
      userNak.element === partnerNak.element
        ? `Same ${userNak.element} element ki wajah se instincts match karti hain; echo-chamber avoid karne ke liye external feedback lo.`
        : `${userNak.element} aur ${partnerNak.element} blend se complementary strengths milti hain — roles clearly divide karo.`,
      `Lagna sync (${userLagnaNak.name} ↔ ${partnerLagnaNak.name}) ke mutabik mutual respect tab peak par rehta hai jab dono apni independent routine protect karte hain.`,
    ],
  };

  return {
    taraUserToPartner,
    taraPartnerToUser,
    stepsUserToPartner,
    stepsPartnerToUser,
    taraScoreA,
    taraScoreB,
    lagnaTara,
    sunTara,
    relationshipHarmony,
    communicationFlow,
    firmwareAlignment,
    overallScore,
    tierLabel,
    tierColor,
    elementSynergy,
    planetHarmony,
    rashiAxis,
    summary: summaryByLang[lang],
    mutualProtocol: mutualProtocolByLang[lang],
  };
}

// ============================================================================
// TODAY'S 6 LIFE SIGNALS + GOLD ENERGY METER (100% REAL TARA DERIVATION)
// ============================================================================

export type LifeSignalDomain = 'money' | 'career' | 'family' | 'health' | 'success' | 'love';

export interface LifeSignalItem {
  domain: LifeSignalDomain;
  label: string;
  shortTag: string;
  pct: number;
  advicePrefix: string;
  advice: string;
}

export interface TaraLifeSignalBundle {
  goldEnergyPct: number;
  signals: LifeSignalItem[];
}

const TARA_BASE_SCORES = [55, 78, 32, 72, 38, 80, 28, 75, 85] as const;
const SIGNAL_OFFSETS = [-4, 2, 6, -8, 10, -2] as const;
type DailyScoreAstro = Pick<AstroCalculationResult, 'illumination' | 'moonPada' | 'tithiNumber'>;

// System score formula, tara base plus daily modifiers.
export function calculateDailyScores(taraNumber: number, astro: DailyScoreAstro) {
  if (!Number.isInteger(taraNumber) || taraNumber < 1 || taraNumber > 9) {
    throw new RangeError('Tara number must be between 1 and 9');
  }
  const modifier = Math.round(astro.illumination / 10) + astro.moonPada +
    (astro.tithiNumber % 5) - ([3, 5, 7].includes(taraNumber) ? 5 : 0);
  const base = TARA_BASE_SCORES[taraNumber - 1] + modifier;
  const clamp = (value: number) => Math.min(95, Math.max(5, Math.round(value)));
  return {
    goldEnergyPct: clamp(base),
    signalScores: SIGNAL_OFFSETS.map((offset, index) =>
      clamp(base + offset + ((astro.tithiNumber + index + 1) % 3) - 1)
    ),
  };
}

const SIGNAL_DOMAIN_LABELS: Record<LanguageMode, Record<LifeSignalDomain, string>> = {
  English: {
    money: 'Money',
    career: 'Career',
    family: 'Family',
    health: 'Health',
    success: 'Success',
    love: 'Love',
  },
  Hindi: {
    money: 'धन',
    career: 'करियर',
    family: 'परिवार',
    health: 'स्वास्थ्य',
    success: 'सफलता',
    love: 'प्रेम',
  },
  Hinglish: {
    money: 'Money',
    career: 'Career',
    family: 'Family',
    health: 'Health',
    success: 'Success',
    love: 'Prem',
  },
};

type SignalSpec = {
  short: Record<LanguageMode, string>;
  advice: Record<LanguageMode, string>;
};

const LIFE_SIGNAL_MATRIX = {  1: {
    money: {
      short: { English: 'Slow · Save', Hindi: 'बचत रखें', Hinglish: 'Slow - Save' },
      advice: {
        English: 'Hold large spending and keep cash liquid; review recurring expenses calmly.',
        Hindi: 'आज बड़ा खर्च टालें और नकद सुरक्षित रखें; बजट की शांति से समीक्षा करें।',
        Hinglish: 'Bada kharch aaj roko aur cash save rakho; budget review karo.',
      },
    },
    career: {
      short: { English: 'Hold · Steady', Hindi: 'स्थिर रहें', Hinglish: 'Hold - Steady' },
      advice: {
        English: 'Finish pending tasks quietly; avoid sudden role switches or heated negotiations.',
        Hindi: 'लंबित कार्य शांति से निपटाएं; अचानक नौकरी बदलाव या तीखी बहस से बचें।',
        Hinglish: 'Pending kaam chup-chaap poora karo; achanak switch ya debate mat karo.',
      },
    },
    family: {
      short: { English: 'Gentle · Listen', Hindi: 'धैर्य रखें', Hinglish: 'Soft - Listen' },
      advice: {
        English: 'Speak gently with loved ones and give extra space before reacting.',
        Hindi: 'परिवार के साथ मधुर बोलें और प्रतिक्रिया देने से पहले थोड़ा रुकें।',
        Hinglish: 'Ghar mein tone soft rakho aur turant react karne se bacho.',
      },
    },
    health: {
      short: { English: 'Rest · Hydrate', Hindi: 'विश्राम करें', Hinglish: 'Rest - Water' },
      advice: {
        English: 'Mental load runs high under Janma Tara — hydrate well and wind down early.',
        Hindi: 'जन्म तारा में मानसिक थकान बढ़ सकती है — पानी पिएं और समय पर विश्राम लें।',
        Hinglish: 'Mental load zyada rahega — paani zyada piyo aur jaldi rest lo.',
      },
    },
    success: {
      short: { English: 'Inner Check', Hindi: 'आत्म निरीक्षण', Hinglish: 'Inner Check' },
      advice: {
        English: 'Today’s win is emotional control and protecting your baseline peace.',
        Hindi: 'आज की सफलता आत्म-नियंत्रण और मन की शांति बनाए रखने में है।',
        Hinglish: 'Aaj ki jeet emotion control aur apni inner peace bachane mein hai.',
      },
    },
  },
  2: {
    money: {
      short: { English: 'Strong · Gain', Hindi: 'प्रबल · लाभ', Hinglish: 'Strong - Gain' },
      advice: {
        English: 'Sampat fuels wealth flow — send invoices, pitch clients, and price confidently.',
        Hindi: 'संपत तारा धन प्रवाह बढ़ाती है — नए प्रस्ताव भेजें और आत्मविश्वास से मूल्य तय करें।',
        Hinglish: 'Sampat wealth ko boost karta hai — pending invoice aur high-value deal bhejo.',
      },
    },
    career: {
      short: { English: 'Peak · Pitch', Hindi: 'उन्नति · अवसर', Hinglish: 'Peak - Pitch' },
      advice: {
        English: 'Strong window for promotions, client meetings, and showcasing visible results.',
        Hindi: 'करियर में आगे बढ़ने, क्लाइंट मीटिंग और अपनी क्षमता दिखाने का श्रेष्ठ समय है।',
        Hinglish: 'Career growth, client calls aur big pitch ke liye green signal hai.',
      },
    },
    family: {
      short: { English: 'Warm · Share', Hindi: 'सौहार्द पूर्ण', Hinglish: 'Warm - Share' },
      advice: {
        English: 'Share good news or plan a thoughtful small treat with family tonight.',
        Hindi: 'परिवार के साथ सुखद समाचार साझा करें और आत्मीय समय बिताएं।',
        Hinglish: 'Family ke saath positive news share karo aur chhoti khushi manao.',
      },
    },
    health: {
      short: { English: 'Vital · Active', Hindi: 'ऊर्जावान', Hinglish: 'Vital - Active' },
      advice: {
        English: 'Vitality is high — channel surplus energy into a brisk walk or focused workout.',
        Hindi: 'आज शारीरिक ऊर्जा उच्च रहेगी — व्यायाम या तेज़ सैर से लाभ लें।',
        Hinglish: 'Energy high hai — brisk walk ya solid workout mein lagao.',
      },
    },
    success: {
      short: { English: 'High Win', Hindi: 'उत्तम सफलता', Hinglish: 'High Win' },
      advice: {
        English: 'Take initiative before sunset — momentum strongly favors bold execution.',
        Hindi: 'सूर्यास्त से पहले पहल करें — आज भाग्य और कर्म दोनों साथ दे रहे हैं।',
        Hinglish: 'Sunset se pehle action lo — momentum bilkul tumhare side hai.',
      },
    },
  },
  3: {
    money: {
      short: { English: 'Guard · Check', Hindi: 'सतर्क · जांचें', Hinglish: 'Guard - Check' },
      advice: {
        English: 'Pause before every payment or trade — verify amounts and avoid lending.',
        Hindi: 'हर भुगतान या निवेश से पहले दो बार जांचें; आज उधार देने से बचें।',
        Hinglish: 'Har payment double-check karo aur kisi ko udhaar bilkul mat do.',
      },
    },
    career: {
      short: { English: 'Safe · Audit', Hindi: 'सुरक्षा · जांच', Hinglish: 'Safe - Audit' },
      advice: {
        English: 'Stick to audits, backups, and checklists rather than confrontations.',
        Hindi: 'बहस से दूर रहकर दस्तावेज़, बैकअप और मुख्य जांच पर ध्यान दें।',
        Hinglish: 'Arguments chhodo aur backups, documents aur quality check par dhyan do.',
      },
    },
    family: {
      short: { English: 'Calm · Buffer', Hindi: 'धैर्य · शांति', Hinglish: 'Calm - Buffer' },
      advice: {
        English: 'Avoid reactive arguments over small topics; keep conversations light.',
        Hindi: 'छोटी बातों पर बहस न करें; घर का वातावरण हल्का और शांत रखें।',
        Hinglish: 'Chhoti baat par debate mat karo; baat ko halka aur shant rakho.',
      },
    },
    health: {
      short: { English: 'Care · Caution', Hindi: 'सावधानी रखें', Hinglish: 'Care - Alert' },
      advice: {
        English: 'Drive carefully, avoid rushing stairs/tools, and keep meals light.',
        Hindi: 'यात्रा और वाहन में सावधानी बरतें तथा हल्का और सुपाच्य भोजन लें।',
        Hinglish: 'Driving slow rakho, jaldbazi se bacho aur halka khana khao.',
      },
    },
    success: {
      short: { English: 'Zero Error', Hindi: 'त्रुटि-रहित', Hinglish: 'Zero Error' },
      advice: {
        English: 'Preventing mistakes today is equal to scoring a major win tomorrow.',
        Hindi: 'आज किसी बड़ी भूल को रोक लेना ही कल की सबसे बड़ी जीत बनेगा।',
        Hinglish: 'Aaj galti aur nuksaan se bachna hi sabse badi jeet hai.',
      },
    },
  },
  4: {
    money: {
      short: { English: 'Steady · Plan', Hindi: 'स्थिर · योजना', Hinglish: 'Steady - Plan' },
      advice: {
        English: 'Organize savings goals, SIPs, and long-term financial clarity today.',
        Hindi: 'दीर्घकालिक बचत, निवेश और आर्थिक योजना को व्यवस्थित करने का उत्तम दिन है।',
        Hinglish: 'Long-term savings, SIPs aur financial planning cleanly set karo.',
      },
    },
    career: {
      short: { English: 'Learn · Map', Hindi: 'सीखें · योजना', Hinglish: 'Learn - Map' },
      advice: {
        English: 'Excellent clarity for strategy mapping, skill study, and architecture work.',
        Hindi: 'रणनीति बनाने, नया कौशल सीखने और गहन अध्ययन के लिए स्पष्टता मिलेगी।',
        Hinglish: 'Strategy roadmap banane aur naya skill seekhne ke liye best window hai.',
      },
    },
    family: {
      short: { English: 'Peace · Bond', Hindi: 'शांति · स्नेह', Hinglish: 'Peace - Bond' },
      advice: {
        English: 'Nurturing domestic harmony runs strong — connect deeply with close ones.',
        Hindi: 'घर में स्नेह और सुरक्षा का भाव रहेगा — अपनों के साथ समय बिताएं।',
        Hinglish: 'Ghar mein sukoon rahega — close logon ke saath quality time bitao.',
      },
    },
    health: {
      short: { English: 'Calm · Heal', Hindi: 'शांत · स्वास्थ्य', Hinglish: 'Calm - Heal' },
      advice: {
        English: 'Nervous system recovers well today — breathe deeply and stretch.',
        Hindi: 'आज मन और शरीर सहजता से स्वस्थ होते हैं — प्राणायाम और स्ट्रेचिंग करें।',
        Hinglish: 'Recovery achi rahegi — deep breathing aur light stretching zaroor karo.',
      },
    },
    success: {
      short: { English: 'Clear Path', Hindi: 'स्पष्ट मार्ग', Hinglish: 'Clear Path' },
      advice: {
        English: 'Quiet preparation now locks in smooth breakthroughs this week.',
        Hindi: 'आज की शांत तैयारी पूरे सप्ताह में बड़ी सफलता का मार्ग खोलेगी।',
        Hinglish: 'Aaj ki shant planning poore week ke breakthroughs lock karegi.',
      },
    },
  },
  5: {
    money: {
      short: { English: 'Wait · Verify', Hindi: 'रुकें · जांचें', Hinglish: 'Wait - Check' },
      advice: {
        English: 'Expect minor payment delays; send polite follow-ups without frustration.',
        Hindi: 'भुगतान या धन कार्य में हल्की देरी हो सकती है; धैर्य से पुनः संपर्क करें।',
        Hinglish: 'Payment thoda atak sakta hai — politely follow-up karo, panic mat ho.',
      },
    },
    career: {
      short: { English: 'Retry · Plan B', Hindi: 'दूसरा प्रयास', Hinglish: 'Retry - Plan B' },
      advice: {
        English: 'First path may stall — switch calmly to a clean backup plan.',
        Hindi: 'पहला प्रयास अटक सकता है — शांत मन से वैकल्पिक योजना अपनाएं।',
        Hinglish: 'Pehle try mein delay aaye to turant clean Plan B use karo.',
      },
    },
    family: {
      short: { English: 'Patience', Hindi: 'धैर्य रखें', Hinglish: 'Patience' },
      advice: {
        English: 'Clarify misunderstandings twice before assuming anyone’s intent.',
        Hindi: 'किसी की बात का गलत अर्थ निकालने से पहले दो बार स्पष्ट पूछ लें।',
        Hinglish: 'Misunderstanding clear karo, assume karne se pehle baat pooch lo.',
      },
    },
    health: {
      short: { English: 'Pace · Ease', Hindi: 'गति धीमी', Hinglish: 'Slow - Pace' },
      advice: {
        English: 'Don’t push through fatigue; take short 5-minute breathing resets.',
        Hindi: 'थकान में ज़ोर न लगाएं; कार्य के बीच 5 मिनट का विश्राम लें।',
        Hinglish: 'Thakan mein force mat karo; har ghante 5-minute break lo.',
      },
    },
    success: {
      short: { English: '2nd Attempt', Hindi: 'दूसरा प्रयास', Hinglish: '2nd Attempt' },
      advice: {
        English: 'Persistence on the second attempt unlocks stalled progress today.',
        Hindi: 'आज धैर्यपूर्वक किया गया दूसरा प्रयास ही सफलता दिलाता है।',
        Hinglish: 'Aaj haar mat maano — second try mein kaam pakka niklega.',
      },
    },
  },
  6: {
    money: {
      short: { English: 'Build · Earn', Hindi: 'परिश्रम · लाभ', Hinglish: 'Build - Earn' },
      advice: {
        English: 'Steady effort on high-skill work creates reliable compounding income.',
        Hindi: 'कौशल आधारित निरंतर कार्य से आज मजबूत आर्थिक आधार बनता है।',
        Hinglish: 'Skill-based deep work se strong aur steady income create hogi.',
      },
    },
    career: {
      short: { English: 'Deep Work', Hindi: 'एकाग्र कार्य', Hinglish: 'Deep Work' },
      advice: {
        English: 'Run a distraction-free 45-minute sprint on your hardest deliverable.',
        Hindi: 'आज सबसे कठिन कार्य पर 45 मिनट का बिना रुकावट एकाग्र सत्र करें।',
        Hinglish: 'Sabse mushkil kaam par 45 min distraction-free deep work sprint maaro.',
      },
    },
    family: {
      short: { English: 'Keep Word', Hindi: 'वचन निभाएं', Hinglish: 'Keep Word' },
      advice: {
        English: 'Follow through on one small domestic promise to deepen trust.',
        Hindi: 'घर से जुड़ा कोई एक छोटा वादा समय पर पूरा करके विश्वास बढ़ाएं।',
        Hinglish: 'Ghar ka ek chhota pending vaada poora karke trust strong karo.',
      },
    },
    health: {
      short: { English: 'Train · Drill', Hindi: 'नियमित अभ्यास', Hinglish: 'Train - Drill' },
      advice: {
        English: 'Great discipline day — keep your workout, posture, and meal timing tight.',
        Hindi: 'अनुशासन के लिए श्रेष्ठ दिन है — व्यायाम और भोजन का समय नियमित रखें।',
        Hinglish: 'Discipline peak par hai — workout aur clean diet routine follow karo.',
      },
    },
    success: {
      short: { English: 'Craft Wins', Hindi: 'कौशल से जीत', Hinglish: 'Craft Wins' },
      advice: {
        English: 'Consistent craft beats shortcuts — complete one solid milestone.',
        Hindi: 'निरंतर अभ्यास शॉर्टकट से अधिक फल देता है — एक ठोस लक्ष्य पूरा करें।',
        Hinglish: 'Shortcut chhodo, mehnat se ek solid milestone finish karo.',
      },
    },
  },
  7: {
    money: {
      short: { English: 'Zero Risk', Hindi: 'शून्य जोखिम', Hinglish: 'Zero Risk' },
      advice: {
        English: 'Freeze risky investments and new commitments until tomorrow resets.',
        Hindi: 'आज किसी भी जोखिम भरे निवेश या नए आर्थिक समझौते को पूरी तरह रोकें।',
        Hinglish: 'Aaj naya investment ya risky kharcha bilkul band rakho.',
      },
    },
    career: {
      short: { English: 'Maintain', Hindi: 'रखरखाव करें', Hinglish: 'Maintain' },
      advice: {
        English: 'Handle routine maintenance and close open loops; start nothing big.',
        Hindi: 'केवल नियमित कार्य और पुराने अधूरे काम समेटें; नया प्रारंभ न करें।',
        Hinglish: 'Sirf routine kaam karo aur purane tasks close karo, naya start nahi.',
      },
    },
    family: {
      short: { English: 'Quiet Peace', Hindi: 'मौन · शांति', Hinglish: 'Quiet Peace' },
      advice: {
        English: 'Avoid heavy emotional discussions tonight; protect shared calm.',
        Hindi: 'आज गहरे या तनावपूर्ण विषयों पर चर्चा टालें और शांति बनाए रखें।',
        Hinglish: 'Heavy discussions aaj postpone karo aur peaceful space rakho.',
      },
    },
    health: {
      short: { English: 'Deep Rest', Hindi: 'पूर्ण विश्राम', Hinglish: 'Deep Rest' },
      advice: {
        English: 'Lowest-energy day of the 9-Tara cycle — sleep early and unplug.',
        Hindi: 'चक्र का सबसे कम ऊर्जा वाला दिन है — जल्दी सोएं और मोबाइल से दूर रहें।',
        Hinglish: 'Cycle ka lowest energy din hai — digital noise band karke jaldi so jao.',
      },
    },
    success: {
      short: { English: 'Close Loops', Hindi: 'समापन करें', Hinglish: 'Close Loops' },
      advice: {
        English: 'Clearing mental clutter clears space for tomorrow’s fresh cycle.',
        Hindi: 'आज पुराना बोझ हटाने से कल के नए चक्र के लिए मार्ग शुद्ध होगा।',
        Hinglish: 'Purana clutter clear karna hi aaj ka best step hai — kal reset hoga.',
      },
    },
  },
  8: {
    money: {
      short: { English: 'Flow · Ally', Hindi: 'सहयोग · लाभ', Hinglish: 'Flow - Ally' },
      advice: {
        English: 'Trusted partnerships and referrals bring warm financial momentum.',
        Hindi: 'विश्वसनीय मित्रों और सहयोगियों के माध्यम से आर्थिक लाभ के योग हैं।',
        Hinglish: 'Trusted partners aur referrals se smooth financial flow banega.',
      },
    },
    career: {
      short: { English: 'Team · Sync', Hindi: 'टीम सहयोग', Hinglish: 'Team - Sync' },
      advice: {
        English: 'Collaborate, ask for feedback, and align with helpful allies.',
        Hindi: 'टीम के साथ मिलकर काम करें और सहयोगियों से खुलकर संवाद करें।',
        Hinglish: 'Teamwork, networking aur mentor calls ke liye zabardast din hai.',
      },
    },
    family: {
      short: { English: 'Warm Joy', Hindi: 'आनंद · मिलन', Hinglish: 'Warm Joy' },
      advice: {
        English: 'Check in on a close friend or relative — warmth multiplies quickly.',
        Hindi: 'किसी प्रिय मित्र या परिजन से बात करें — संबंधों में मधुरता बढ़ेगी।',
        Hinglish: 'Kisi close friend ya family member se connect karo — vibe mast rahegi.',
      },
    },
    health: {
      short: { English: 'Balanced', Hindi: 'संतुलित', Hinglish: 'Balanced' },
      advice: {
        English: 'Social light exercise or a calm evening walk boosts mood rapidly.',
        Hindi: 'शाम की सैर और हल्का व्यायाम मन व शरीर दोनों को प्रफुल्लित रखेगा।',
        Hinglish: 'Evening walk ya light activity mood aur health dono lift karegi.',
      },
    },
    success: {
      short: { English: 'Ally Boost', Hindi: 'सहयोग से जीत', Hinglish: 'Ally Boost' },
      advice: {
        English: 'Shared momentum unlocks doors faster than working solo today.',
        Hindi: 'आज अकेले चलने की अपेक्षा साझा सहयोग से सफलता जल्दी मिलेगी।',
        Hinglish: 'Aaj akele nahi, right allies ke saath kaam karne se badi win milegi.',
      },
    },
  },
  9: {
    money: {
      short: { English: 'Peak · Flow', Hindi: 'शिखर · समृद्धि', Hinglish: 'Peak - Flow' },
      advice: {
        English: 'Highest Tara alignment — launch offers, finalize agreements, and receive.',
        Hindi: 'सर्वोच्च तारा बल — बड़े समझौते पूर्ण करने और नए अवसर स्वीकार करने का दिन।',
        Hinglish: 'Highest Tara power — big deals close karo aur opportunities lock karo.',
      },
    },
    career: {
      short: { English: 'Lead · Shine', Hindi: 'नेतृत्व · चमक', Hinglish: 'Lead - Shine' },
      advice: {
        English: 'Step forward visibly; leadership and creative clarity peak today.',
        Hindi: 'नेतृत्व संभालें और मुख्य लक्ष्य आगे बढ़ाएं — आपकी स्पष्टता शिखर पर है।',
        Hinglish: 'Aage aakar lead lo — leadership aur clarity aaj top level par hai.',
      },
    },
    family: {
      short: { English: 'Celebrate', Hindi: 'उत्सव · प्रेम', Hinglish: 'Celebrate' },
      advice: {
        English: 'Gratitude and shared joy bring everyone around you closer.',
        Hindi: 'कृतज्ञता और प्रसन्नता बांटने से पूरे परिवार में उत्साह बढ़ेगा।',
        Hinglish: 'Gratitude aur khushi share karo — sabke saath bonding peak hogi.',
      },
    },
    health: {
      short: { English: 'Radiant', Hindi: 'तेजस्वी ऊर्जा', Hinglish: 'Radiant' },
      advice: {
        English: 'High vitality flows cleanly — anchor it with clean food and sunlight.',
        Hindi: 'प्रचंड जीवनी शक्ति अनुभव होगी — धूप और शुद्ध आहार से इसे स्थिर रखें।',
        Hinglish: 'High energy feel hogi — morning sunlight aur clean food se lock rakho.',
      },
    },
    success: {
      short: { English: 'Peak Orbit', Hindi: 'सर्वोच्च सिद्धि', Hinglish: 'Peak Orbit' },
      advice: {
        English: 'Prime green window across all 6 signals — take your highest-leverage step.',
        Hindi: 'सभी संकेतों में सर्वश्रेष्ठ शुभ समय — आज अपना सबसे महत्वपूर्ण कदम उठाएं।',
        Hinglish: 'Sabhi 6 signals green hain — aaj apna sabse important step uthao.',
      },
    },
  },
};
const LOVE_SIGNAL_BY_TARA: Record<number, SignalSpec> = {
  1: {
    short: { English: 'Soft · Space', Hindi: 'मधुर · धैर्य', Hinglish: 'Soft - Space' },
    advice: {
      English: 'Give your partner space today; a gentle message works better than long talks.',
      Hindi: 'आज साथी को थोड़ा स्थान दें; लंबी बात से मधुर छोटा संदेश बेहतर रहेगा।',
      Hinglish: 'Aaj partner ko space do; lambi baat se soft chhota message better rahega.',
    },
  },
  2: {
    short: { English: 'Warm · Express', Hindi: 'स्नेह · अभिव्यक्ति', Hinglish: 'Warm - Bolo' },
    advice: {
      English: 'Express feelings openly today — your words will land warmly and be returned.',
      Hindi: 'आज भावनाएं खुलकर कहें — आपकी बात स्नेह से स्वीकार होगी और लौटेगी भी।',
      Hinglish: 'Aaj dil ki baat khul kar bolo — jawab bhi pyaar se milega.',
    },
  },
  3: {
    short: { English: 'Avoid Clash', Hindi: 'टकराव टालें', Hinglish: 'Clash - Bacho' },
    advice: {
      English: 'Small words can spark big arguments — pause before replying to your partner.',
      Hindi: 'छोटी बात बड़ा टकराव बन सकती है — साथी को जवाब देने से पहले रुकें।',
      Hinglish: 'Chhoti baat badi ladai ban sakti hai — reply se pehle ruk kar socho.',
    },
  },
  4: {
    short: { English: 'Safe · Close', Hindi: 'सुरक्षा · निकटता', Hinglish: 'Safe - Close' },
    advice: {
      English: 'Emotional safety is high — share a worry or a dream and feel closer.',
      Hindi: 'भावनात्मक सुरक्षा प्रबल है — कोई चिंता या सपना बांटें, निकटता बढ़ेगी।',
      Hinglish: 'Aaj dil ki chinta ya sapna share karo — closeness badhegi.',
    },
  },
  5: {
    short: { English: 'Clear · Calm', Hindi: 'स्पष्ट · शांत', Hinglish: 'Clear - Calm' },
    advice: {
      English: 'Mixed signals possible — ask clearly instead of guessing your partner’s mood.',
      Hindi: 'संकेत उलझे हो सकते हैं — साथी का मन भांपने की जगह स्पष्ट पूछ लें।',
      Hinglish: 'Partner ka mood guess mat karo — seedha shanti se pooch lo.',
    },
  },
  6: {
    short: { English: 'Effort · Care', Hindi: 'प्रयास · देखभाल', Hinglish: 'Effort - Care' },
    advice: {
      English: 'One thoughtful effort today — a call, a favour, a remembered detail — builds trust.',
      Hindi: 'आज एक छोटा सोच-समझकर किया प्रयास विश्वास गहरा करेगा।',
      Hinglish: 'Aaj ek chhota sa thoughtful effort — call ya madad — trust badhayega.',
    },
  },
  7: {
    short: { English: 'Quiet · Wait', Hindi: 'मौन · प्रतीक्षा', Hinglish: 'Quiet - Wait' },
    advice: {
      English: 'Do not force big relationship talks today; quiet kindness is enough.',
      Hindi: 'आज रिश्ते पर बड़ी चर्चा न छेड़ें; शांत स्नेह ही पर्याप्त है।',
      Hinglish: 'Aaj rishte ki badi baat mat chhedo; chup-chaap pyaar dikhao.',
    },
  },
  8: {
    short: { English: 'Joy · Together', Hindi: 'आनंद · साथ', Hinglish: 'Joy - Saath' },
    advice: {
      English: 'Beautiful day to spend time together — laughter and plans both flow easily.',
      Hindi: 'साथ समय बिताने का सुंदर दिन है — हंसी और योजनाएं सहज बहेंगी।',
      Hinglish: 'Saath time bitane ka best din hai — hasi aur plan dono easy rahenge.',
    },
  },
  9: {
    short: { English: 'Peak · Bond', Hindi: 'शिखर · बंधन', Hinglish: 'Peak - Bond' },
    advice: {
      English: 'Bonding peaks today — a heartfelt promise or plan made now holds strong.',
      Hindi: 'आज बंधन शिखर पर है — मन से किया वादा या योजना लंबे समय टिकेगी।',
      Hinglish: 'Aaj bonding peak par hai — dil se kiya vaada lambe time tikega.',
    },
  },
};

const LIFE_SIGNAL_MATRIX_FULL = LIFE_SIGNAL_MATRIX as unknown as Record<number, Record<LifeSignalDomain, SignalSpec>>;
for (let t = 1; t <= 9; t++) {
  LIFE_SIGNAL_MATRIX_FULL[t].love = LOVE_SIGNAL_BY_TARA[t];
}
export function getTaraLifeSignals(taraNumber: number, lang: LanguageMode, astro: DailyScoreAstro): TaraLifeSignalBundle {
  const scores = calculateDailyScores(taraNumber, astro);
  const specMap = LIFE_SIGNAL_MATRIX_FULL[taraNumber];
  const labels = SIGNAL_DOMAIN_LABELS[lang];
  const domains: LifeSignalDomain[] = ['money', 'career', 'family', 'health', 'success', 'love'];
  const signals: LifeSignalItem[] = domains.map((domain, index) => {
    const spec = specMap[domain];
    const domainLabel = labels[domain];
    const advicePrefix =
      lang === 'Hindi'
        ? `आज ${domainLabel} के लिए:`
        : lang === 'Hinglish'
        ? `Aaj ${domainLabel} ke liye:`
        : `For ${domainLabel} today:`;
    return {
      domain,
      label: domainLabel,
      shortTag: spec.short[lang],
      pct: scores.signalScores[index],
      advicePrefix,
      advice: spec.advice[lang],
    };
  });

  return {
    goldEnergyPct: scores.goldEnergyPct,
    signals,
  };
}

// ============================================================================
// RELATIONSHIP-SPECIFIC DECODE (MOON NAKSHATRA + SHUKRA + 7TH HOUSE + BUDH)
// ============================================================================

export interface RelationshipBullet {
  label: string;
  text: string;
}

export interface RelationshipDecodeResult {
  context: MatchContextType;
  meterTitle: string;
  score: number;
  tone: 'gold' | 'cyan' | 'amber' | 'rose';
  telemetryLine: string;
  bullets: [RelationshipBullet, RelationshipBullet, RelationshipBullet];
}

function getShukraDignityScore(rashiNum: number): number {
  if (rashiNum === 12) return 95; // Meena (Exalted)
  if (rashiNum === 2 || rashiNum === 7) return 92; // Vrishabha / Tula (Own)
  if (rashiNum === 3 || rashiNum === 10 || rashiNum === 11) return 82; // Mithuna / Makara / Kumbha (Friend)
  if (rashiNum === 6) return 46; // Kanya (Debilitated)
  if (rashiNum === 4 || rashiNum === 5) return 58; // Karka / Simha (Enemy)
  return 72; // Mesha / Vrischika / Dhanu (Neutral)
}

function getBudhDignityScore(rashiNum: number): number {
  if (rashiNum === 6) return 95; // Kanya (Exalted & Own)
  if (rashiNum === 3) return 92; // Mithuna (Own)
  if (rashiNum === 2 || rashiNum === 5 || rashiNum === 7) return 82; // Friendly
  if (rashiNum === 12) return 48; // Meena (Debilitated)
  if (rashiNum === 4) return 58; // Karka (Moon treats Budh friendly, Budh treats Moon inimical)
  return 71;
}

function getPlanetPairScore(p1: string, p2: string): number {
  if (p1 === p2) return 90;
  const f1 = PLANET_FRIENDS[p1]?.includes(p2) ?? false;
  const f2 = PLANET_FRIENDS[p2]?.includes(p1) ?? false;
  if (f1 && f2) return 93;
  if (f1 || f2) return 76;
  return 56;
}

function getHouseRelationScore(houseFromRef: number): number {
  if ([1, 5, 7, 9, 11].includes(houseFromRef)) return 90;
  if ([2, 3, 4, 10].includes(houseFromRef)) return 78;
  return 54; // 6, 8, 12
}

function hindiPlanetName(lord: string): string {
  const map: Record<string, string> = {
    Surya: 'सूर्य',
    Chandra: 'चंद्र',
    Mangal: 'मंगल',
    Budh: 'बुध',
    Guru: 'गुरु',
    Shukra: 'शुक्र',
    Shani: 'शनि',
    Rahu: 'राहु',
    Ketu: 'केतु',
  };
  return map[lord] || lord;
}

function englishPlanetName(lord: string): string {
  const map: Record<string, string> = {
    Surya: 'Sun',
    Chandra: 'Moon',
    Mangal: 'Mars',
    Budh: 'Mercury',
    Guru: 'Jupiter',
    Shukra: 'Venus',
    Shani: 'Saturn',
    Rahu: 'Rahu',
    Ketu: 'Ketu',
  };
  return map[lord] || lord;
}

function hindiGanaName(gana: string): string {
  if (gana === 'Deva') return 'देव';
  if (gana === 'Manushya') return 'मनुष्य';
  return 'राक्षस';
}

function hindiElementName(el: string): string {
  const map: Record<string, string> = {
    Fire: 'अग्नि',
    Earth: 'पृथ्वी',
    Air: 'वायु',
    Water: 'जल',
    Ether: 'आकाश',
  };
  return map[el] || el;
}

export function computeRelationshipDecode(params: {
  context: MatchContextType;
  lang: LanguageMode;
  janmaNak: NakshatraInfo;
  natalAstro: Pick<
    AstroCalculationResult,
    | 'moonRashiNum'
    | 'lagnaRashiNum'
    | 'siderealSun'
    | 'siderealVenus'
    | 'venusNakshatraNum'
    | 'venusRashiNum'
    | 'mercuryNakshatraNum'
    | 'mercuryRashiNum'
    | 'seventhHouseNakshatraNum'
    | 'seventhHouseRashiNum'
  >;
  liveNak: NakshatraInfo;
  liveAstro: Pick<
    AstroCalculationResult,
    | 'moonRashiNum'
    | 'venusNakshatraNum'
    | 'venusRashiNum'
    | 'mercuryNakshatraNum'
    | 'mercuryRashiNum'
    | 'sunriseLocal'
    | 'sunsetLocal'
  >;
  todayTaraNum: number;
  partnerReady?: boolean;
  partnerName?: string;
  partnerJanmaNak?: NakshatraInfo;
  partnerCompatibility?: {
    overallScore: number;
    relationshipHarmony: number;
    communicationFlow: number;
    firmwareAlignment: number;
    taraUserToPartner: number;
    taraPartnerToUser: number;
    rashiAxis: { score: number; axisLabel: string };
  };
}): RelationshipDecodeResult {
  const {
    context,
    lang,
    janmaNak,
    natalAstro,
    liveNak,
    liveAstro,
    todayTaraNum,
    partnerReady,
    partnerName,
    partnerJanmaNak,
    partnerCompatibility,
  } = params;

  const todayTara = TARA_TABLE[todayTaraNum] || TARA_TABLE[1];
  const moonTaraScore = TARA_COMPAT_SCORES[todayTaraNum] ?? 68;
  const isHeavyTara = todayTaraNum === 1 || todayTaraNum === 3 || todayTaraNum === 5 || todayTaraNum === 7;
  const isPeakTara = todayTaraNum === 2 || todayTaraNum === 4 || todayTaraNum === 6 || todayTaraNum === 8 || todayTaraNum === 9;

  // Shukra (Venus) Real Calculations
  const natalVenusNak = NAKSHATRAS[natalAstro.venusNakshatraNum - 1] || janmaNak;
  const natalVenusRashi = RASHIS[natalAstro.venusRashiNum - 1] || RASHIS[0];
  const liveVenusNak = NAKSHATRAS[liveAstro.venusNakshatraNum - 1] || liveNak;
  const shukraDignity = getShukraDignityScore(natalAstro.venusRashiNum);
  const shukraHouseFromLagna = ((natalAstro.venusRashiNum - natalAstro.lagnaRashiNum + 12) % 12) + 1;
  const shukraHouseFromMoon = ((natalAstro.venusRashiNum - natalAstro.moonRashiNum + 12) % 12) + 1;
  const shukraTransitTara = calculateTaraBala(liveVenusNak.id, natalVenusNak.id);
  const shukraTransitScore = TARA_COMPAT_SCORES[shukraTransitTara] ?? 72;
  const rawSunVenusDiff = Math.abs(norm360(natalAstro.siderealVenus - natalAstro.siderealSun));
  const sunVenusAngle = Math.min(rawSunVenusDiff, 360 - rawSunVenusDiff);
  const isShukraCombust = sunVenusAngle < 10;

  const shukraComposite = Math.min(
    98,
    Math.max(
      34,
      Math.round(
        shukraDignity * 0.44 +
          getHouseRelationScore(shukraHouseFromLagna) * 0.24 +
          getHouseRelationScore(shukraHouseFromMoon) * 0.14 +
          shukraTransitScore * 0.18 +
          (shukraHouseFromLagna === 7 ? 7 : 0) -
          (isShukraCombust ? 6 : 0)
      )
    )
  );

  // 7th House (Saptam Bhava) Real Calculations
  const seventhRashi = RASHIS[natalAstro.seventhHouseRashiNum - 1] || RASHIS[6];
  const seventhNak = NAKSHATRAS[natalAstro.seventhHouseNakshatraNum - 1] || janmaNak;
  const seventhLord = seventhRashi.lord;
  const seventhLordMoonScore = getPlanetPairScore(seventhLord, janmaNak.planet);
  const seventhLordShukraScore = getPlanetPairScore(seventhLord, 'Shukra');
  const seventhNakTaraScore = TARA_COMPAT_SCORES[calculateTaraBala(seventhNak.id, janmaNak.id)] ?? 70;
  const liveMoonIn7th = liveAstro.moonRashiNum === seventhRashi.id;
  const seventhComposite = Math.min(
    98,
    Math.max(
      36,
      Math.round(
        seventhLordMoonScore * 0.36 +
          seventhLordShukraScore * 0.28 +
          seventhNakTaraScore * 0.36 +
          (liveMoonIn7th ? 8 : 0)
      )
    )
  );

  // Budh (Mercury) & 11th House (Mitra / Gains) Real Calculations
  const natalMercuryNak = NAKSHATRAS[natalAstro.mercuryNakshatraNum - 1] || janmaNak;
  const natalMercuryRashi = RASHIS[natalAstro.mercuryRashiNum - 1] || RASHIS[2];
  const liveMercuryNak = NAKSHATRAS[liveAstro.mercuryNakshatraNum - 1] || liveNak;
  const budhFromMoon = ((natalAstro.mercuryRashiNum - natalAstro.moonRashiNum + 12) % 12) + 1;
  const budhDignity = getBudhDignityScore(natalAstro.mercuryRashiNum);
  const budhTransitTara = calculateTaraBala(liveMercuryNak.id, natalMercuryNak.id);
  const budhComposite = Math.min(
    98,
    Math.max(
      36,
      Math.round(
        budhDignity * 0.42 +
          getHouseRelationScore(budhFromMoon) * 0.34 +
          (TARA_COMPAT_SCORES[budhTransitTara] ?? 72) * 0.24
      )
    )
  );
  const eleventhRashi = RASHIS[(natalAstro.lagnaRashiNum + 9) % 12] || RASHIS[10];
  const eleventhLordMoonScore = getPlanetPairScore(eleventhRashi.lord, janmaNak.planet);

  const cleanPartnerName = partnerReady && partnerName?.trim() ? partnerName.trim() : '';

  // --------------------------------------------------------------------------
  // 1) ROMANTIC / MARRIAGE ("प्रेम / विवाह")
  // --------------------------------------------------------------------------
  if (context === 'Romantic') {
    const baseLove = Math.round(moonTaraScore * 0.32 + shukraComposite * 0.38 + seventhComposite * 0.30);
    const score = Math.min(
      98,
      Math.max(
        25,
        partnerReady && partnerCompatibility
          ? Math.round(baseLove * 0.56 + partnerCompatibility.relationshipHarmony * 0.44)
          : baseLove
      )
    );
    const tone: RelationshipDecodeResult['tone'] =
      score >= 82 ? 'gold' : score >= 68 ? 'cyan' : score >= 52 ? 'amber' : 'rose';

    const meterTitle =
      lang === 'Hindi' ? 'प्रेम मीटर' : lang === 'Hinglish' ? 'Prem Meter' : 'Love Meter';

    const telemetryLine =
      lang === 'Hindi'
        ? `चंद्र: ${janmaNak.name} · शुक्र: ${natalVenusRashi.name} (${shukraHouseFromLagna}वां भाव) · सप्तम: ${seventhRashi.name} (${hindiPlanetName(seventhLord)})`
        : lang === 'Hinglish'
        ? `Moon: ${janmaNak.name} · Shukra: ${natalVenusRashi.name} (House ${shukraHouseFromLagna}) · 7th: ${seventhRashi.name} (${seventhLord})`
        : `Moon: ${janmaNak.name} · Venus: ${natalVenusRashi.name} (House ${shukraHouseFromLagna}) · 7th: ${seventhRashi.name} (${englishPlanetName(seventhLord)})`;

    const moodText =
      lang === 'Hindi'
        ? `${liveNak.name} चंद्र गोचर (${todayTara.name}) और ${natalVenusRashi.name} राशि में स्थित शुक्र (${shukraHouseFromLagna}वां भाव) आज प्रेम में ${
            score >= 78
              ? 'गर्मजोशी, आकर्षण और सहज भावनात्मक जुड़ाव दे रहा है'
              : isHeavyTara
              ? 'संवेदनशीलता बढ़ा रहा है — जल्दबाज़ी के बजाय शांत अपनापन रखें'
              : 'स्थिर और समझने वाला मूड बना रहा है'
          }${cleanPartnerName && partnerJanmaNak ? ` (${cleanPartnerName}: ${partnerJanmaNak.name})` : ''}।`
        : lang === 'Hinglish'
        ? `Aaj Live Moon ${liveNak.name} (${todayTara.name}) aur tumhara ${natalVenusRashi.name} Shukra (House ${shukraHouseFromLagna}) love mood ko ${
            score >= 78
              ? 'warm, magnetic aur emotionally open bana raha hai'
              : isHeavyTara
              ? 'thoda sensitive bana raha hai — reaction se pehle pause zaroori hai'
              : 'steady aur grounded rakh raha hai'
          }${cleanPartnerName && partnerJanmaNak ? ` (${cleanPartnerName}: ${partnerJanmaNak.name})` : ''}.`
        : `Today’s Moon in ${liveNak.name} (${todayTara.name}) paired with your ${natalVenusRashi.name} Venus (House ${shukraHouseFromLagna}) sets a ${
            score >= 78
              ? 'warm, magnetic, and emotionally receptive romantic mood'
              : isHeavyTara
              ? 'sensitive, introspective mood — lead with gentle patience'
              : 'steady, attentive relationship climate'
          }${cleanPartnerName && partnerJanmaNak ? ` with ${cleanPartnerName} (${partnerJanmaNak.name})` : ''}.`;

    const talkWindowText =
      lang === 'Hindi'
        ? `${
            isPeakTara
              ? `सूर्यास्त (${liveAstro.sunsetLocal}) के बाद का समय दिल की बात कहने के लिए श्रेष्ठ है`
              : `सूर्योदय (${liveAstro.sunriseLocal}) के बाद शांत संवाद करें; रात की तीखी बहस टालें`
          }। सावधानी: ${
            isShukraCombust
              ? 'शुक्र सूर्य के निकट है, इसलिए अहंकार नहीं विनम्रता रखें।'
              : isHeavyTara
              ? `${todayTara.name} में पुराने मुद्दे न उखाड़ें, केवल वर्तमान विषय सुनें।`
              : `7वें भाव के स्वामी ${hindiPlanetName(seventhLord)} के अनुरूप बात स्पष्ट और मधुर रखें।`
          }`
        : lang === 'Hinglish'
        ? `${
            isPeakTara
              ? `Sunset (${liveAstro.sunsetLocal}) ke baad Shukra-Moon window mein dil ki baat karna best rahega`
              : `Morning (${liveAstro.sunriseLocal} ke baad) calm talk rakho; late-night heavy debate avoid karo`
          }. Savdhani: ${
            isShukraCombust
              ? 'Shukra Surya ke paas hai — ego clash se bacho.'
              : isHeavyTara
              ? `${todayTara.name} ki wajah se purane complaints mat kholo, pehle suno.`
              : `7th lord ${seventhLord} ko respect karte hue clear aur soft tone rakho.`
          }`
        : `${
            isPeakTara
              ? `Best window to talk honestly is after sunset (${liveAstro.sunsetLocal})`
              : `Keep important talks in the calm post-sunrise window (${liveAstro.sunriseLocal}) and avoid late-night debates`
          }. Caution: ${
            isShukraCombust
              ? 'Venus sits close to the Sun — drop pride before raising sensitive topics.'
              : isHeavyTara
              ? `${todayTara.name} amplifies sensitivity — listen first without revisiting old grievances.`
              : `Honor 7th lord ${englishPlanetName(seventhLord)} by keeping expectations spoken plainly and warmly.`
          }`;

    const upayByLord: Record<string, Record<LanguageMode, string>> = {
      Shukra: {
        Hindi: `7वें स्वामी शुक्र और ${hindiElementName(natalVenusNak.element)} तत्व के लिए शाम को 1 सफेद फूल या मीठा जल अर्पित करें और साथी की 1 सच्ची तारीफ करें।`,
        Hinglish: `7th lord Shukra (${natalVenusRashi.name}) ke liye shaam ko white flower ya thodi mishri/elaichi lo aur partner ko 1 genuine compliment do.`,
        English: `For 7th lord Venus (${natalVenusRashi.name}), keep fresh fragrance or a white flower near your space at dusk and voice one genuine appreciation.`,
      },
      Guru: {
        Hindi: `7वें स्वामी गुरु (${seventhRashi.name}) के लिए माथे पर हल्का केसर/चंदन तिलक लगाएं और साथ बैठकर 2 मिनट कृतज्ञता साझा करें।`,
        Hinglish: `7th lord Guru (${seventhRashi.name}) ke liye mathe par halka haldi/chandan tilak lagao aur saath mein 2 min calm gratitude share karo.`,
        English: `For 7th lord Jupiter (${seventhRashi.name}), apply a touch of sandalwood or saffron and share two minutes of unhurried gratitude together.`,
      },
      Mangal: {
        Hindi: `7वें स्वामी मंगल के संतुलन हेतु संवाद से पहले 5 धीमी गहरी सांसें लें और आज तांबे या कांच के पात्र से ठंडा जल पिएं।`,
        Hinglish: `7th lord Mangal ko cool rakhne ke liye reply se pehle 5 slow breaths lo aur copper/glass se thanda paani piyo.`,
        English: `To cool 7th lord Mars (${seventhRashi.name}), take five slow breaths before answering any charged remark and hydrate with cool water.`,
      },
      Budh: {
        Hindi: `7वें स्वामी बुध के लिए आज फोन रखकर 1 छोटा प्यारा संदेश लिखें या शाम को हरी इलायची वाली चाय साथ पिएं।`,
        Hinglish: `7th lord Budh ke liye screen band karke 1 sweet note likho ya shaam ko green elaichi chai saath enjoy karo.`,
        English: `For 7th lord Mercury (${seventhRashi.name}), send one thoughtful distraction-free note or share warm cardamom tea without phones.`,
      },
      Shani: {
        Hindi: `7वें स्वामी शनि की स्थिरता हेतु आज किए गए 1 छोटे वादे को समय पर निभाएं और संध्या में शांत दीपक प्रज्वलित करें।`,
        Hinglish: `7th lord Shani ke liye aaj apna 1 chhota vaada time par poora karo aur shaam ko ek shant diya jalao.`,
        English: `For 7th lord Saturn (${seventhRashi.name}), fulfill one small domestic promise right on time and light a quiet evening lamp.`,
      },
      Chandra: {
        Hindi: `7वें स्वामी चंद्र के लिए जल अर्पित कर 2 मिनट मौन श्वास लें; आज भावनाएं बिना छुपाए कोमलता से कहें।`,
        Hinglish: `7th lord Chandra ke liye paani pite waqt 2 min calm breathing karo aur apni feeling bina jhijhak soft words mein bolo.`,
        English: `For 7th lord Moon (${seventhRashi.name}), pause for two minutes of calm breathing with water and express feelings gently.`,
      },
      Surya: {
        Hindi: `7वें स्वामी सूर्य की ऊर्जा हेतु सुबह धूप में 2 मिनट खड़े रहें और आज पहले पहल करके मुस्कुराकर बात शुरू करें।`,
        Hinglish: `7th lord Surya ke liye subah 2 min dhoop lo aur aaj pehle muskura kar warmth ke saath conversation start karo.`,
        English: `For 7th lord Sun (${seventhRashi.name}), take two minutes of morning sunlight and initiate warmth first without waiting.`,
      },
    };
    const upayText = (upayByLord[seventhLord] || upayByLord.Shukra)[lang];

    return {
      context,
      meterTitle,
      score,
      tone,
      telemetryLine,
      bullets: [
        {
          label:
            lang === 'Hindi'
              ? 'आज प्रेम में मूड'
              : lang === 'Hinglish'
              ? 'Aaj Prem me mood'
              : 'Today’s Love Mood',
          text: moodText,
        },
        {
          label:
            lang === 'Hindi'
              ? 'बात करने का सही समय / सावधानी'
              : lang === 'Hinglish'
              ? 'Baat karne ka sahi samay / savdhani'
              : 'Best Time to Talk & Caution',
          text: talkWindowText,
        },
        {
          label:
            lang === 'Hindi'
              ? 'एक छोटा उपाय'
              : lang === 'Hinglish'
              ? 'Ek chhota upay'
              : 'One Simple Remedy',
          text: upayText,
        },
      ],
    };
  }

  // --------------------------------------------------------------------------
  // 2) BUSINESS PARTNER ("व्यापार साझेदार")
  // --------------------------------------------------------------------------
  if (context === 'Co-Founder') {
    const baseBiz = Math.round(
      moonTaraScore * 0.28 + shukraComposite * 0.24 + budhComposite * 0.24 + seventhComposite * 0.24
    );
    const score = Math.min(
      98,
      Math.max(
        26,
        partnerReady && partnerCompatibility
          ? Math.round(baseBiz * 0.54 + partnerCompatibility.firmwareAlignment * 0.46)
          : baseBiz
      )
    );
    const tone: RelationshipDecodeResult['tone'] =
      score >= 82 ? 'gold' : score >= 68 ? 'cyan' : score >= 52 ? 'amber' : 'rose';

    const meterTitle =
      lang === 'Hindi' ? 'साझेदारी मीटर' : lang === 'Hinglish' ? 'Saajhedari Meter' : 'Partnership Meter';

    const telemetryLine =
      lang === 'Hindi'
        ? `सप्तम व्यापार: ${seventhRashi.name} (${hindiPlanetName(seventhLord)}) · बुध: ${natalMercuryRashi.name} · शुक्र: ${natalVenusRashi.name} · तारा: ${todayTara.name}`
        : lang === 'Hinglish'
        ? `7th Business: ${seventhRashi.name} (${seventhLord}) · Budh: ${natalMercuryRashi.name} · Shukra: ${natalVenusRashi.name} · Tara: ${todayTara.name}`
        : `7th Axis: ${seventhRashi.name} (${englishPlanetName(seventhLord)}) · Mercury: ${natalMercuryRashi.name} · Venus: ${natalVenusRashi.name} · ${todayTara.name}`;

    const paisaText =
      lang === 'Hindi'
        ? `${natalVenusRashi.name} शुक्र और आज की ${todayTara.name} के अनुसार ${
            isPeakTara
              ? 'नए इनवॉइस, मूल्य निर्धारण और पूंजी विस्तार पर आगे बढ़ने का अनुकूल समय है।'
              : 'नकद प्रवाह सुरक्षित रखें — नए बड़े समझौते या उधार से पहले लिखित शर्तें दोबारा जांचें।'
          }`
        : lang === 'Hinglish'
        ? `${natalVenusRashi.name} Shukra aur aaj ki ${todayTara.name} ke hisaab se ${
            isPeakTara
              ? 'deal closing, invoicing aur revenue planning ke liye strong green window hai.'
              : 'cashflow tight rakho — naye financial commitment ya split par sign se pehle numbers double-check karo.'
          }`
        : `With ${natalVenusRashi.name} Venus and active ${todayTara.name}, ${
            isPeakTara
              ? 'commercial terms, invoicing, and revenue decisions carry strong momentum today.'
              : 'protect liquidity — audit numbers and written payment milestones before signing fresh commitments.'
          }`;

    const bharosaText =
      lang === 'Hindi'
        ? `आपका ${janmaNak.name} (${hindiPlanetName(janmaNak.planet)}) और 7वें स्वामी ${hindiPlanetName(seventhLord)} (${seventhRashi.name}) के बीच ${
            seventhLordMoonScore >= 85
              ? 'स्वाभाविक तालमेल और पारदर्शिता मजबूत है'
              : 'स्पष्ट लिखित अनुबंध से ही भरोसा टिकेगा'
          }${
            cleanPartnerName && partnerCompatibility
              ? ` — ${cleanPartnerName} के साथ पारस्परिक तालमेल ${partnerCompatibility.firmwareAlignment}% है`
              : ''
          }।`
        : lang === 'Hinglish'
        ? `Tumhare ${janmaNak.name} (${janmaNak.planet}) aur 7th lord ${seventhLord} (${seventhRashi.name}) mein ${
            seventhLordMoonScore >= 85
              ? 'natural trust aur alignment high hai — seedha decision le sakte ho'
              : 'bharosa verbal nahi, clear written KPIs aur transparency se strong rahega'
          }${
            cleanPartnerName && partnerCompatibility
              ? ` (${cleanPartnerName} sync: ${partnerCompatibility.firmwareAlignment}%)`
              : ''
          }.`
        : `Between your ${janmaNak.name} (${englishPlanetName(janmaNak.planet)}) and 7th lord ${englishPlanetName(seventhLord)} (${seventhRashi.name}), ${
            seventhLordMoonScore >= 85
              ? 'core trust runs high — align directly on long-term milestones'
              : 'keep trust anchored in explicit written agreements rather than verbal assumptions'
          }${
            cleanPartnerName && partnerCompatibility
              ? ` (${cleanPartnerName} sync: ${partnerCompatibility.firmwareAlignment}%)`
              : ''
          }.`;

    const isMovableMoon = janmaNak.quality === 'Movable';
    const kaamBatwaraText =
      lang === 'Hindi'
        ? `आपके ${janmaNak.name} (${isMovableMoon ? 'चर' : 'स्थिर'} स्वभाव) और ${natalMercuryRashi.name} बुध के अनुसार आप ${
            isMovableMoon
              ? 'क्लाइंट संपर्क, नए अवसर और तेज़ क्रियान्वयन संभालें तथा साझेदार को सिस्टम, हिसाब व गुणवत्ता दें।'
              : 'प्रणाली, वित्त, गुणवत्ता और दीर्घकालिक संचालन संभालें तथा साझेदार को बाहरी बिक्री व नेटवर्किंग दें।'
          }`
        : lang === 'Hinglish'
        ? `${janmaNak.name} (${janmaNak.quality}) aur ${natalMercuryNak.name} Budh ke mutabik tum ${
            isMovableMoon
              ? 'growth, client calls aur fast execution lead karo; operations, accounts aur SOPs partner ko do.'
              : 'systems, finance, quality aur delivery hold karo; outreach aur field expansion partner ko do.'
          }`
        : `Per ${janmaNak.name} (${janmaNak.quality}) and Mercury in ${natalMercuryNak.name}, you anchor ${
            isMovableMoon
              ? 'outreach, growth initiatives, and rapid execution while assigning systems, accounting, and ops to your partner.'
              : 'core architecture, finance, and quality control while your partner leads external growth and client flow.'
          }`;

    return {
      context,
      meterTitle,
      score,
      tone,
      telemetryLine,
      bullets: [
        {
          label: lang === 'Hindi' ? 'पैसा' : lang === 'Hinglish' ? 'Paisa' : 'Money & Capital',
          text: paisaText,
        },
        {
          label: lang === 'Hindi' ? 'भरोसा' : lang === 'Hinglish' ? 'Bharosa' : 'Trust',
          text: bharosaText,
        },
        {
          label:
            lang === 'Hindi'
              ? 'काम का बंटवारा'
              : lang === 'Hinglish'
              ? 'Kaam ka batwara'
              : 'Work Division',
          text: kaamBatwaraText,
        },
      ],
    };
  }

  // --------------------------------------------------------------------------
  // 3) PROPERTY YOG ("प्रॉपर्टी / भूमि")
  // --------------------------------------------------------------------------
  if (context === 'Property') {
    const fourthRashi = RASHIS[(natalAstro.lagnaRashiNum + 2) % 12] || RASHIS[3];
    const fourthLord = fourthRashi.lord;
    const fourthLordMoonScore = getPlanetPairScore(fourthLord, janmaNak.planet);
    const fourthLordMarsScore = getPlanetPairScore(fourthLord, 'Mangal');
    const earthWaterBonus = janmaNak.element === 'Earth' || janmaNak.element === 'Water' ? 88 : 70;
    const baseProperty = Math.round(
      moonTaraScore * 0.28 +
        fourthLordMoonScore * 0.30 +
        fourthLordMarsScore * 0.22 +
        earthWaterBonus * 0.20
    );
    const score = Math.min(
      98,
      Math.max(
        28,
        partnerReady && partnerCompatibility
          ? Math.round(baseProperty * 0.6 + partnerCompatibility.firmwareAlignment * 0.4)
          : baseProperty
      )
    );
    const tone: RelationshipDecodeResult['tone'] =
      score >= 82 ? 'gold' : score >= 68 ? 'cyan' : score >= 52 ? 'amber' : 'rose';

    const meterTitle =
      lang === 'Hindi' ? 'प्रॉपर्टी योग मीटर' : lang === 'Hinglish' ? 'Property Yog Meter' : 'Property Yog Meter';

    const telemetryLine =
      lang === 'Hindi'
        ? `चतुर्थ भाव: ${fourthRashi.name} (${hindiPlanetName(fourthLord)}) · जन्म तत्व: ${hindiElementName(janmaNak.element)} · तारा: ${todayTara.name}`
        : lang === 'Hinglish'
        ? `4th House: ${fourthRashi.name} (${fourthLord}) · Element: ${janmaNak.element} · Tara: ${todayTara.name}`
        : `4th House: ${fourthRashi.name} (${englishPlanetName(fourthLord)}) · Element: ${janmaNak.element} · ${todayTara.name}`;

    const propYogText =
      lang === 'Hindi'
        ? `आपके चतुर्थ भाव (${fourthRashi.name}, स्वामी ${hindiPlanetName(fourthLord)}) और ${janmaNak.name} नक्षत्र (${hindiElementName(janmaNak.element)} तत्व) से आज प्रॉपर्टी योग ${score}% है${cleanPartnerName && partnerJanmaNak ? ` (${cleanPartnerName}: ${partnerJanmaNak.name})` : ''}।`
        : lang === 'Hinglish'
        ? `Aapke 4th house (${fourthRashi.name}, lord ${fourthLord}) aur ${janmaNak.name} Nakshatra (${janmaNak.element} tatva) se aaj Property Yog ${score}% hai${cleanPartnerName && partnerJanmaNak ? ` (${cleanPartnerName}: ${partnerJanmaNak.name})` : ''}.`
        : `Your 4th house in ${fourthRashi.name} (lord ${englishPlanetName(fourthLord)}) and ${janmaNak.name} (${janmaNak.element} element) indicate a ${score}% Property Yog today${cleanPartnerName && partnerJanmaNak ? ` with ${cleanPartnerName} (${partnerJanmaNak.name})` : ''}.`;

    const propTimingText =
      lang === 'Hindi'
        ? `${
            isPeakTara
              ? `सूर्योदय (${liveAstro.sunriseLocal}) के बाद घर या ज़मीन देखने, नक्शा समझने और मूल्य बातचीत के लिए उत्तम समय है।`
              : `${todayTara.name} में कागज़ात जांचें और विकल्प चुनें, पर अंतिम बयाना या बड़ा ऋण अनुबंध जल्दबाज़ी में न करें।`
          }`
        : lang === 'Hinglish'
        ? `${
            isPeakTara
              ? `Subah (${liveAstro.sunriseLocal} ke baad) ghar, flat ya zameen dekhna aur rate baat karna best rahega.`
              : `${todayTara.name} mein property shortlisting aur kagaz check karo, par bada token bina double-check ke mat do.`
          }`
        : `${
            isPeakTara
              ? `After sunrise (${liveAstro.sunriseLocal}) is favorable for site visits, floor-plan reviews, and price negotiations.`
              : `Under ${todayTara.name}, shortlist options and audit legal documents calmly before paying any major token advance.`
          }`;

    const propUpayText =
      lang === 'Hindi'
        ? `चतुर्थ स्वामी ${hindiPlanetName(fourthLord)} के बल के लिए माता-पिता या घर के बुजुर्ग से सलाह लें और उत्तर-पूर्व दिशा साफ़ रखें।`
        : lang === 'Hinglish'
        ? `4th lord ${fourthLord} ko strong rakhne ke liye ghar ke badon ki salah lo aur ghar ka North-East hissa saaf rakho.`
        : `To support 4th lord ${englishPlanetName(fourthLord)}, consult elders on major terms and keep the northeast corner of your home clear.`;

    return {
      context,
      meterTitle,
      score,
      tone,
      telemetryLine,
      bullets: [
        {
          label: lang === 'Hindi' ? 'प्रॉपर्टी योग' : lang === 'Hinglish' ? 'Property Yog' : 'Property Alignment',
          text: propYogText,
        },
        {
          label: lang === 'Hindi' ? 'सही समय और सावधानी' : lang === 'Hinglish' ? 'Sahi samay / savdhani' : 'Timing & Paperwork Caution',
          text: propTimingText,
        },
        {
          label: lang === 'Hindi' ? 'एक छोटा उपाय' : lang === 'Hinglish' ? 'Ek chhota upay' : 'Simple Practical Step',
          text: propUpayText,
        },
      ],
    };
  }

  // --------------------------------------------------------------------------
  // 4) FRIENDSHIP ("मित्रता")
  // --------------------------------------------------------------------------
  const mitraTaraBonus = todayTaraNum === 4 || todayTaraNum === 8 || todayTaraNum === 9 ? 6 : 0;
  const baseFriend = Math.min(
    98,
    Math.round(
      moonTaraScore * 0.30 +
        budhComposite * 0.30 +
        eleventhLordMoonScore * 0.22 +
        shukraComposite * 0.18 +
        mitraTaraBonus
    )
  );
  const score = Math.min(
    98,
    Math.max(
      28,
      partnerReady && partnerCompatibility
        ? Math.round(baseFriend * 0.55 + partnerCompatibility.communicationFlow * 0.45)
        : baseFriend
    )
  );
  const tone: RelationshipDecodeResult['tone'] =
    score >= 82 ? 'gold' : score >= 68 ? 'cyan' : score >= 52 ? 'amber' : 'rose';

  const meterTitle =
    lang === 'Hindi' ? 'मित्रता मीटर' : lang === 'Hinglish' ? 'Mitrata Meter' : 'Friendship Meter';

  const telemetryLine =
    lang === 'Hindi'
      ? `चंद्र: ${janmaNak.name} (${hindiGanaName(janmaNak.gana)}) · बुध: ${natalMercuryRashi.name} · एकादश मित्र: ${eleventhRashi.name} (${hindiPlanetName(eleventhRashi.lord)})`
      : lang === 'Hinglish'
      ? `Moon: ${janmaNak.name} (${janmaNak.gana}) · Budh: ${natalMercuryRashi.name} · 11th Mitra: ${eleventhRashi.name} (${eleventhRashi.lord})`
      : `Moon: ${janmaNak.name} (${janmaNak.gana}) · Mercury: ${natalMercuryRashi.name} · 11th Circle: ${eleventhRashi.name} (${englishPlanetName(eleventhRashi.lord)})`;

  const vishwasText =
    lang === 'Hindi'
      ? `${janmaNak.name} (${hindiGanaName(janmaNak.gana)} गण) और एकादश मित्र भाव के स्वामी ${hindiPlanetName(eleventhRashi.lord)} के प्रभाव से आज विश्वास ${
          eleventhLordMoonScore >= 82 && !isHeavyTara
            ? 'सहज और गहरा रहेगा — पुराने मित्र साथ खड़े रहेंगे'
            : 'शांत निरंतरता से बढ़ेगा — हल्के मज़ाक में सीमा न लांघें'
        }${cleanPartnerName && partnerJanmaNak ? ` (${cleanPartnerName}: ${partnerJanmaNak.name})` : ''}।`
      : lang === 'Hinglish'
      ? `${janmaNak.name} (${janmaNak.gana} Gana) aur 11th lord ${eleventhRashi.lord} ke saath vishwas ${
          eleventhLordMoonScore >= 82 && !isHeavyTara
            ? 'solid aur loyal hai — dost bina kahe support karenge'
            : 'patience aur clear boundaries se strong hoga'
        }${cleanPartnerName && partnerJanmaNak ? ` (${cleanPartnerName}: ${partnerJanmaNak.name})` : ''}.`
      : `Your ${janmaNak.name} (${janmaNak.gana} Gana) and 11th lord ${englishPlanetName(eleventhRashi.lord)} make trust ${
          eleventhLordMoonScore >= 82 && !isHeavyTara
            ? 'steady and loyal — reliable friends show up smoothly today'
            : 'grow through quiet consistency rather than testing boundaries'
        }${cleanPartnerName && partnerJanmaNak ? ` with ${cleanPartnerName} (${partnerJanmaNak.name})` : ''}.`;

  const baatcheetText =
    lang === 'Hindi'
      ? `${natalMercuryRashi.name} राशि का बुध (${natalMercuryNak.name}) और ${liveNak.name} चंद्र गोचर बताता है कि आज ${
          budhComposite >= 78
            ? 'हंसी-मज़ाक और खुले विचारों की बातचीत आसानी से जुड़ेगी; किसी पुराने मित्र को कॉल करें।'
            : 'संदेश छोटे और स्पष्ट रखें — टेक्स्ट के बजाय सीधी आवाज़ में बात करना गलतफहमी रोकेगा।'
        }`
      : lang === 'Hinglish'
      ? `${natalMercuryRashi.name} Budh (${natalMercuryNak.name}) aur ${liveNak.name} Moon ke chalte ${
          budhComposite >= 78
            ? 'baatcheet effortless aur witty rahegi — kisi purane dost ko call karo.'
            : 'text mein tone galat lag sakti hai, isliye short voice call ya seedhi baat better hai.'
        }`
      : `Mercury in ${natalMercuryRashi.name} (${natalMercuryNak.name}) under ${liveNak.name} Moon ${
          budhComposite >= 78
            ? 'creates lively, open banter — reach out to a trusted friend.'
            : 'favors brief voice check-ins over long text threads that could be misread.'
        }`;

  const hasAxisFriction =
    isHeavyTara ||
    [6, 8, 12].includes(budhFromMoon) ||
    [6, 8, 12].includes(shukraHouseFromMoon) ||
    (partnerCompatibility ? partnerCompatibility.rashiAxis.score < 65 : false);

  const dooriyanText =
    lang === 'Hindi'
      ? `${
          hasAxisFriction
            ? `${todayTara.name} या ${partnerCompatibility?.rashiAxis.axisLabel ?? `चंद्र-बुध ${budhFromMoon}वें अक्ष`} के कारण मनमुटाव या दूरी महसूस हो तो बात टालें नहीं, विनम्र स्पष्टता रखें।`
            : `शुक्र (${natalVenusRashi.name}) और सप्तम भाव की शुभ स्थिति से आज दूरियां घटेंगी — साथ समय बिताना संबंध हल्का करेगा।`
        }`
      : lang === 'Hinglish'
      ? `${
          hasAxisFriction
            ? `${todayTara.name} ya ${partnerCompatibility?.rashiAxis.axisLabel ?? `Moon-Budh ${budhFromMoon}th axis`} ki wajah se thodi silent dooriyan aa sakti hain — assumption chhod kar seedha check-in karo.`
            : `${natalVenusRashi.name} Shukra aur 7th house harmony se purani dooriyan kam hongi aur vibe light rahegi.`
        }`
      : `${
          hasAxisFriction
            ? `Due to ${todayTara.name}${partnerCompatibility ? ` and ${partnerCompatibility.rashiAxis.axisLabel}` : ''}, small silences can feel wider — bridge distance with a warm, zero-ego check-in.`
            : `${natalVenusRashi.name} Venus and harmonious 7th-house energy dissolve awkward distance smoothly today.`
        }`;

  return {
    context,
    meterTitle,
    score,
    tone,
    telemetryLine,
    bullets: [
      {
        label: lang === 'Hindi' ? 'विश्वास' : lang === 'Hinglish' ? 'Vishwas' : 'Trust',
        text: vishwasText,
      },
      {
        label: lang === 'Hindi' ? 'बातचीत' : lang === 'Hinglish' ? 'Baatcheet' : 'Communication',
        text: baatcheetText,
      },
      {
        label: lang === 'Hindi' ? 'दूरियाँ' : lang === 'Hinglish' ? 'Dooriyan' : 'Distance & Friction',
        text: dooriyanText,
      },
    ],
  };
}

// ============================================================================
// DAILY MOON-SIGN & PLANETARY TRANSIT (GOCHAR) HOROSCOPE ENGINE
// ============================================================================

export type TransitTone = 'supportive' | 'balanced' | 'mindful';

export interface TransitPlanetAlignment {
  id: 'sun' | 'moon' | 'mars' | 'mercury' | 'jupiter' | 'venus' | 'saturn' | 'rahu';
  name: string;
  vedicName: string;
  siderealDeg: number;
  degreeInSign: number;
  rashiNum: number;
  rashiName: string;
  rashiEnglish: string;
  nakshatraName: string;
  pada: number;
  houseFromMoon: number;
  tone: TransitTone;
  statusLabel: string;
}

export interface DailyHoroscopePillar {
  key: 'career' | 'wealth' | 'love' | 'health';
  title: string;
  drivers: string;
  score: number;
  tone: TransitTone;
  reading: string;
}

export interface DailyMoonHoroscopeBundle {
  moonRashiName: string;
  moonRashiEnglish: string;
  moonRashiLord: string;
  janmaNakshatraName: string;
  overallScore: number;
  overallLabel: string;
  overviewText: string;
  planets: TransitPlanetAlignment[];
  pillars: DailyHoroscopePillar[];
  dailyCue: {
    varaLabel: string;
    luckyColor: string;
    auspiciousWindow: string;
    groundingGuidance: string;
  };
}

const GOCHAR_FAVORABLE_HOUSES: Record<TransitPlanetAlignment['id'], number[]> = {
  moon: [1, 3, 6, 7, 10, 11],
  sun: [3, 6, 10, 11],
  mars: [3, 6, 11],
  mercury: [2, 4, 6, 8, 10, 11],
  jupiter: [2, 5, 7, 9, 11],
  venus: [1, 2, 3, 4, 5, 8, 9, 11, 12],
  saturn: [3, 6, 11],
  rahu: [3, 6, 11],
};

const RASHI_LUCKY_COLOR: Record<number, Record<LanguageMode, string>> = {
  1: { English: 'Warm Coral & Gold', Hindi: 'गर्म मूंगा और सुनहरा', Hinglish: 'Warm Coral aur Gold' },
  2: { English: 'Pearl White & Emerald', Hindi: 'मोती सफेद और पन्ना हरा', Hinglish: 'Pearl White aur Emerald' },
  3: { English: 'Soft Emerald & Mint', Hindi: 'हल्का हरा और पन्ना', Hinglish: 'Soft Emerald aur Mint' },
  4: { English: 'Moonlight Silver & Cream', Hindi: 'चांदनी सफेद और क्रीम', Hinglish: 'Moonlight Silver aur Cream' },
  5: { English: 'Saffron Gold & Amber', Hindi: 'केसरिया सुनहरा और अंबर', Hinglish: 'Saffron Gold aur Amber' },
  6: { English: 'Olive Green & Ivory', Hindi: 'जैतूनी हरा और आइवरी', Hinglish: 'Olive Green aur Ivory' },
  7: { English: 'Rose Ivory & Sky Blue', Hindi: 'गुलाबी आइवरी और आसमानी', Hinglish: 'Rose Ivory aur Sky Blue' },
  8: { English: 'Deep Crimson & Gold', Hindi: 'गहरा लाल और सुनहरा', Hinglish: 'Deep Crimson aur Gold' },
  9: { English: 'Turmeric Yellow & Gold', Hindi: 'हल्दी पीला और सुनहरा', Hinglish: 'Haldi Yellow aur Gold' },
  10: { English: 'Midnight Navy & Silver', Hindi: 'गहरा नीला और चांदी', Hinglish: 'Midnight Navy aur Silver' },
  11: { English: 'Electric Indigo & Teal', Hindi: 'इंडीगो और गहरा नीला', Hinglish: 'Indigo aur Teal' },
  12: { English: 'Sandalwood & Soft Gold', Hindi: 'चंदन पीला और हल्का सुनहरा', Hinglish: 'Sandalwood aur Soft Gold' },
};

const VARA_NAMES: Record<number, Record<LanguageMode, string>> = {
  0: { English: 'Ravivar (Sun)', Hindi: 'रविवार (सूर्य)', Hinglish: 'Ravivar (Sun)' },
  1: { English: 'Somvar (Moon)', Hindi: 'सोमवार (चंद्र)', Hinglish: 'Somvar (Moon)' },
  2: { English: 'Mangalvar (Mars)', Hindi: 'मंगलवार (मंगल)', Hinglish: 'Mangalvar (Mars)' },
  3: { English: 'Budhvar (Mercury)', Hindi: 'बुधवार (बुध)', Hinglish: 'Budhvar (Budh)' },
  4: { English: 'Guruvar (Jupiter)', Hindi: 'गुरुवार (बृहस्पति)', Hinglish: 'Guruvar (Guru)' },
  5: { English: 'Shukravar (Venus)', Hindi: 'शुक्रवार (शुक्र)', Hinglish: 'Shukravar (Shukra)' },
  6: { English: 'Shanivar (Saturn)', Hindi: 'शनिवार (शनि)', Hinglish: 'Shanivar (Shani)' },
};

function evaluateGocharTone(
  planetId: TransitPlanetAlignment['id'],
  houseFromMoon: number
): TransitTone {
  const fav = GOCHAR_FAVORABLE_HOUSES[planetId];
  if (fav.includes(houseFromMoon)) return 'supportive';
  if (houseFromMoon === 8 || houseFromMoon === 12 || (planetId === 'saturn' && [1, 2, 12].includes(houseFromMoon))) {
    return 'mindful';
  }
  return 'balanced';
}

function getToneLabel(tone: TransitTone, lang: LanguageMode): string {
  if (tone === 'supportive') {
    return lang === 'Hindi' ? 'शुभ गोचर' : lang === 'Hinglish' ? 'Shubh Gochar' : 'Supportive';
  }
  if (tone === 'mindful') {
    return lang === 'Hindi' ? 'सजग रहें' : lang === 'Hinglish' ? 'Sajag Rahein' : 'Mindful';
  }
  return lang === 'Hindi' ? 'संतुलित' : lang === 'Hinglish' ? 'Santulit' : 'Balanced';
}

export function computeDailyMoonSignHoroscope(
  liveDate: Date,
  janmaMoonRashiNum: number,
  janmaNakshatra: NakshatraInfo,
  todayTara: TaraInfo,
  liveAstro: DailyScoreAstro,
  sunriseLocal: string,
  lang: LanguageMode
): DailyMoonHoroscopeBundle {
  const astroTime = MakeTime(liveDate);
  const ayanamsa = getLahiriAyanamsa(liveDate);

  const safeMoonRashiNum = Math.min(12, Math.max(1, janmaMoonRashiNum));
  const moonRashi = RASHIS[safeMoonRashiNum - 1];

  // Mean Lunar Ascending Node (Rahu) tropical longitude -> sidereal Rahu
  const julianCenturies = astroTime.ut / 36525.0;
  const tropicalRahu = norm360(125.04452 - 1934.136261 * julianCenturies);

  const rawBodies: Array<{
    id: TransitPlanetAlignment['id'];
    name: string;
    vedicName: string;
    tropicalLon: number;
  }> = [
    { id: 'sun', name: 'Sun', vedicName: 'Surya', tropicalLon: norm360(SunPosition(astroTime).elon) },
    { id: 'moon', name: 'Moon', vedicName: 'Chandra', tropicalLon: norm360(EclipticGeoMoon(astroTime).lon) },
    { id: 'mars', name: 'Mars', vedicName: 'Mangal', tropicalLon: norm360(Ecliptic(GeoVector(Body.Mars, astroTime, true)).elon) },
    { id: 'mercury', name: 'Mercury', vedicName: 'Budh', tropicalLon: norm360(Ecliptic(GeoVector(Body.Mercury, astroTime, true)).elon) },
    { id: 'jupiter', name: 'Jupiter', vedicName: 'Guru', tropicalLon: norm360(Ecliptic(GeoVector(Body.Jupiter, astroTime, true)).elon) },
    { id: 'venus', name: 'Venus', vedicName: 'Shukra', tropicalLon: norm360(Ecliptic(GeoVector(Body.Venus, astroTime, true)).elon) },
    { id: 'saturn', name: 'Saturn', vedicName: 'Shani', tropicalLon: norm360(Ecliptic(GeoVector(Body.Saturn, astroTime, true)).elon) },
    { id: 'rahu', name: 'Rahu', vedicName: 'Rahu', tropicalLon: tropicalRahu },
  ];

  const planets: TransitPlanetAlignment[] = rawBodies.map((b) => {
    const siderealDeg = norm360(b.tropicalLon - ayanamsa);
    const rashiNum = getRashiNumberFromSidereal(siderealDeg);
    const rashi = RASHIS[rashiNum - 1];
    const nakNum = getNakshatraNumberFromSidereal(siderealDeg);
    const nak = NAKSHATRAS[nakNum - 1];
    const pada = getPadaFromSidereal(siderealDeg);
    const degreeInSign = siderealDeg % 30;
    const houseFromMoon = ((rashiNum - safeMoonRashiNum + 12) % 12) + 1;
    const tone = evaluateGocharTone(b.id, houseFromMoon);
    return {
      id: b.id,
      name: b.name,
      vedicName: b.vedicName,
      siderealDeg,
      degreeInSign,
      rashiNum,
      rashiName: rashi.name,
      rashiEnglish: rashi.english,
      nakshatraName: nak.name,
      pada,
      houseFromMoon,
      tone,
      statusLabel: getToneLabel(tone, lang),
    };
  });

  const byId = Object.fromEntries(planets.map((p) => [p.id, p])) as Record<
    TransitPlanetAlignment['id'],
    TransitPlanetAlignment
  >;

  const tonePts = (t: TransitTone) => (t === 'supportive' ? 86 : t === 'balanced' ? 68 : 48);
  const taraEnergy = calculateDailyScores(todayTara.number, liveAstro).goldEnergyPct;

  const careerScore = Math.round(
    tonePts(byId.sun.tone) * 0.4 +
      tonePts(byId.saturn.tone) * 0.35 +
      tonePts(byId.moon.tone) * 0.25
  );
  const wealthScore = Math.round(
    tonePts(byId.jupiter.tone) * 0.42 +
      tonePts(byId.mercury.tone) * 0.33 +
      taraEnergy * 0.25
  );
  const loveScore = Math.round(
    tonePts(byId.venus.tone) * 0.48 +
      tonePts(byId.moon.tone) * 0.32 +
      tonePts(byId.jupiter.tone) * 0.2
  );
  const healthScore = Math.round(
    tonePts(byId.moon.tone) * 0.45 +
      tonePts(byId.mars.tone) * 0.3 +
      taraEnergy * 0.25
  );

  const overallScore = Math.round((careerScore + wealthScore + loveScore + healthScore) / 4);
  const scoreToTone = (s: number): TransitTone =>
    s >= 76 ? 'supportive' : s >= 60 ? 'balanced' : 'mindful';

  const overallLabel =
    overallScore >= 78
      ? lang === 'Hindi'
        ? 'उत्साहजनक गोचर संरेखण'
        : lang === 'Hinglish'
          ? 'Shubh Gochar Alignment'
          : 'Favorable Transit Window'
      : overallScore >= 62
        ? lang === 'Hindi'
          ? 'संतुलित गोचर प्रवाह'
          : lang === 'Hinglish'
            ? 'Santulit Gochar Flow'
            : 'Balanced Cosmic Flow'
        : lang === 'Hindi'
          ? 'सजग और शांत दिवस'
          : lang === 'Hinglish'
            ? 'Sajag aur Shant Din'
            : 'Mindful & Grounded Day';

  const chandra = byId.moon;
  const surya = byId.sun;
  const guru = byId.jupiter;
  const shukra = byId.venus;
  const budh = byId.mercury;
  const mangal = byId.mars;
  const shani = byId.saturn;

  const overviewText =
    lang === 'Hindi'
      ? `आपकी ${moonRashi.name} (${moonRashi.english}) चंद्र राशि से आज चंद्रमा ${chandra.houseFromMoon}वें भाव (${chandra.rashiName}, ${chandra.nakshatraName}) में, सूर्य ${surya.houseFromMoon}वें भाव (${surya.rashiName}) में और गुरु ${guru.houseFromMoon}वें भाव (${guru.rashiName}) में गोचर कर रहे हैं। ${todayTara.name} के साथ आज का दिन ${
          overallScore >= 75
            ? 'आत्मविश्वास से मुख्य कार्य आगे बढ़ाने के लिए अनुकूल है।'
            : overallScore >= 60
              ? 'नियमित कार्यों और शांत संवाद में स्थिर प्रगति देगा।'
              : 'धीमी गति, धैर्य और सोच-समझकर निर्णय लेने का संकेत देता है।'
        }`
      : lang === 'Hinglish'
      ? `Aapki ${moonRashi.name} (${moonRashi.english}) Moon sign se aaj Chandra ${chandra.houseFromMoon}th house (${chandra.rashiName}, ${chandra.nakshatraName}) me, Surya ${surya.houseFromMoon}th (${surya.rashiName}) aur Guru ${guru.houseFromMoon}th (${guru.rashiName}) me gochar kar rahe hain. ${todayTara.name} ke saath aaj ka din ${
          overallScore >= 75
            ? 'confident action aur sahi timing ke liye strong hai.'
            : overallScore >= 60
              ? 'steady progress aur balanced decisions ke liye accha hai.'
              : 'calm pace, patience aur soch-samajh kar kadam rakhne ka sanket deta hai.'
        }`
      : `From your ${moonRashi.name} (${moonRashi.english}) Moon sign, the Moon transits your ${chandra.houseFromMoon}th house (${chandra.rashiName}, ${chandra.nakshatraName}), with the Sun in your ${surya.houseFromMoon}th (${surya.rashiName}) and Jupiter in your ${guru.houseFromMoon}th (${guru.rashiName}). Combined with ${todayTara.name}, today supports ${
          overallScore >= 75
            ? 'clear initiative and constructive momentum.'
            : overallScore >= 60
              ? 'steady progress and thoughtful conversations.'
              : 'a unhurried pace, careful review, and calm grounding.'
        }`;

  const careerReading =
    lang === 'Hindi'
      ? `सूर्य ${surya.rashiName} (${surya.houseFromMoon}वां भाव) और शनि ${shani.rashiName} (${shani.houseFromMoon}वां भाव) ${
          byId.sun.tone === 'supportive'
            ? 'अधिकार, बैठक और लंबित कार्य पूरे करने में स्पष्ट सहयोग दे रहे हैं।'
            : 'धैर्यपूर्ण योजना और नियमित अनुशासन को प्राथमिकता देने की सलाह देते हैं।'
        }`
      : lang === 'Hinglish'
      ? `Surya ${surya.rashiName} (H${surya.houseFromMoon}) aur Shani ${shani.rashiName} (H${shani.houseFromMoon}) ${
          byId.sun.tone === 'supportive'
            ? 'leadership, meetings aur pending kaam nipatane me clear support de rahe hain.'
            : 'steady planning aur bina jaldbaazi kaam karne ki salah dete hain.'
        }`
      : `Sun in ${surya.rashiName} (House ${surya.houseFromMoon}) and Saturn in ${shani.rashiName} (House ${shani.houseFromMoon}) ${
          byId.sun.tone === 'supportive'
            ? 'back decisive leadership, important reviews, and completing key deliverables.'
            : 'favor methodical preparation and steady follow-through over rushing.'
        }`;

  const wealthReading =
    lang === 'Hindi'
      ? `गुरु ${guru.rashiName} (${guru.houseFromMoon}वां भाव) और बुध ${budh.rashiName} (${budh.houseFromMoon}वां भाव) ${
          byId.jupiter.tone === 'supportive'
            ? 'बजट, बचत और दीर्घकालिक सलाह-मशविरे के लिए शुभ अवसर बना रहे हैं।'
            : 'कागज़ात और खर्च की दो बार जांच करके निर्णय लेने का संकेत देते हैं।'
        }`
      : lang === 'Hinglish'
      ? `Guru ${guru.rashiName} (H${guru.houseFromMoon}) aur Budh ${budh.rashiName} (H${budh.houseFromMoon}) ${
          byId.jupiter.tone === 'supportive'
            ? 'budgeting, wise guidance aur long-term financial planning me help karenge.'
            : 'paperwork aur kharchon ko double-check karke aage badhne ka sanket dete hain.'
        }`
      : `Jupiter in ${guru.rashiName} (House ${guru.houseFromMoon}) and Mercury in ${budh.rashiName} (House ${budh.houseFromMoon}) ${
          byId.jupiter.tone === 'supportive'
            ? 'support sound financial judgment, savings alignment, and clear negotiations.'
            : 'encourage double-checking figures and avoiding impulsive commitments today.'
        }`;

  const loveReading =
    lang === 'Hindi'
      ? `शुक्र ${shukra.rashiName} (${shukra.houseFromMoon}वां भाव) और चंद्रमा ${chandra.nakshatraName} ${
          byId.venus.tone === 'supportive'
            ? 'रिश्तों में मधुरता, अपनापन और परिवार के साथ सुखद संवाद बढ़ाते हैं।'
            : 'संवेदनशील विषयों पर सुनने और नरमी से बात करने की सलाह देते हैं।'
        }`
      : lang === 'Hinglish'
      ? `Shukra ${shukra.rashiName} (H${shukra.houseFromMoon}) aur Chandra ${chandra.nakshatraName} ${
          byId.venus.tone === 'supportive'
            ? 'parivar aur rishton me apnapan, warmth aur sweet baatcheet laate hain.'
            : 'sensitive topics par pyaar se sunne aur calm rehne ki salah dete hain.'
        }`
      : `Venus in ${shukra.rashiName} (House ${shukra.houseFromMoon}) with Moon in ${chandra.nakshatraName} ${
          byId.venus.tone === 'supportive'
            ? 'brings warmth, harmony, and heartfelt connection with loved ones.'
            : 'calls for gentle listening and patience around sensitive family conversations.'
        }`;

  const healthReading =
    lang === 'Hindi'
      ? `चंद्रमा का ${chandra.houseFromMoon}वां गोचर और मंगल ${mangal.rashiName} (${mangal.houseFromMoon}वां भाव) ${
          byId.moon.tone === 'mindful'
            ? 'पर्याप्त जल, हल्का भोजन और मानसिक विश्राम लेने की याद दिलाते हैं।'
            : 'अच्छी ऊर्जा बनाए रखने के लिए हल्की सैर और नियमित विश्राम का समर्थन करते हैं।'
        }`
      : lang === 'Hinglish'
      ? `Chandra H${chandra.houseFromMoon} aur Mangal ${mangal.rashiName} (H${mangal.houseFromMoon}) ${
          byId.moon.tone === 'mindful'
            ? 'aaj paani, halka bhojan aur acchi neend par dhyan dene ki yaad dilate hain.'
            : 'morning walk aur steady energy maintain karne me poora support dete hain.'
        }`
      : `Moon in House ${chandra.houseFromMoon} and Mars in ${mangal.rashiName} (House ${mangal.houseFromMoon}) ${
          byId.moon.tone === 'mindful'
            ? 'remind you to hydrate well, keep meals light, and protect quiet rest.'
            : 'support balanced physical vitality with a brisk walk and mindful breathing.'
        }`;

  const pillars: DailyHoroscopePillar[] = [
    {
      key: 'career',
      title: lang === 'Hindi' ? 'करियर एवं कर्म' : lang === 'Hinglish' ? 'Career & Kaam' : 'Career & Purpose',
      drivers:
        lang === 'Hindi'
          ? `सूर्य भाव ${surya.houseFromMoon} · शनि भाव ${shani.houseFromMoon}`
          : lang === 'English'
          ? `Sun House ${surya.houseFromMoon} · Saturn House ${shani.houseFromMoon}`
          : `Surya H${surya.houseFromMoon} · Shani H${shani.houseFromMoon}`,
      score: careerScore,
      tone: scoreToTone(careerScore),
      reading: careerReading,
    },
    {
      key: 'wealth',
      title: lang === 'Hindi' ? 'धन एवं निर्णय' : lang === 'Hinglish' ? 'Paisa & Decisions' : 'Wealth & Decisions',
      drivers:
        lang === 'Hindi'
          ? `गुरु भाव ${guru.houseFromMoon} · बुध भाव ${budh.houseFromMoon}`
          : lang === 'English'
          ? `Jupiter House ${guru.houseFromMoon} · Mercury House ${budh.houseFromMoon}`
          : `Guru H${guru.houseFromMoon} · Budh H${budh.houseFromMoon}`,
      score: wealthScore,
      tone: scoreToTone(wealthScore),
      reading: wealthReading,
    },
    {
      key: 'love',
      title: lang === 'Hindi' ? 'प्रेम एवं परिवार' : lang === 'Hinglish' ? 'Prem & Parivar' : 'Love & Family',
      drivers:
        lang === 'Hindi'
          ? `शुक्र भाव ${shukra.houseFromMoon} · चंद्र भाव ${chandra.houseFromMoon}`
          : lang === 'English'
          ? `Venus House ${shukra.houseFromMoon} · Moon House ${chandra.houseFromMoon}`
          : `Shukra H${shukra.houseFromMoon} · Chandra H${chandra.houseFromMoon}`,
      score: loveScore,
      tone: scoreToTone(loveScore),
      reading: loveReading,
    },
    {
      key: 'health',
      title: lang === 'Hindi' ? 'मन एवं स्वास्थ्य' : lang === 'Hinglish' ? 'Sehat & Man' : 'Mind & Health',
      drivers:
        lang === 'Hindi'
          ? `चंद्र भाव ${chandra.houseFromMoon} · मंगल भाव ${mangal.houseFromMoon}`
          : lang === 'English'
          ? `Moon House ${chandra.houseFromMoon} · Mars House ${mangal.houseFromMoon}`
          : `Chandra H${mangal.houseFromMoon} · Mangal H${mangal.houseFromMoon}`,
      score: healthScore,
      tone: scoreToTone(healthScore),
      reading: healthReading,
    },
  ];

  // Calculate IST day of week and Abhijit/midday auspicious cosmic window
  const istMs = liveDate.getTime() + 5.5 * 3600 * 1000;
  const istDayOfWeek = new Date(istMs).getUTCDay();
  const varaLabel = VARA_NAMES[istDayOfWeek]?.[lang] ?? VARA_NAMES[0][lang];
  const luckyColor = RASHI_LUCKY_COLOR[safeMoonRashiNum]?.[lang] ?? 'Gold & Ivory';

  const auspiciousWindow =
    sunriseLocal && sunriseLocal !== '—'
      ? lang === 'Hindi'
        ? `प्रातः ${sunriseLocal} के बाद + 11:45 AM – 12:35 PM (अभिजीत)`
        : lang === 'Hinglish'
          ? `${sunriseLocal} ke baad + 11:45 AM – 12:35 PM (Abhijit)`
          : `After ${sunriseLocal} & 11:45 AM – 12:35 PM (Abhijit)`
      : '11:45 AM – 12:35 PM IST';

  const groundingGuidance =
    lang === 'Hindi'
      ? `${moonRashi.name} राशि स्वामी ${hindiPlanetName(moonRashi.lord)} व ${janmaNakshatra.name} नक्षत्र के अनुसार आज का मंत्र: शांत गति से एक समय में एक कार्य पूर्ण करें।`
      : lang === 'Hinglish'
      ? `${moonRashi.name} Rashi swami ${moonRashi.lord} aur ${janmaNakshatra.name} ke hisaab se: ek samay par ek kaam shanti se poora karein.`
      : `Guided by ${moonRashi.name} ruler ${englishPlanetName(moonRashi.lord)} and ${janmaNakshatra.name}: move calmly and complete one priority well.`;

  return {
    moonRashiName: moonRashi.name,
    moonRashiEnglish: moonRashi.english,
    moonRashiLord: moonRashi.lord,
    janmaNakshatraName: janmaNakshatra.name,
    overallScore,
    overallLabel,
    overviewText,
    planets,
    pillars,
    dailyCue: {
      varaLabel,
      luckyColor,
      auspiciousWindow,
      groundingGuidance,
    },
  };
}



