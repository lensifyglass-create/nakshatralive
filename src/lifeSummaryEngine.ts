import {
  GOLD_ENERGY_BY_TARA,
  NAKSHATRAS,
  RASHIS,
  TARA_TABLE,
  calculateTaraBala,
  getAstroLongitudes,
  type GoalType,
  type LanguageMode,
  type NakshatraInfo,
  type PdfReportType,
  type PlanId,
} from './nakshatraData';

export interface PlanDefinition {
  id: PlanId;
  priceInr: number;
  durationDays: number | null;
  popular?: boolean;
  name: Record<LanguageMode, string>;
  priceBadge: Record<LanguageMode, string>;
  subtitle: Record<LanguageMode, string>;
  features: Record<LanguageMode, string[]>;
  ctaLabel: Record<LanguageMode, string>;
}

export const PLAN_CATALOG: Record<PlanId, PlanDefinition> = {
  free: {
    id: 'free',
    priceInr: 0,
    durationDays: null,
    name: {
      English: 'Free Plan',
      Hindi: 'निःशुल्क प्लान',
      Hinglish: 'Free Plan',
    },
    priceBadge: {
      English: '₹0 · Always Free',
      Hindi: '₹0 · हमेशा मुफ्त',
      Hinglish: '₹0 · Always Free',
    },
    subtitle: {
      English: 'Daily live Moon, Tara guidance, and 108 Beads tracker',
      Hindi: 'रोज़ का लाइव Moon, Tara मार्गदर्शन और 108 माला अभ्यास',
      Hinglish: 'Daily Live Moon, Tara guidance aur 108 Beads tracker',
    },
    features: {
      English: [
        'Daily Today Tara + 1 Action + Live Moon',
        '108 Beads Habit Loop + 4 Purushartha Doors',
        '3-Layer Birth Nakshatra + Lagna + Sun',
        'Hindi / English / Hinglish UI & Audio',
      ],
      Hindi: [
        'दैनिक Tara + आज का 1 कार्य + लाइव Moon',
        '108 माला अभ्यास चक्र + 4 पुरुषार्थ द्वार',
        'जन्म नक्षत्र + लग्न + सूर्य गणना',
        'हिन्दी / अंग्रेज़ी / हिंग्लिश भाषा और ऑडियो',
      ],
      Hinglish: [
        'Daily Aaj ki Tara + 1 Action + Live Moon',
        '108 Beads Habit Loop + 4 Purushartha Doors',
        '3-Layer Janma Nakshatra + Lagna + Sun',
        'Hindi / English / Hinglish UI aur Audio',
      ],
    },
    ctaLabel: {
      English: 'Current Free Tier',
      Hindi: 'वर्तमान निःशुल्क प्लान',
      Hinglish: 'Current Free Plan',
    },
  },
  one_time: {
    id: 'one_time',
    priceInr: 29,
    durationDays: null,
    name: {
      English: 'One-Time Kundli PDF',
      Hindi: 'वन-टाइम कुंडली PDF',
      Hinglish: 'One-Time Kundli PDF',
    },
    priceBadge: {
      English: '₹29 · Single Download',
      Hindi: '₹29 · 1 बार डाउनलोड',
      Hinglish: '₹29 · 1 Time Download',
    },
    subtitle: {
      English: 'Personal Nakshatra Kundli + Full Life Summary PDF',
      Hindi: 'व्यक्तिगत नक्षत्र कुंडली + संपूर्ण जीवन सारांश PDF',
      Hinglish: 'Personal Nakshatra Kundli + Full Life Summary PDF',
    },
    features: {
      English: [
        '1 Complete Unicode PDF Download',
        'Full Birth Details + Lahiri Ayanamsa Table',
        '1,300-Word 8-Section Life Summary',
        'Instant Download + Email & WhatsApp Link',
      ],
      Hindi: [
        '1 संपूर्ण यूनिकोड PDF डाउनलोड',
        'जन्म विवरण + लहरी अयनांश तालिका',
        '1,300 शब्दों का 8-खंड जीवन सारांश',
        'तुरंत डाउनलोड + ईमेल व व्हाट्सएप लिंक',
      ],
      Hinglish: [
        '1 Complete Unicode PDF Download',
        'Full Birth Details + Lahiri Ayanamsa Table',
        '1,300-Word 8-Section Life Summary',
        'Instant Download + Email & WhatsApp Link',
      ],
    },
    ctaLabel: {
      English: 'Unlock PDF for ₹29',
      Hindi: '₹29 में PDF अनलॉक करें',
      Hinglish: '₹29 mein PDF Unlock Karo',
    },
  },
  monthly: {
    id: 'monthly',
    priceInr: 99,
    durationDays: 30,
    name: {
      English: 'Monthly Pro',
      Hindi: 'मंथली प्रो प्लान',
      Hinglish: 'Monthly Pro',
    },
    priceBadge: {
      English: '₹99 / month',
      Hindi: '₹99 / माह',
      Hinglish: '₹99 / month',
    },
    subtitle: {
      English: 'Unlimited PDFs + 30-Day Day-Wise Forecast Report',
      Hindi: 'असीमित PDF + 30-दिवसीय दैनिक भविष्यफल रिपोर्ट',
      Hinglish: 'Unlimited PDFs + 30-Day Day-Wise Forecast Report',
    },
    features: {
      English: [
        'Unlimited Kundli + 30-Day PDF Downloads',
        '30-Day Real Moon + Tara + Gold % Table',
        'All-Language Hindi / English / Hinglish PDFs',
        'Priority Studio Neural Voice Access',
      ],
      Hindi: [
        'असीमित कुंडली + 30-दिवसीय PDF डाउनलोड',
        '30 दिन का वास्तविक Moon + Tara + स्वर्ण %',
        'हिन्दी / अंग्रेज़ी / हिंग्लिश PDF विकल्प',
        'स्टूडियो न्यूरल आवाज़ की प्राथमिकता',
      ],
      Hinglish: [
        'Unlimited Kundli + 30-Day PDF Downloads',
        '30-Day Real Moon + Tara + Gold % Table',
        'Hindi / English / Hinglish PDF Support',
        'Priority Studio Neural Voice Access',
      ],
    },
    ctaLabel: {
      English: 'Start Monthly Pro · ₹99',
      Hindi: 'मंथली प्रो लें · ₹99',
      Hinglish: 'Monthly Pro Lo · ₹99',
    },
  },
  yearly: {
    id: 'yearly',
    priceInr: 299,
    durationDays: 365,
    popular: true,
    name: {
      English: 'Yearly Pro',
      Hindi: 'वार्षिक प्रो प्लान',
      Hinglish: 'Yearly Pro',
    },
    priceBadge: {
      English: '₹299 / year',
      Hindi: '₹299 / वर्ष',
      Hinglish: '₹299 / year',
    },
    subtitle: {
      English: 'Full 365-Day Calendar + 12-Month Yearly Forecast PDF',
      Hindi: 'संपूर्ण 365-दिवसीय और 12-मासिक वार्षिक रिपोर्ट PDF',
      Hinglish: 'Full 365-Day Calendar + 12-Month Yearly PDF',
    },
    features: {
      English: [
        'Unlimited Kundli + 30-Day + 365-Day + Yearly PDFs',
        'Full 365-Day Tara & Gold Energy Forecast Table',
        '12-Month Best Dates & Careful Dates Guide',
        '108 Beads Milestone & Full Year Sync Archive',
      ],
      Hindi: [
        'सभी 4 रिपोर्ट: कुंडली + 30-दिन + 365-दिन + वार्षिक',
        'पूरे 365 दिनों की Tara और स्वर्ण ऊर्जा तालिका',
        '12 महीनों की शुभ व सावधान तिथियां',
        '108 माला व पूरे वर्ष का संपूर्ण PDF संग्रह',
      ],
      Hinglish: [
        'All 4 Reports: Kundli + 30-Day + 365-Day + Yearly',
        'Full 365-Day Tara & Gold Energy Table',
        '12-Month Best Dates & Careful Dates Guide',
        '108 Beads Milestone & Yearly Archive',
      ],
    },
    ctaLabel: {
      English: 'Get Yearly Pro · ₹299',
      Hindi: 'वार्षिक प्रो लें · ₹299',
      Hinglish: 'Yearly Pro Lo · ₹299',
    },
  },
};

export function canPlanDownloadReport(
  planId: PlanId,
  status: 'active' | 'expired',
  reportType: PdfReportType,
  oneTimeDownloadsUsed = 0,
  expiresAt?: string | null
): { allowed: boolean; reason: 'free' | 'one_time_exhausted' | 'upgrade_needed' | 'expired' | 'ok' } {
  if (planId === 'free' || status !== 'active') {
    return { allowed: false, reason: 'free' };
  }
  if (expiresAt) {
    const expMs = Date.parse(expiresAt);
    if (!Number.isNaN(expMs) && Date.now() > expMs) {
      return { allowed: false, reason: 'expired' };
    }
  }
  if (planId === 'one_time') {
    if (reportType !== 'kundli') {
      return { allowed: false, reason: 'upgrade_needed' };
    }
    if (oneTimeDownloadsUsed >= 1) {
      return { allowed: false, reason: 'one_time_exhausted' };
    }
    return { allowed: true, reason: 'ok' };
  }
  if (planId === 'monthly') {
    if (reportType === '365day' || reportType === 'yearly') {
      return { allowed: false, reason: 'upgrade_needed' };
    }
    return { allowed: true, reason: 'ok' };
  }
  // yearly
  return { allowed: true, reason: 'ok' };
}

export interface LifeSummarySection {
  id: string;
  title: string;
  body: string;
}

export interface FullLifeSummaryInput {
  name: string;
  janmaNakId: number;
  moonPada: number;
  rashiName: string;
  lagnaNakId: number;
  lagnaPada: number;
  sunNakId: number;
  sunPada: number;
  naamAkshar: string;
  goal: GoalType;
  birthPlace: string;
  language: LanguageMode;
  beadsCompleted: number;
  streak: number;
}

export interface FullLifeSummaryOutput {
  sections: LifeSummarySection[];
  totalWords: number;
}

interface NakDeepProfile {
  coreTraitEn: string;
  coreTraitHi: string;
  coreTraitHg: string;
  shadowEn: string;
  shadowHi: string;
  shadowHg: string;
  careerFieldsEn: string;
  careerFieldsHi: string;
  careerFieldsHg: string;
  loveStyleEn: string;
  loveStyleHi: string;
  loveStyleHg: string;
  healthFocusEn: string;
  healthFocusHi: string;
  healthFocusHg: string;
}

const ELEMENT_MAP: Record<
  NakshatraInfo['element'],
  { en: string; hi: string; hg: string; giftEn: string; giftHi: string; giftHg: string }
> = {
  Earth: {
    en: 'Earth',
    hi: 'पृथ्वी',
    hg: 'Earth',
    giftEn: 'patience, structure, and tangible asset-building',
    giftHi: 'धैर्य, स्थिरता और ठोस संपत्ति निर्माण की क्षमता',
    giftHg: 'patience, grounded execution aur solid asset-building',
  },
  Water: {
    en: 'Water',
    hi: 'जल',
    hg: 'Water',
    giftEn: 'emotional intuition, adaptability, and quiet persistence',
    giftHi: 'गहरी अंतर्दृष्टि, लचीलापन और शांत निरंतरता',
    giftHg: 'emotional intuition, adaptability aur deep focus',
  },
  Fire: {
    en: 'Fire',
    hi: 'अग्नि',
    hg: 'Fire',
    giftEn: 'decisive initiative, visibility, and fearless conviction',
    giftHi: 'निर्णायक पहल, नेतृत्व और निडर आत्मविश्वास',
    giftHg: 'fast initiative, leadership energy aur strong willpower',
  },
  Air: {
    en: 'Air',
    hi: 'वायु',
    hg: 'Air',
    giftEn: 'sharp synthesis, communication reach, and strategic agility',
    giftHi: 'तीव्र बुद्धि, संवाद कौशल और रणनीतिक फुर्ती',
    giftHg: 'sharp thinking, communication skill aur quick strategy',
  },
  Ether: {
    en: 'Ether',
    hi: 'आकाश',
    hg: 'Ether',
    giftEn: 'panoramic vision, calm detachment, and long-horizon insight',
    giftHi: 'दूरदर्शिता, शांत संतुलन और दीर्घकालिक स्पष्टता',
    giftHg: 'big-picture vision, calm mindset aur long-term clarity',
  },
};

const PLANET_STYLE: Record<
  NakshatraInfo['planet'],
  {
    en: string;
    hi: string;
    hg: string;
    moneyEn: string;
    moneyHi: string;
    moneyHg: string;
    remedyEn: string;
    remedyHi: string;
    remedyHg: string;
  }
> = {
  Ketu: {
    en: 'sharp spiritual intuition and sudden non-linear breakthroughs',
    hi: 'तीक्ष्ण अंतर्ज्ञान और अनपेक्षित गहराई से समाधान खोजने की क्षमता',
    hg: 'sharp intuition aur sudden non-linear breakthroughs',
    moneyEn: 'specialized problem-solving, research, or niche technical authority rather than crowded generic schemes',
    moneyHi: 'भीड़ से अलग विशिष्ट विशेषज्ञता, शोध और जटिल समस्याओं को सुलझाकर स्थिर धन निर्माण',
    moneyHg: 'niche expertise, research aur complex problems solve karke strong wealth creation',
    remedyEn: 'keep mornings screen-free for ten minutes and honor quiet closure before starting fresh tasks',
    remedyHi: 'प्रातः दस मिनट बिना मोबाइल मौन रहें और नया कार्य आरंभ करने से पहले पुराना अधूरा कार्य समेटें',
    remedyHg: 'subah 10 minute bina phone shant baitho aur naya kaam shuru karne se pehle purana kaam close karo',
  },
  Shukra: {
    en: 'aesthetic judgment, magnetic diplomacy, and appreciation for quality',
    hi: 'सौंदर्य बोध, मधुर कूटनीति और गुणवत्ता की गहरी समझ',
    hg: 'creative taste, charm aur quality ki parakh',
    moneyEn: 'brand building, design, client relationships, hospitality, media, and curated high-value offerings',
    moneyHi: 'ब्रांड निर्माण, कला, आतिथ्य, डिज़ाइन और उच्च-गुणवत्ता वाली सेवाओं से निरंतर लाभ',
    moneyHg: 'brand building, design, client relations aur high-value creative offerings',
    remedyEn: 'maintain clutter-free living spaces, wear clean attire, and practice gratitude before evening meals',
    remedyHi: 'अपना कार्यक्षेत्र स्वच्छ और व्यवस्थित रखें तथा संध्या समय कृतज्ञता का भाव बनाए रखें',
    remedyHg: 'apna room aur desk clean rakho aur shaam ko daily gratitude practice karo',
  },
  Surya: {
    en: 'natural authority, clear ethics, and strong personal accountability',
    hi: 'स्वाभाविक नेतृत्व, स्पष्ट सिद्धांत और उत्तरदायित्व की प्रबल भावना',
    hg: 'natural authority, clear principles aur strong self-respect',
    moneyEn: 'leadership roles, independent consulting, institutional decision-making, and disciplined ownership',
    moneyHi: 'नेतृत्व पद, स्वतंत्र परामर्श, प्रशासनिक निर्णय और दीर्घकालिक स्वामित्व से समृद्धि',
    moneyHg: 'leadership roles, independent authority aur long-term ownership se growth',
    remedyEn: 'step into morning sunlight for five minutes and honor every commitment made to elders or mentors',
    remedyHi: 'प्रातः पांच मिनट सूर्य प्रकाश में रहें और गुरुजनों या बड़ों को दिए वचन का पालन करें',
    remedyHg: 'subah 5 minute morning sunlight lo aur mentors ya elders ke saath apna vaada nibhao',
  },
  Chandra: {
    en: 'deep emotional intelligence, memory retention, and nurturing leadership',
    hi: 'उच्च भावनात्मक समझ, स्मरण शक्ति और संवेदनशील नेतृत्व',
    hg: 'deep emotional intelligence, strong memory aur caring leadership',
    moneyEn: 'public trust, audience-facing products, wellness, food, education, and recurring community support',
    moneyHi: 'जन-विश्वास, शिक्षा, स्वास्थ्य, जनसंपर्क और निरंतर सेवा आधारित कार्यों से आय',
    moneyHg: 'public trust, education, wellness aur community-focused products se steady income',
    remedyEn: 'stay well hydrated, guard sleep timing strictly, and keep emotional decisions paused for one night',
    remedyHi: 'पर्याप्त जल पिएं, सोने का समय नियमित रखें और भावनात्मक निर्णय एक रात्रि रुककर लें',
    remedyHg: 'paani zyada piyo, sleep schedule fix rakho aur emotional decisions 1 raat ruk kar lo',
  },
  Mangal: {
    en: 'courageous execution, tactical speed, and direct problem confrontation',
    hi: 'साहसी पहल, तीव्र कार्यगति और चुनौतियों से सीधे लड़ने की शक्ति',
    hg: 'bold execution, fast action aur fearless focus',
    moneyEn: 'engineering, real assets, operations, sports, entrepreneurship, and decisive turnaround execution',
    moneyHi: 'तकनीकी निर्माण, भूमि-भवन, संचालन, उद्यमिता और तेज़ निर्णय वाले क्षेत्रों से लाभ',
    moneyHg: 'engineering, operations, property aur fast-execution business ventures',
    remedyEn: 'channel surplus adrenaline into daily physical movement and pause three breaths before sharp replies',
    remedyHi: 'अतिरिक्त ऊर्जा को नियमित व्यायाम में लगाएं और तीखा उत्तर देने से पहले तीन गहरी सांस लें',
    remedyHg: 'daily workout se extra energy burn karo aur gusse mein reply karne se pehle 3 deep breaths lo',
  },
  Rahu: {
    en: 'unconventional ambition, pattern recognition, and mastery over modern systems',
    hi: 'लीक से हटकर सोच, आधुनिक प्रणालियों की पकड़ और तीव्र महत्वाकांक्षा',
    hg: 'out-of-the-box thinking, modern tech understanding aur big ambition',
    moneyEn: 'technology, cross-border trade, digital media, analytics, and scaling emerging trends early',
    moneyHi: 'प्रौद्योगिकी, डिजिटल मीडिया, विश्लेषण, अंतर्राष्ट्रीय व्यापार और नए उद्योगों में अग्रणी भूमिका',
    moneyHg: 'tech, digital media, global trade aur naye trends ko jaldi catch karke scaling',
    remedyEn: 'verify facts twice before trusting hype and ground restless energy with structured checklists',
    remedyHi: 'किसी भी चमकदार दावे की दो बार पुष्टि करें और दैनिक कार्य-सूची का अनुशासन अपनाएं',
    remedyHg: 'hype pe bharosa karne se pehle facts double-check karo aur daily checklist follow karo',
  },
  Guru: {
    en: 'wise judgment, ethical expansion, and natural mentorship capacity',
    hi: 'परिपक्व विवेक, नैतिक विस्तार और मार्गदर्शन देने की स्वाभाविक योग्यता',
    hg: 'mature wisdom, ethical growth aur mentorship capability',
    moneyEn: 'finance, advisory, teaching, legal strategy, institutional leadership, and compounding investments',
    moneyHi: 'वित्त, परामर्श, शिक्षण, नीति निर्माण और दीर्घकालिक सुरक्षित निवेश से धन वृद्धि',
    moneyHg: 'finance, consulting, teaching, strategy aur long-term compounding wealth',
    remedyEn: 'dedicate fifteen minutes daily to genuine study and avoid speaking over others in group settings',
    remedyHi: 'प्रतिदिन पंद्रह मिनट गंभीर अध्ययन करें और संवाद में दूसरों की बात धैर्य से सुनें',
    remedyHg: 'roz 15 minute serious study karo aur meetings mein doosron ki baat dhyaan se suno',
  },
  Shani: {
    en: 'endurance, structural precision, and steady mastery that compounds with age',
    hi: 'अद्भुत सहनशीलता, सटीक व्यवस्था और समय के साथ निखरने वाली परिपक्वता',
    hg: 'long-term stamina, solid discipline aur age ke saath badhne wali mastery',
    moneyEn: 'systems architecture, manufacturing, infrastructure, compliance, long-horizon capital, and steady institutions',
    moneyHi: 'स्थायी प्रणाली निर्माण, उद्योग, प्रबंधन, विधि और धीमी किंतु अटल दीर्घकालिक पूंजी निर्माण',
    moneyHg: 'systems architecture, operations, long-term assets aur steady compounding businesses',
    remedyEn: 'keep promises to workers and juniors strictly on time and maintain steady posture every morning',
    remedyHi: 'सहायकों और सहकर्मियों के प्रति सदैव न्यायपूर्ण रहें तथा प्रातः शरीर को सक्रिय रखें',
    remedyHg: 'team aur juniors ke saath fair raho aur roz subah time-bound routine strictly follow karo',
  },
  Budh: {
    en: 'analytical speed, verbal precision, and commercial adaptability',
    hi: 'तीव्र विश्लेषण शक्ति, सटीक अभिव्यक्ति और व्यापारिक अनुकूलनशीलता',
    hg: 'fast analysis, sharp communication aur smart commercial adaptability',
    moneyEn: 'software, commerce, negotiation, writing, product strategy, accounting, and multi-channel communication',
    moneyHi: 'सॉफ्टवेयर, व्यापार, लेखन, लेखा, संवाद और त्वरित गणना आधारित क्षेत्रों में सफलता',
    moneyHg: 'software, business commerce, writing, product strategy aur smart negotiation',
    remedyEn: 'keep written notes organized in one place and avoid over-committing your calendar with parallel chatter',
    remedyHi: 'अपने विचार एक डायरी में व्यवस्थित लिखें और एक साथ बहुत सी व्यर्थ चर्चाओं से बचें',
    remedyHg: 'apne notes ek jagah likh kar rakho aur bina wajah parallel commitments mat lo',
  },
};

function getNakshatraDeepProfile(nak: NakshatraInfo): NakDeepProfile {
  const pl = PLANET_STYLE[nak.planet];
  const el = ELEMENT_MAP[nak.element];

  const qualityEn = nak.quality === 'Fixed' ? 'deep staying power once committed' : 'nimble adaptability during change';
  const qualityHi = nak.quality === 'Fixed' ? 'संकल्प लेने पर अटल स्थिरता' : 'बदलाव के समय त्वरित अनुकूलन क्षमता';
  const qualityHg = nak.quality === 'Fixed' ? 'ek baar thaan liya to solid staying power' : 'badalte mahol mein fast adaptability';

  const ganaEn =
    nak.gana === 'Deva'
      ? 'refined clarity and an instinct for harmonious standards'
      : nak.gana === 'Manushya'
      ? 'practical realism blended with social awareness'
      : 'fierce protective boundaries and bold unafraid execution';

  const ganaHi =
    nak.gana === 'Deva'
      ? 'सात्विक स्पष्टता और उच्च मानकों के प्रति स्वाभाविक झुकाव'
      : nak.gana === 'Manushya'
      ? 'व्यावहारिक यथार्थवाद और सामाजिक समझ का संतुलन'
      : 'मजबूत आत्मरक्षा सीमाएं और निडर निर्णय क्षमता';

  const ganaHg =
    nak.gana === 'Deva'
      ? 'clean clarity aur high standards rakhne ki aadat'
      : nak.gana === 'Manushya'
      ? 'practical realism aur social understanding ka balance'
      : 'strong boundaries aur fearless execution energy';

  return {
    coreTraitEn: `${pl.en}, supported by ${el.giftEn}, ${qualityEn}, and ${ganaEn}`,
    coreTraitHi: `${pl.hi}, साथ में ${el.giftHi}, ${qualityHi} और ${ganaHi}`,
    coreTraitHg: `${pl.hg}, saath mein ${el.giftHg}, ${qualityHg} aur ${ganaHg}`,
    shadowEn:
      nak.element === 'Fire'
        ? 'impatience when others move slower than your internal standard'
        : nak.element === 'Water'
        ? 'absorbing unspoken tension from your surroundings and replaying old conversations'
        : nak.element === 'Air'
        ? 'mental restlessness and scattering high intelligence across too many unfinished tabs'
        : nak.element === 'Earth'
        ? 'over-caution or holding onto familiar routines long after they stopped growing'
        : 'detaching too abruptly when everyday logistics feel repetitive',
    shadowHi:
      nak.element === 'Fire'
        ? 'जब दूसरे आपकी गति से न चलें तो भीतर झुंझलाहट उत्पन्न होना'
        : nak.element === 'Water'
        ? 'आसपास के तनाव को मन में संजोकर पुरानी बातों पर बार-बार विचार करना'
        : nak.element === 'Air'
        ? 'एक साथ अनेक विचारों में बंटकर मुख्य लक्ष्य से ध्यान हटना'
        : nak.element === 'Earth'
        ? 'अति-सावधानी के कारण आवश्यक नए परिवर्तन को टालते रहना'
        : 'दैनिक छोटे कार्यों से शीघ्र विरक्त होकर दूरी बना लेना',
    shadowHg:
      nak.element === 'Fire'
        ? 'jab doosre slow chalein to turant frustration aa jaana'
        : nak.element === 'Water'
        ? 'aaspas ki tension dil pe le lena aur purani baatein baar-baar sochna'
        : nak.element === 'Air'
        ? 'ek saath zyada ideas mein focus split ho jaana'
        : nak.element === 'Earth'
        ? 'over-caution ki wajah se naye changes delay karte rehna'
        : 'routine kaam boring lagte hi jaldi detach ho jaana',
    careerFieldsEn: pl.moneyEn,
    careerFieldsHi: pl.moneyHi,
    careerFieldsHg: pl.moneyHg,
    loveStyleEn:
      nak.gana === 'Deva'
        ? 'quiet loyalty, respectful tone, and partners who value emotional cleanliness'
        : nak.gana === 'Manushya'
        ? 'shared daily warmth, practical teamwork, and transparent family alignment'
        : 'fierce honesty, deep protective devotion, and zero tolerance for passive games',
    loveStyleHi:
      nak.gana === 'Deva'
        ? 'शांत निष्ठा, सम्मानजनक संवाद और भावनात्मक शुद्धता वाले संबंध'
        : nak.gana === 'Manushya'
        ? 'दैनिक सहयोग, पारदर्शिता और परिवार के साथ संतुलित तालमेल'
        : 'स्पष्ट ईमानदारी, प्रबल रक्षात्मक प्रेम और बनावट से पूर्ण दूरी',
    loveStyleHg:
      nak.gana === 'Deva'
        ? 'shant loyalty, respectful tone aur emotional clarity wala bond'
        : nak.gana === 'Manushya'
        ? 'daily teamwork, practical warmth aur family balance'
        : 'seedhi imaandari, strong protective care aur fake drama se zero tolerance',
    healthFocusEn:
      nak.element === 'Fire'
        ? 'cooling hydration, evening eye rest, and regulated meal spice'
        : nak.element === 'Water'
        ? 'lymphatic morning walks, steady sleep hours, and warm digestive meals'
        : nak.element === 'Air'
        ? 'slow nasal breathing, neck-shoulder mobility, and reduced late-night screen exposure'
        : nak.element === 'Earth'
        ? 'brisk daily movement, joint flexibility, and lighter dinner timing'
        : 'grounding sunlight, rhythmic meals, and uninterrupted sleep blocks',
    healthFocusHi:
      nak.element === 'Fire'
        ? 'शीतल जल, आंखों को विश्राम और संतुलित मसालेदार भोजन'
        : nak.element === 'Water'
        ? 'प्रातः सैर, नियमित निद्रा और सुपाच्य गर्म भोजन'
        : nak.element === 'Air'
        ? 'धीमा प्राणायाम, गर्दन-कंधों का व्यायाम और रात्रि में कम स्क्रीन समय'
        : nak.element === 'Earth'
        ? 'नियमित तेज़ चाल, जोड़ों का लचीलापन और रात्रि में हल्का भोजन'
        : 'प्रातः धूप, समय पर भोजन और गहरी निर्बाध नींद',
    healthFocusHg:
      nak.element === 'Fire'
        ? 'adequate paani, evening eye rest aur balanced spicy food'
        : nak.element === 'Water'
        ? 'morning walk, fixed sleep timing aur halka garam khana'
        : nak.element === 'Air'
        ? 'deep breathing, neck-shoulder stretch aur raat mein kam screen time'
        : nak.element === 'Earth'
        ? 'daily brisk movement, joint mobility aur light dinner'
        : 'morning sunlight, fixed meal timing aur deep uninterrupted sleep',
  };
}

function getGoalDomainText(goal: GoalType, lang: LanguageMode): string {
  const map: Record<GoalType, Record<LanguageMode, string>> = {
    Paisa: {
      English: 'wealth accumulation, cash-flow stability, and high-margin skill monetization',
      Hindi: 'धन संचय, स्थिर आय प्रवाह और वित्तीय स्वतंत्रता',
      Hinglish: 'Paisa, stable cash-flow aur strong wealth creation',
    },
    Career: {
      English: 'career authority, flagship deliverables, and respected professional positioning',
      Hindi: 'करियर उन्नति, कार्यक्षेत्र में प्रतिष्ठा और बड़े लक्ष्य की सिद्धि',
      Hinglish: 'Career growth, authority aur flagship projects mein jeet',
    },
    Love: {
      English: 'emotional trust, clear relationship harmony, and long-term partner alignment',
      Hindi: 'प्रेम, पारस्परिक विश्वास और मधुर पारिवारिक तालमेल',
      Hinglish: 'Love, emotional trust aur balanced relationship harmony',
    },
    Health: {
      English: 'vitality, nervous-system calm, clean recovery, and lasting physical stamina',
      Hindi: 'शारीरिक ऊर्जा, मानसिक शांति और दीर्घकालिक स्वास्थ्य संतुलन',
      Hinglish: 'Health, high energy, nervous-system calm aur daily stamina',
    },
    Study: {
      English: 'deep focus, exam and research mastery, and structured long-term retention',
      Hindi: 'एकाग्र अध्ययन, परीक्षा सफलता और गहन ज्ञान अर्जन',
      Hinglish: 'Study focus, sharp memory aur consistent exam or skill mastery',
    },
  };
  return (map[goal] || map.Paisa)[lang] || map.Paisa.English;
}

function getPadaTone(pada: number, lang: LanguageMode): string {
  const map: Record<number, Record<LanguageMode, string>> = {
    1: {
      English: 'initiating Dharma impulse that asks you to lead from personal integrity and start cleanly',
      Hindi: 'धर्म पद की आरंभिक ऊर्जा, जो आपको नैतिक स्पष्टता और सीधी पहल से आगे बढ़ाती है',
      Hinglish: 'first Dharma Pada impulse, jo tumhe personal integrity aur clean start se lead karne ko kehta hai',
    },
    2: {
      English: 'grounded Artha cadence that seeks measurable value, practical structure, and financial security',
      Hindi: 'अर्थ पद की व्यावहारिक ऊर्जा, जो ठोस परिणाम, व्यवस्था और आर्थिक मजबूती को प्राथमिकता देती है',
      Hinglish: 'second Artha Pada rhythm, jo measurable value, structure aur financial safety ko strong banata hai',
    },
    3: {
      English: 'expressive Kama current that thrives on human connection, intelligent dialogue, and creative reach',
      Hindi: 'काम पद की संवादात्मक ऊर्जा, जो सार्थक जुड़ाव, सृजन और संतुलित संवाद से खिलती है',
      Hinglish: 'third Kama Pada flow, jo smart dialogue, creativity aur right logon se connection se grow karta hai',
    },
    4: {
      English: 'reflective Moksha depth that seeks root truth, emotional mastery, and peace beyond surface noise',
      Hindi: 'मोक्ष पद की गहन ऊर्जा, जो बाहरी शोर से परे सत्य, आंतरिक शांति और परिपक्वता की ओर ले जाती है',
      Hinglish: 'fourth Moksha Pada depth, jo surface noise se door asli sach aur inner peace ki taraf le jaata hai',
    },
  };
  return (map[pada] || map[1])[lang];
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export function buildFullLifeSummary(input: FullLifeSummaryInput): FullLifeSummaryOutput {
  const lang = input.language;
  const userName = (input.name || (lang === 'Hindi' ? 'साधक' : 'Seeker')).trim();
  const janmaNak = NAKSHATRAS[Math.min(26, Math.max(0, input.janmaNakId - 1))];
  const lagnaNak = NAKSHATRAS[Math.min(26, Math.max(0, input.lagnaNakId - 1))];
  const sunNak = NAKSHATRAS[Math.min(26, Math.max(0, input.sunNakId - 1))];
  const deep = getNakshatraDeepProfile(janmaNak);
  const planetStyle = PLANET_STYLE[janmaNak.planet];
  const elemInfo = ELEMENT_MAP[janmaNak.element];
  const padaTone = getPadaTone(input.moonPada, lang);
  const goalDesc = getGoalDomainText(input.goal, lang);

  const sections: LifeSummarySection[] = [];

  if (lang === 'English') {
    sections.push({
      id: 'core',
      title: '1. Core Personality & Nakshatra Blueprint',
      body:
        `${userName}, your lunar firmware is anchored in ${janmaNak.name} Nakshatra (Sector #${janmaNak.id} of 27), Pada ${input.moonPada}, within ${input.rashiName} Rashi, resonating through your birth syllable ${input.naamAkshar}. In the authentic 27-Nakshatra architecture, your Moon degree tells far more than a generic zodiac label ever could, because it maps the exact emotional operating rhythm with which you interpret every opportunity, challenge, and relationship. Ruled by ${janmaNak.planet} and shaped by the ${elemInfo.en} element under the archetype of ${janmaNak.archetype}, you naturally display ${deep.coreTraitEn}. Your Pada ${input.moonPada} placement adds a ${padaTone}, giving you an unmistakable internal compass even when external opinions shift around you. Rather than thriving on rushed noise, you perform at your highest level when your daily schedule honors your real lunar tempo, keeps your top priorities structured, and protects deep focus from morning until night. Because ${janmaNak.symbol} governs your core symbol and ${janmaNak.deity} shapes your creative drive, authenticity and purposeful craft remain central to your identity across every chapter of life, grounding your birth coordinates in ${input.birthPlace} into a steady lifelong foundation.`,
    });

    sections.push({
      id: 'mind',
      title: '2. Mind, Emotions & Decision Style',
      body:
        `${userName}, because the Moon governs Mann, your mind processes life through ${janmaNak.name} sensitivity paired with ${lagnaNak.name} Ascendant expression (Pada ${input.lagnaPada}). When decisions arrive, your first instinct is rarely superficial; you quietly read motives, timing, and underlying stability before committing your energy. This gives you a strong protective filter in negotiations and personal choices, yet it can also trigger ${deep.shadowEn} whenever sleep or boundaries slip. Meanwhile, your Sun anchor in ${sunNak.name} Nakshatra (Pada ${input.sunPada}) supplies long-term willpower and conscience, ensuring that once you trust a direction, you refuse to settle for hollow shortcuts. The secret to effortless clarity for you is separating high-energy Tara days—such as Sampat, Sadhaka, Mitra, and Atimitra—from sensitive checkpoint days like Janma, Vipat, Pratyari, and Vadha so you execute boldly on green windows and audit calmly on cautious ones. Giving yourself ten quiet minutes before major replies on sensitive Moon transits preserves sharp judgment, quiets emotional static, and prevents avoidable second-guessing.`,
    });

    sections.push({
      id: 'career',
      title: '3. Career, Work Style & Wealth Path',
      body:
        `With ${janmaNak.planet} guiding your Janma sector and your active priority focused on ${goalDesc}, your strongest financial and professional breakthroughs come from ${deep.careerFieldsEn}. Broad crowd-pleasing tactics rarely satisfy ${janmaNak.name} natives for long; instead, your compounding advantage appears when you build recognizable depth, crisp process reliability, and a reputation people trust under pressure. In work environments, your ${lagnaNak.name} Lagna shapes how colleagues and clients perceive your composure, while ${janmaNak.name} ensures your deliverables hold real substance behind the presentation. To accelerate income and promotion momentum without burnout, reserve Sampat and Atimitra lunar transits for pricing conversations, flagship launches, client pitches, and contract reviews, while utilizing Kshema and Sadhaka windows for deep craft, technical study, financial ledger cleanups, and long-horizon asset planning. Over multi-year cycles, steady compounding through specialized mastery consistently outperforms short-lived speculative chases for your chart and builds durable financial independence.`,
    });

    sections.push({
      id: 'relationships',
      title: '4. Relationships, Family & Compatibility',
      body:
        `In close partnerships, family bonds, and professional alliances, your ${janmaNak.name} nature values ${deep.loveStyleEn}. Because you feel subtle shifts in tone quickly, trust grows fastest when expectations are spoken plainly rather than left to guesswork. Friction in your relationships seldom starts from lack of care; it usually appears when you absorb unspoken pressure silently or communicate during a Vipat or Vadha lunar day without taking a calm pause. Checking bidirectional Tara Bala compatibility before major conversations helps both you and your partner understand why certain days feel effortless while other days call for patient listening. When paired with allies who respect your ${elemInfo.en} temperament and honor mutual independence alongside steady warmth, your home and partnership circle becomes a powerful source of emotional grounding, shared resilience, practical mutual support, and long-term household prosperity across changing seasons.`,
    });

    sections.push({
      id: 'health',
      title: '5. Health, Energy Rhythm & Nervous System Care',
      body:
        `Your mind-body rhythm reflects the ${elemInfo.en} quality of ${janmaNak.name} and the steady pull of ${janmaNak.planet}. Whenever you override rest cycles or ignore early fatigue signals, stress concentrates first in mental restlessness and uneven energy rather than appearing all at once. Sustaining peak vitality throughout the year requires honoring ${deep.healthFocusEn}. Paying close attention to your personal Gold Energy index each morning transforms health from an afterthought into a predictable system: on days scoring 75% to 95%, channel high vigor into strength training, brisk outdoor movement, and ambitious output; on days scoring 25% to 40%, deliberately protect hydration, reduce late-night screen brightness, choose simple nourishing meals, and finish only essential obligations so your nervous system resets cleanly before tomorrow’s Tara transition. Consistent sleep timing, calm morning breathing, and mindful evening wind-downs act as the primary stabilizers for your ${janmaNak.planet} vitality cycle.`,
    });

    sections.push({
      id: 'strengths',
      title: '6. Core Strengths & Hidden Blind Spots',
      body:
        `Among your clearest natural gifts are ${elemInfo.giftEn}, backed by ${janmaNak.deity} energy and your solar willpower in ${sunNak.name}. Friends and teammates often rely on your ability to stay grounded when situations turn uncertain, seeing practical order where others see confusion. Yet every Nakshatra blueprint carries a subtle blind spot designed to teach balance: for you, ${deep.shadowEn} can quietly drain momentum if left unexamined. Over-analyzing small setbacks or carrying unfinished emotional loops into fresh mornings lowers your decisive speed. Recognizing these patterns without self-criticism turns a recurring vulnerability into your sharpest strategic edge, allowing you to pause, verify facts against real astronomy and practical reality, release outdated perfectionism, protect calm energy reserves, and redirect attention back toward the single milestone that genuinely moves your life forward this week.`,
    });

    sections.push({
      id: 'remedies',
      title: '7. Practical Nakshatra Alignment & 108 Beads Habit Path',
      body:
        `Rather than relying on superstition or complicated rituals, NakshatraLive aligns ancient Jyotish precision with two-minute daily behavioral execution across the 108 Beads and four Purushartha Doors. For your ${janmaNak.planet}-ruled ${janmaNak.name} configuration, one high-leverage anchor habit is to ${planetStyle.remedyEn}. You have currently completed ${input.beadsCompleted} of 108 Beads with a real active streak of ${input.streak} days, proving that small consistent steps reshape long-term discipline far better than rare bursts of intensity. Moving steadily through Dharma Beads 1–27, Artha Beads 28–54, Kama Beads 55–81, and Moksha Beads 82–108 trains your nervous system to respect daily timing, close open mental loops before dusk, honor personal integrity under stress, and pair cosmic awareness with measurable daily action rooted in ${input.birthPlace}.`,
    });

    sections.push({
      id: 'outlook',
      title: '8. Year-Ahead Strategic Guidance & Action Plan',
      body:
        `Across the coming twelve months, the real transit of the Moon will complete roughly thirteen full cycles across all twenty-seven Nakshatras relative to your natal ${janmaNak.name} anchor. That means every single month delivers predictable Sampat, Kshema, Sadhaka, Mitra, and Atimitra expansion corridors alongside brief Janma, Vipat, Pratyari, and Vadha review checkpoints. Instead of forcing big launches indiscriminately on heavy days or hesitating during high-gold weeks, organize your calendar around your live Tara rhythm and review your 30-day and yearly forecast tables at the start of every month. When your ${goalDesc} plan moves in harmony with real Lahiri Ayanamsa astronomy and disciplined daily two-minute execution, ${userName}, steady clarity replaces guesswork, strengthens confidence across setbacks, balances ambition with patience, and turns each lunar cycle into measurable, lasting progress.`,
    });
  } else if (lang === 'Hindi') {
    sections.push({
      id: 'core',
      title: '1. मूल व्यक्तित्व और नक्षत्र संरचना',
      body:
        `${userName}, आपका वास्तविक चंद्र आधार ${janmaNak.name} नक्षत्र (27 में से क्रमांक #${janmaNak.id}), पद ${input.moonPada} तथा ${input.rashiName} राशि में स्थित है, और आपका जन्म नाम अक्षर ${input.naamAkshar} है। प्रामाणिक 27-नक्षत्र प्रणाली में केवल बारह राशियों की तुलना में जन्म नक्षत्र और पद आपकी मानसिक बनावट को कहीं अधिक सूक्ष्मता से स्पष्ट करते हैं, क्योंकि यही बिंदु तय करता है कि आप जीवन के हर अवसर, चुनौती और संबंध को किस दृष्टिकोण से ग्रहण करते हैं। ${janmaNak.planet} ग्रह के स्वामित्व और ${elemInfo.hi} तत्व से निर्मित आपका स्वभाव ${deep.coreTraitHi} को स्वाभाविक रूप से दर्शाता है। पद ${input.moonPada} में आपकी स्थिति ${padaTone} प्रदान करती है, जिससे बाहरी परिस्थितियों के बदलने पर भी आपकी आंतरिक दिशा स्पष्ट बनी रहती है। अनावश्यक भागदौड़ के बजाय जब आपकी दिनचर्या वास्तविक चंद्र गति और स्पष्ट संकल्प से जुड़ती है, तब आपकी कार्यक्षमता शिखर पर पहुंचती है और ${input.birthPlace} से जुड़े आपके जीवन पथ में स्वाभाविक स्थायित्व व परिपक्वता स्पष्ट दिखाई देती है।`,
    });

    sections.push({
      id: 'mind',
      title: '2. मन, भावनाएं और निर्णय लेने की शैली',
      body:
        `${userName}, चंद्रमा मन का कारक है, इसलिए आपकी विचार प्रक्रिया ${janmaNak.name} की संवेदनशीलता और ${lagnaNak.name} लग्न (पद ${input.lagnaPada}) के व्यावहारिक अभिव्यक्ति से मिलकर बनती है। किसी भी महत्वपूर्ण निर्णय से पहले आप केवल सतही उत्साह पर नहीं चलते, बल्कि स्थिति की गहराई, समय की उपयुक्तता और दीर्घकालिक स्थिरता को शांत भाव से परखते हैं। यही गुण आपको महत्वपूर्ण वार्ता में सुरक्षा देता है, किंतु पर्याप्त विश्राम न मिलने पर ${deep.shadowHi} की प्रवृत्ति उभर सकती है। दूसरी ओर ${sunNak.name} नक्षत्र (पद ${input.sunPada}) में आपका सूर्य आपको दृढ़ इच्छाशक्ति और आत्मसम्मान देता है, जिससे आप एक बार सही मार्ग चुनने के बाद व्यर्थ के समझौतों से दूर रहते हैं। आपके लिए स्पष्ट निर्णय का सरल सूत्र यह है कि संपत, साधक, मित्र और अतिमित्र तारा वाले शुभ दिनों में बड़े कदम उठाएं, जबकि जन्म, विपत, प्रत्यरि और वध तारा के दिनों में धीमी गति से निरीक्षण, तथ्य जांच और शांत सुधार पर ध्यान दें।`,
    });

    sections.push({
      id: 'career',
      title: '3. करियर, कार्यशली और धन निर्माण मार्ग',
      body:
        `${janmaNak.planet} के मार्गदर्शन और आपके मुख्य लक्ष्य ${goalDesc} के संयोग से आपकी श्रेष्ठ आर्थिक एवं व्यावसायिक प्रगति ${deep.careerFieldsHi} से प्राप्त होती है। ${janmaNak.name} नक्षत्र में जन्मे व्यक्ति केवल दिखावटी या अस्थायी योजनाओं में लंबे समय तक संतुष्ट नहीं रहते; आपकी वास्तविक शक्ति गहरी दक्षता, विश्वसनीय कार्यप्रणाली और दबाव के समय भी स्थिर प्रदर्शन करने में निहित है। कार्यस्थल पर आपका ${lagnaNak.name} लग्न लोगों के बीच आपकी छवि और नेतृत्व को आकार देता है, वहीं जन्म नक्षत्र आपके कार्य को ठोस गुणवत्ता प्रदान करता है। बिना मानसिक थकान के करियर और आय को गति देने के लिए संपत और अतिमित्र तारा के दिनों में नए प्रस्ताव, मूल्य निर्धारण, प्रमुख बैठकें और अनुबंध करें, तथा क्षेम व साधक तारा के दिनों में कौशल अभ्यास, गहन अध्ययन और दीर्घकालिक वित्तीय लेखा-जोखा सुव्यवस्थित करें। कई वर्षों के निरंतर अभ्यास से यही अनुशासित कार्यपद्धति आपको टिकाऊ आर्थिक स्वतंत्रता प्रदान करती है।`,
    });

    sections.push({
      id: 'relationships',
      title: '4. संबंध, परिवार और पारस्परिक सामंजस्य',
      body:
        `पारिवारिक जीवन, मित्रता और व्यावसायिक साझेदारी में आपका ${janmaNak.name} स्वभाव ${deep.loveStyleHi} को विशेष महत्व देता है। आप सामने वाले के स्वर और भाव के सूक्ष्म परिवर्तन को शीघ्र समझ लेते हैं, इसलिए आपके संबंधों में विश्वास तब सबसे अधिक मजबूत होता है जब अपेक्षाएं शांत और स्पष्ट शब्दों में रखी जाएं। संबंधों में तनाव प्रायः स्नेह की कमी से नहीं, बल्कि अनकहे दबाव को मन में रखने या विपत व वध तारा के भारी दिनों में बिना रुके तुरंत प्रतिक्रिया देने से उत्पन्न होता है। किसी भी महत्वपूर्ण चर्चा से पहले द्वि-दिशात्मक तारा मिलान देख लेने से यह समझना सरल हो जाता है कि कब संवाद सहज रहेगा और कब केवल धैर्य से सुनना उचित है। जब आपके साथ ऐसे सहयोगी और जीवनसाथी जुड़ते हैं जो आपके ${elemInfo.hi} तत्व और आत्मसम्मान का सम्मान करते हैं, तब आपका परिवार और मित्र मंडल स्थायी सुख, आपसी सहयोग, विश्वास व समृद्धि का मजबूत आधार बनता है।`,
    });

    sections.push({
      id: 'health',
      title: '5. स्वास्थ्य, ऊर्जा लय और मानसिक संतुलन',
      body:
        `आपकी शारीरिक और मानसिक ऊर्जा ${janmaNak.name} के ${elemInfo.hi} तत्व तथा ${janmaNak.planet} के प्रभाव से संचालित होती है। जब आप लगातार विश्राम की अनदेखी करते हैं या शरीर के प्रारंभिक संकेतों को टालते हैं, तब थकान सबसे पहले मानसिक बेचैनी और अनियमित ऊर्जा के रूप में प्रकट होती है। पूरे वर्ष उत्तम स्वास्थ्य बनाए रखने के लिए ${deep.healthFocusHi} पर नियमित ध्यान देना आवश्यक है। प्रत्येक प्रातः अपनी स्वर्ण ऊर्जा प्रतिशत को देखकर दिन की गति तय करना स्वास्थ्य को सहज नियम बना देता है: जिन दिनों स्वर्ण ऊर्जा 75% से 95% रहे, उन दिनों व्यायाम, तेज़ सैर और बड़े लक्ष्यों में ऊर्जा लगाएं; और जिन दिनों ऊर्जा 25% से 40% के बीच रहे, उन दिनों पर्याप्त जल पिएं, रात्रि में स्क्रीन का उपयोग कम रखें, सुपाच्य भोजन लें और समय पर विश्राम करके अगले चंद्र चक्र के लिए शरीर व स्नायु तंत्र को पूर्णतः तरोताजा करें। नियमित निद्रा समय और प्रातःकालीन शांत श्वास आपके स्वास्थ्य को दीर्घकाल तक संतुलित रखती है।`,
    });

    sections.push({
      id: 'strengths',
      title: '6. प्रमुख शक्तियां और छिपी हुई चुनौतियां',
      body:
        `आपकी सबसे बड़ी स्वाभाविक शक्तियों में ${elemInfo.giftHi} प्रमुख हैं, जिन्हें ${janmaNak.deity} की ऊर्जा और ${sunNak.name} सूर्य का आत्मबल सहारा देता है। कठिन और अनिश्चित परिस्थितियों में भी आसपास के लोग आपके शांत संतुलन पर भरोसा करते हैं, क्योंकि जहां अन्य लोग उलझते हैं वहां आप व्यावहारिक व्यवस्था खोज लेते हैं। फिर भी हर नक्षत्र संरचना में संतुलन सिखाने वाला एक संवेदनशील पक्ष होता है: आपके मामले में ${deep.shadowHi} यदि अनदेखा रहे तो गति को धीमा कर सकता है। छोटी रुकावटों पर आवश्यकता से अधिक विचार करना या अधूरी बातों का बोझ अगले दिन तक ले जाना निर्णय गति को कम करता है। बिना आत्म-आलोचना के इन आदतों को पहचान लेना ही आपकी सबसे बड़ी रणनीतिक ताकत बन जाता है, जिससे आप वास्तविक तथ्यों को जांचकर, अपनी ऊर्जा को सुरक्षित रखते हुए तुरंत ध्यान को अपने मुख्य लक्ष्य पर वापस ला सकते हैं।`,
    });

    sections.push({
      id: 'remedies',
      title: '7. व्यावहारिक नक्षत्र संतुलन और 108 माला अभ्यास',
      body:
        `अंधविश्वास या जटिल कर्मकांड के बजाय NakshatraLive प्राचीन ज्योतिष सटीकता को 108 माला और चार पुरुषार्थ द्वारों के माध्यम से दो मिनट के दैनिक व्यवहार से जोड़ता है। आपके ${janmaNak.planet} प्रधान ${janmaNak.name} नक्षत्र के लिए एक अत्यंत प्रभावशाली दैनिक नियम यह है कि ${planetStyle.remedyHi}। आपने अब तक 108 में से ${input.beadsCompleted} माला पूर्ण की हैं और ${input.streak} दिनों की वास्तविक निरंतरता बनाई है, जो प्रमाणित करती है कि कभी-कभार बड़े प्रयास के बजाय प्रतिदिन दो मिनट का अनुशासन जीवन में स्थायी परिवर्तन लाता है। धर्म (1–27), अर्थ (28–54), काम (55–81) और मोक्ष (82–108) चरणों से क्रमशः आगे बढ़ना आपके मन को दैनिक समय-बोध, संध्या से पूर्व अधूरे मानसिक कार्य पूर्ण करने, दबाव में ईमानदारी बनाए रखने और ${input.birthPlace} से जुड़े जीवन-पथ को सुदृढ़ करने में प्रशिक्षित करता है।`,
    });

    sections.push({
      id: 'outlook',
      title: '8. आगामी वर्ष की रणनीति और स्पष्ट कार्ययोजना',
      body:
        `आने वाले बारह महीनों में वास्तविक चंद्रमा आपके जन्म नक्षत्र ${janmaNak.name} के सापेक्ष सभी सत्ताईस नक्षत्रों के लगभग तेरह पूर्ण चक्र पूरा करेगा। इसका सीधा अर्थ है कि प्रत्येक माह में संपत, क्षेम, साधक, मित्र और अतिमित्र जैसे विस्तार के दिन तथा जन्म, विपत, प्रत्यरि और वध जैसे सावधानी के दिन निश्चित क्रम से आएंगे। भारी दिनों में बिना सोचे बड़े जोखिम उठाने या शुभ सप्ताहों में संकोच करने के बजाय, हर माह की शुरुआत में अपनी 30-दिवसीय और वार्षिक तालिका देखकर महत्वपूर्ण कार्यों की तिथियां पहले से तय कर लें। ${userName}, जब आपका ${goalDesc} का संकल्प लहरी अयनांश की वास्तविक गणना, धैर्यपूर्ण संवाद और प्रतिदिन दो मिनट की निष्ठा के साथ जुड़ता है, तब अनिश्चितता समाप्त होती है और प्रत्येक चंद्र चक्र आपके जीवन में ठोस, मापने योग्य प्रगति लेकर आता है।`,
    });
  } else {
    // Hinglish
    sections.push({
      id: 'core',
      title: '1. Core Personality & Nakshatra Blueprint',
      body:
        `${userName}, tumhara real lunar blueprint ${janmaNak.name} Nakshatra (27 mein se Sector #${janmaNak.id}), Pada ${input.moonPada} aur ${input.rashiName} Rashi mein set hai, aur tumhara Naam Akshar ${input.naamAkshar} hai. Real 27-Nakshatra system mein sirf 12 Rashi se kahin zyada precision milti hai, kyunki Moon ka exact Nakshatra aur Pada batata hai ki tum har mauke, challenge aur insaan ko andar se kaise read karte ho. ${janmaNak.planet} ke rule aur ${elemInfo.hg} element ke saath ${janmaNak.archetype} ki energy tumhari personality mein ${deep.coreTraitHg} dikhati hai. Pada ${input.moonPada} ki placement tumhe ${padaTone} deti hai, jiski wajah se jab aaspas ke log confused hote hain tab bhi tumhara internal compass clear rehta hai. Jab tumhara daily schedule bina faltu shor ke tumhare real lunar rhythm ko follow karta hai, tab tumhari clarity aur performance har din peak par rehti hai aur ${input.birthPlace} se shuru hue tumhare life path mein steady maturity dikhti hai.`,
    });

    sections.push({
      id: 'mind',
      title: '2. Mind, Emotions & Decision Style',
      body:
        `${userName}, Moon mann ka malik hai, isliye tumhara sochne ka tareeka ${janmaNak.name} ki depth aur ${lagnaNak.name} Lagna (Pada ${input.lagnaPada}) ke expression ko milakar banta hai. Koi bhi bada faisla lene se pehle tum sirf upar ki chamak nahi dekhte, balki silently logon ki intent, timing aur stability ko test karte ho. Ye filter tumhe galat deals se bachata hai, lekin jab neend ya boundaries kamzor padti hain tab ${deep.shadowHg} active ho sakta hai. Saath hi ${sunNak.name} Nakshatra (Pada ${input.sunPada}) mein tumhara Sun tumhe strong willpower aur self-respect deta hai, jisse ek baar rasta pakka hone par tum chhote shortcuts par samjhauta nahi karte. Best decision clarity ka rule simple hai: Sampat, Sadhaka, Mitra aur Atimitra Tara wale din bold step lo, aur Janma, Vipat, Pratyari ya Vadha ke din calm review, fact-checking, quiet reflection aur shant planning par focus rakho.`,
    });

    sections.push({
      id: 'career',
      title: '3. Career, Work Style & Wealth Path',
      body:
        `${janmaNak.planet} ke influence aur tumhare primary focus ${goalDesc} ke saath, tumhari sabse badi career aur wealth growth ${deep.careerFieldsHg} se aati hai. ${janmaNak.name} wale log sirf dikhawe wale temporary kaam mein zyada der tikte nahi; tumhari asli jeet deep skill, solid process reliability aur pressure mein bhi clean output dene se banti hai. Workplace aur business mein tumhara ${lagnaNak.name} Lagna logon ko tumhari leadership aur confidence dikhata hai, jabki Janma Nakshatra us kaam mein asli depth bharta hai. Bina burnout ke aage badhne ke liye Sampat aur Atimitra Tara wale dino mein client pitches, salary ya pricing talks, aur flagship launches rakho, aur Kshema ya Sadhaka days ko deep study, coding ya craft polish, aur long-term financial ledger planning ke liye lock karo. Lambe time mein consistent skill compounding hi tumhe solid financial independence aur respect dilati hai.`,
    });

    sections.push({
      id: 'relationships',
      title: '4. Relationships, Family & Compatibility',
      body:
        `Close relationships, family aur business partnerships mein tumhara ${janmaNak.name} nature ${deep.loveStyleHg} ko sabse zyada value deta hai. Kyunki tum kisi ki baat ka tone aur mood jaldi pakad lete ho, rishton mein trust tab tez badhta hai jab expectations saaf aur shant shabdon mein rakhi jayein. Friction aksar pyaar ki kami se nahi, balki andar baat dabane ya Vipat aur Vadha Tara ke heavy din bina pause liye react karne se aati hai. Badi conversation ya commitment se pehle bidirectional Tara Bala check kar lene se dono ko samajh aata hai ki kaun sa din smooth talk ke liye hai aur kab thoda space dena sahi rahega. Jab tumhare life circle mein aise log hote hain jo tumhare ${elemInfo.hg} element, calm loyalty aur self-respect ki kadar karte hain, tab ghar aur partnership dono long-term stability aur prosperity ke solid pillar ban jaate hain.`,
    });

    sections.push({
      id: 'health',
      title: '5. Health, Energy Rhythm & Nervous System Care',
      body:
        `Tumhari body aur mind ki energy ${janmaNak.name} ke ${elemInfo.hg} element aur ${janmaNak.planet} ki gati se chalti hai. Jab tum lagatar neend ignore karte ho ya early tiredness signals ko taal dete ho, to stress sabse pehle mental restlessness aur uneven focus ke roop mein dikhta hai. Poore saal high stamina rakhne ke liye ${deep.healthFocusHg} ko daily routine banana zaroori hai. Subah apna Gold Energy percentage dekh kar din ka pace set karna health ko aasan bana deta hai: jab score 75% se 95% ho tab solid workout, brisk walk aur heavy kaam karo; aur jab score 25% se 40% ho tab paani zyada piyo, raat mein screen light kam rakho, halka khana khao aur jaldi so kar agle Tara reset ke liye apni energy aur nervous system ko poori tarah recharge karo. Regular sleep timing aur subah ki fresh hawa tumhari ${janmaNak.planet} stamina ko hamesha balanced rakhti hai.`,
    });

    sections.push({
      id: 'strengths',
      title: '6. Core Strengths & Hidden Blind Spots',
      body:
        `Tumhari natural strengths mein ${elemInfo.giftHg} sabse aage hain, jinhe ${janmaNak.deity} ki quality aur ${sunNak.name} Sun ka focus support karta hai. Mushkil ya unclear situations mein dost aur colleagues tumhari calm judgement par bharosa karte hain, kyunki jahan baaki log confuse hote hain wahan tum clear order bana lete ho. Par har Nakshatra mein balance sikhane ke liye ek chhupa blind spot bhi hota hai: tumhare case mein ${deep.shadowHg} par nazar na rakho to momentum slow ho sakta hai. Chhoti rukawat par zyada sochne ya purane unfinished loops ko agle din tak kheenchne se speed ghatti hai. Bina khud ko judge kiye is pattern ko pehchan lena hi tumhari sabse badi strategic taqat ban jaata hai, jisse tum real facts check karke aur energy bacha kar turant focus wapas apne main milestone par le aate ho.`,
    });

    sections.push({
      id: 'remedies',
      title: '7. Practical Nakshatra Alignment & 108 Beads Habit Path',
      body:
        `Faltu superstition ya mushkil totkon ke bajaye NakshatraLive real astronomy ko 108 Beads aur 4 Purushartha Doors ke 2-minute daily habit loop se jodta hai. Tumhare ${janmaNak.planet}-ruled ${janmaNak.name} blueprint ke liye ek simple aur super effective habit ye hai ki ${planetStyle.remedyHg}. Abhi tak tumne 108 mein se ${input.beadsCompleted} Beads complete ki hain aur ${input.streak} din ki real streak banayi hai, jo dikhata hai ki roz ka 2-minute action kabhi-kabhi ke bade josh se kahin zyada strong result deta hai. Dharma (1–27), Artha (28–54), Kama (55–81) aur Moksha (82–108) beads ke through aage badhna tumhare mindset ko timing ki samajh deta hai, shaam se pehle mental loops close karwata hai aur ${input.birthPlace} se shuru hui tumhari life trajectory ko solid discipline mein bandhta hai.`,
    });

    sections.push({
      id: 'outlook',
      title: '8. Year-Ahead Strategic Guidance & Action Plan',
      body:
        `Agle baarah mahino mein real Moon tumhare Janma Nakshatra ${janmaNak.name} ke aaspas sabhi 27 Nakshatras ke lagbhag 13 poore rounds lagayega. Iska matlab har mahine tumhe Sampat, Kshema, Sadhaka, Mitra aur Atimitra ke high-growth windows milenge, aur beech-beech mein Janma, Vipat, Pratyari aur Vadha ke careful check-in days bhi aayenge. Heavy dino mein bina soche bada risk lene ya green weeks mein hichkichane ke bajaye, har month ke start mein apni 30-day aur yearly forecast table dekh kar key dates pehle hi mark kar lo. ${userName}, jab tumhara ${goalDesc} plan real Lahiri Ayanamsa astronomy, shant patience aur roz 2-minute ke consistent execution ke saath judta hai, tab guesswork khatam hota hai, confidence badhta hai aur har lunar cycle measurable real progress dikhata hai.`,
    });
  }

  const totalWords = sections.reduce((acc, s) => acc + countWords(s.body), 0);
  return { sections, totalWords };
}

export interface ForecastDayRow {
  dayIndex: number;
  isoDate: string;
  moonNakshatra: string;
  moonPada: number;
  taraNumber: number;
  taraName: string;
  goldPct: number;
  action: string;
  tone: 'gold' | 'cyan' | 'amber' | 'rose';
}

export function buildDayWiseForecastRows(
  birthDateUtc: Date,
  lat: number,
  lon: number,
  tzOffsetHours: number,
  startIsoDate: string,
  daysCount: 30 | 365,
  lang: LanguageMode
): ForecastDayRow[] {
  const natal = getAstroLongitudes(birthDateUtc, lat, lon, tzOffsetHours);
  const janmaId = natal.moonNakshatraNum;

  const [sy, sm, sd] = startIsoDate.split('-').map((n) => parseInt(n, 10));
  const startNoonIstUtcMs = Date.UTC(sy || 2026, (sm || 1) - 1, sd || 1, 6, 30, 0); // 12:00 PM IST

  const rows: ForecastDayRow[] = [];
  for (let i = 0; i < daysCount; i += 1) {
    const dt = new Date(startNoonIstUtcMs + i * 86400000);
    const istIso = new Date(dt.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    const transit = getAstroLongitudes(dt, lat, lon, tzOffsetHours);
    const nak = NAKSHATRAS[transit.moonNakshatraNum - 1];
    const taraNum = calculateTaraBala(nak.id, janmaId);
    const tara = TARA_TABLE[taraNum];
    const goldPct = GOLD_ENERGY_BY_TARA[taraNum] ?? 50;

    rows.push({
      dayIndex: i + 1,
      isoDate: istIso,
      moonNakshatra: nak.name,
      moonPada: transit.moonPada,
      taraNumber: taraNum,
      taraName: tara.name,
      goldPct,
      action: tara.coreMeaningByLang[lang],
      tone: tara.tone,
    });
  }
  return rows;
}

export interface YearlyMonthRow {
  monthLabel: string;
  avgGoldPct: number;
  bestDates: string;
  carefulDates: string;
  focusLine: string;
}

const MONTH_NAMES: Record<LanguageMode, string[]> = {
  English: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ],
  Hindi: [
    'जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
    'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर',
  ],
  Hinglish: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ],
};

export function buildYearlyMonthRows(
  birthDateUtc: Date,
  lat: number,
  lon: number,
  tzOffsetHours: number,
  startIsoDate: string,
  lang: LanguageMode
): YearlyMonthRow[] {
  const natal = getAstroLongitudes(birthDateUtc, lat, lon, tzOffsetHours);
  const janmaId = natal.moonNakshatraNum;
  const [sy, sm] = startIsoDate.split('-').map((n) => parseInt(n, 10));
  const baseYear = sy || 2026;
  const baseMonthIdx = (sm || 1) - 1;

  const rows: YearlyMonthRow[] = [];

  for (let offset = 0; offset < 12; offset += 1) {
    const totalMonth = baseMonthIdx + offset;
    const year = baseYear + Math.floor(totalMonth / 12);
    const monthIdx = totalMonth % 12;
    const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();

    const bestDays: number[] = [];
    const carefulDays: number[] = [];
    let goldSum = 0;

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dt = new Date(Date.UTC(year, monthIdx, day, 6, 30, 0));
      const transit = getAstroLongitudes(dt, lat, lon, tzOffsetHours);
      const taraNum = calculateTaraBala(transit.moonNakshatraNum, janmaId);
      const gold = GOLD_ENERGY_BY_TARA[taraNum] ?? 50;
      goldSum += gold;
      if (taraNum === 2 || taraNum === 9) {
        bestDays.push(day);
      } else if (taraNum === 3 || taraNum === 7) {
        carefulDays.push(day);
      }
    }

    const avgGoldPct = Math.round(goldSum / daysInMonth);
    const bestDates = bestDays.slice(0, 5).join(', ');
    const carefulDates = carefulDays.slice(0, 4).join(', ');
    const monthLabel = `${MONTH_NAMES[lang][monthIdx]} ${year}`;

    const focusLine =
      lang === 'Hindi'
        ? `संपत व अतिमित्र तिथियां (${bestDates}) बड़े निर्णय व धन कार्य के लिए शुभ हैं; ${carefulDates} को सावधानी रखें।`
        : lang === 'English'
        ? `High-momentum Sampat/Atimitra dates (${bestDates}) suit launches and money moves; keep ${carefulDates} low-risk.`
        : `Sampat aur Atimitra dates (${bestDates}) launch aur paisa moves ke liye best hain; ${carefulDates} par risk avoid karo.`;

    rows.push({
      monthLabel,
      avgGoldPct,
      bestDates: bestDates || '—',
      carefulDates: carefulDates || '—',
      focusLine,
    });
  }

  return rows;
}

export function getNakNameAndRashi(nakId: number, rashiId: number) {
  return {
    nak: NAKSHATRAS[Math.min(26, Math.max(0, nakId - 1))],
    rashi: RASHIS[Math.min(11, Math.max(0, rashiId - 1))],
  };
}
