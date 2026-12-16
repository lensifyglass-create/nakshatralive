import {
  NAKSHATRAS,
  type LanguageMode,
  type NakshatraInfo,
  type TaraInfo,
} from './nakshatraData';

export type IdeologyTopic =
  | 'Moon is RAM'
  | '27 Nakshatra - Your Life Firmware'
  | 'Why We Never Scare You';

export interface IdeologyArticle {
  id: string;
  title: string;
  topic: IdeologyTopic;
  content: string;
  publishDate: string; // YYYY-MM-DD (IST Monday of that week)
  weekNumber: number; // 1..52
  language: LanguageMode;
  readTime: string;
  preview: string;
}

export interface IdeologyWeekInfo {
  rawWeekNumber: number;
  weekNumber: number; // 1..52
  activeMondayIso: string; // YYYY-MM-DD
  activeSundayIso: string; // YYYY-MM-DD
  istWeekday: string; // e.g. 'Mon'
  istHHMM: string; // e.g. '07:00'
  istIsoDate: string; // YYYY-MM-DD
}

export const IDEOLOGY_CLOSING_LINE =
  'NakshatraLive Ideology: We guide, we never scare.';

// Launch anchor: Monday, 07 Dec 2026 at 07:00:00 IST (+05:30)
export const LAUNCH_DATE_IST_MS = Date.parse('2026-12-07T07:00:00+05:30');
const DAY_MS = 86400 * 1000;
const WEEK_MS = 7 * DAY_MS;

export const FEATURED_TOPICS: IdeologyTopic[] = [
  'Moon is RAM',
  '27 Nakshatra - Your Life Firmware',
  'Why We Never Scare You',
];

function formatIstIsoDate(ms: number): string {
  // Shift by +5h30m and read UTC YYYY-MM-DD
  return new Date(ms + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function getIdeologyWeekInfo(now: Date = new Date()): IdeologyWeekInfo {
  const nowMs = now.getTime();
  const elapsedDays = Math.floor((nowMs - LAUNCH_DATE_IST_MS) / DAY_MS);
  const rawWeekNumber = Math.floor(elapsedDays / 7) + 1;
  const elapsedWeeks = Math.max(0, rawWeekNumber - 1);
  const weekNumber = rawWeekNumber >= 1 ? ((rawWeekNumber - 1) % 52) + 1 : 1;

  const activeCycleStartMs = LAUNCH_DATE_IST_MS + elapsedWeeks * WEEK_MS;
  const activeMondayIso = formatIstIsoDate(activeCycleStartMs);
  const activeSundayIso = formatIstIsoDate(activeCycleStartMs + 6 * DAY_MS);

  const istParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const getPart = (t: string) => istParts.find((p) => p.type === t)?.value || '';
  const istWeekday = getPart('weekday') || 'Mon';
  const hourRaw = getPart('hour') === '24' ? '00' : getPart('hour') || '00';
  const minRaw = getPart('minute') || '00';
  const istHHMM = `${hourRaw.padStart(2, '0')}:${minRaw.padStart(2, '0')}`;
  const istIsoDate = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;

  return {
    rawWeekNumber,
    weekNumber,
    activeMondayIso,
    activeSundayIso,
    istWeekday,
    istHHMM,
    istIsoDate,
  };
}

export function getPublishDateForWeek(
  weekNumber: number,
  now: Date = new Date()
): string {
  const info = getIdeologyWeekInfo(now);
  const currentCycleIndex = Math.max(0, Math.floor((info.rawWeekNumber - 1) / 52));
  const absoluteWeekIndex = currentCycleIndex * 52 + (weekNumber - 1);
  const weekStartMs = LAUNCH_DATE_IST_MS + absoluteWeekIndex * WEEK_MS;
  return formatIstIsoDate(weekStartMs);
}

export function isArticleNewThisWeek(
  publishDate: string,
  now: Date = new Date()
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishDate)) return false;
  const info = getIdeologyWeekInfo(now);
  return publishDate >= info.activeMondayIso && publishDate <= info.activeSundayIso;
}

export function getIdeologyDocId(
  weekNumber: number,
  language: LanguageMode
): string {
  return `week_${String(weekNumber).padStart(2, '0')}_${language}`;
}

interface WeekBlueprint {
  weekNumber: number;
  topic: IdeologyTopic;
  nakshatraIndex: number; // 1..27
  title: Record<LanguageMode, string>;
  preview: Record<LanguageMode, string>;
  coreAngle: Record<LanguageMode, string>;
  cognitiveShift: Record<LanguageMode, string>;
  dailyDiscipline: Record<LanguageMode, string>;
}

const WEEK_THEMES_EN = [
  ['Why Emotion Updates Faster Than Logic', 'emotional cache refreshes every two hours as the Moon changes its micro-degree'],
  ['Inside the 13°20′ Lunar Operating Sector', 'each Nakshatra arc acts like a dedicated behavioral subroutine rather than a vague personality label'],
  ['Replacing Fear Predictions With Timing Literacy', 'astrology loses usefulness the moment it triggers panic instead of calm preparation'],
  ['Clearing Mental Cache Before Morning Decisions', 'starting your day without flushing reactive noise keeps impulsive choices off your ledger'],
  ['Why Four Padas Split One Sign Into Four Realities', 'two people born under the same zodiac sign react oppositely because their Moon sits in different Padas'],
  ['Zero Superstition, 100% Pattern Observation', 'warning labels without practical guardrails only breed helplessness and wasted money'],
  ['Bandwidth Management on Sensitive Lunar Transits', 'knowing when your mental buffer is narrow stops you from forcing high-friction negotiations'],
  ['How Sidereal Lahiri Anchors Real Sky Geometry', 'true starry coordinates prevent the 24-degree drift that confuses generic solar horoscopes'],
  ['The Quiet Power of Saying No to Expensive Remedies', 'disciplined action during green windows accomplishes what fear-driven rituals never can'],
  ['Attention Fragmentation and Lunar Speed', 'matching deep work blocks to steady lunar resonance doubles output with half the fatigue'],
  ['Dharma, Artha, Kama, Moksha as a System Grid', 'the 108-bead architecture balances purpose, income, connection, and mental peace equally'],
  ['Separating Caution Windows From Bad Luck Myths', 'a Pratyari or Vipat day is simply a diagnostic inspection stop, never a curse'],
  ['Protecting Sleep to Stabilize Emotional RAM', 'rested memory buffers prevent yesterday’s irritation from corrupting today’s judgment'],
  ['Why Your Birth Syllable Mirrors Acoustic Tone', 'traditional Naam Akshar mapping links each lunar quarter to a distinct vibrational cadence'],
  ['Why Deterministic Ephemeris Beats Guesswork', 'real astronomical computation removes ambiguity so you trust the timing signals on screen'],
  ['Turning Emotional Volatility Into Signal Clarity', 'noticing reactive spikes within sixty seconds transforms impulse into deliberate strategy'],
  ['The Hidden Link Between Tara Bala and Execution', 'counting steps from Janma Nakshatra to today’s Moon reveals whether to launch or audit'],
  ['Decision Hygiene Under High Pressure', 'structured pause protocols stop anxiety-merchants from hijacking your clarity'],
  ['Reclaiming Morning Focus Before Notifications', 'reading your lunar weather before social feeds sets an intentional internal compass'],
  ['Mapping Planetary Rulers Without Fatalism', 'Ketu, Shukra, Sun, Moon, Mars, Rahu, Jupiter, Saturn, and Mercury behave as timing gears'],
  ['Why Calm Consistency Outperforms Dramatic Promises', 'small verifiable habits compound into genuine confidence across every quarter'],
  ['Lunar Context Switching Across Work and Family', 'consciously resetting emotional state between office calls and home dinners protects relationships'],
  ['Why Sampat and Sadhaka Windows Accelerate Growth', 'channeling high-clarity days toward flagship deliverables multiplies long-term returns'],
  ['Replacing Blame With Personal Agency', 'stars frame atmospheric wind speed; your steering wheel stays permanently in your hands'],
  ['Why Short Micro-Resets Keep Your RAM Uncluttered', 'two-minute breathing and journaling intervals clear lingering friction between tasks'],
  ['Understanding Lagna, Moon, and Sun as Three Layers', 'Mind, Life Path, and Soul operate simultaneously like hardware, interface, and power core'],
  ['Anti-Anxiety Principles for Modern Seekers', 'every forecast should leave your pulse steadier and your next action clearer than before'],
  ['Training Cognitive Patience During Slow Transits', 'patient execution during quiet periods sets up clean breakthroughs when Sampat arrives'],
  ['Why 27 Beats 12 for Real-Life Precision', 'dividing 360 degrees into 27 lunar stations yields 2.25× sharper contextual resolution'],
  ['How Clarity Builds Real Prosperity', 'calm risk assessment protects capital far better than fearful avoidance or blind leaps'],
  ['Detecting Emotional Burnout Early via Lunar Cadence', 'observing recurring tension patterns across 27-day lunar cycles exposes hidden leaks'],
  ['From Ancient Panchang to Modern Habit Engineering', 'converting Tithi, Nakshatra, and Tara into a two-minute daily bead makes wisdom actionable'],
  ['Why Fear Narratives Destroy Long-Term Trust', 'authentic guidance honors human intelligence and teaches self-reliance from day one'],
  ['Resetting Memory Loops After Difficult Conversations', 'deliberate closure rituals keep old misunderstandings out of fresh collaborations'],
  ['Reading Element & Gana Dynamics Without Stereotypes', 'Deva, Manushya, and Rakshasa archetypes describe problem-solving instincts, not moral rank'],
  ['Empowerment Over Dependency in Jyotish Design', 'software should strengthen your judgment rather than create dependence on daily approval'],
  ['Why Emotional Momentum Dictates Financial Timing', 'rushing contracts when internal bandwidth is overloaded creates avoidable renegotiation'],
  ['Building Your 108-Day Compounding Rhythm', 'consistency across four quadrants builds durable clarity that survives market cycles'],
  ['Honoring Sensitive Days Without Stopping Life', 'adjusting intensity on Janma or Vadha days lets you stay productive safely'],
  ['How Lunar Reflection Shapes Deep Creativity', 'protecting unhurried thinking hours unlocks insights buried under constant urgency'],
  ['Deity Archetypes as Psychological Operating Prompts', 'traditional symbols encode practical metaphors for patience, courage, and craft'],
  ['Why Honest Data Is the Highest Form of Respect', 'never inventing predictions when inputs are missing is an ethical foundation of NakshatraLive'],
  ['Balancing High-Speed Ambition With Lunar Rest', 'periodic recovery keeps your working memory razor sharp across demanding months'],
  ['Synchronizing Partnership Communication With Tara', 'knowing both partners’ lunar bandwidth prevents minor tone mismatches from escalating'],
  ['The Difference Between Precaution and Paranoia', 'carrying an umbrella in rain is wise preparation; fearing clouds all year is wasted energy'],
  ['Refining Daily Input Filters to Protect Your RAM', 'curating what enters your attention every morning guards emotional equilibrium all day'],
  ['Why 108 Beads Map Every Shade of Human Action', 'multiplying 27 Nakshatras by 4 Padas covers the full circle of practical growth'],
  ['Designing Calm Accountability for Busy Lives', 'clear one-line daily tasks beat sprawling spiritual checklists every single time'],
  ['Clearing Mental Debt Through Evening Review', 'two honest minutes of review at dusk frees tomorrow’s Moon bandwidth for fresh creation'],
  ['Integrating Body, Mind, and Timing Through 27 Sectors', 'aligning health routines, creative sprints, and rest with natural lunar phases reduces friction'],
  ['Leaving Fear Behind as the Year Completes', 'looking back across 52 weeks proves that steady awareness outshines every superstition'],
  ['Completing the Firmware Cycle With Quiet Confidence', 'every cycle closes with sharper self-knowledge, steady poise, and renewed direction'],
] as const;

const WEEK_THEMES_HI = [
  ['मन तर्क से पहले क्यों प्रतिक्रिया देता है', 'जैसे-जैसे चंद्रमा अपना अंश बदलता है, हमारा भावनात्मक कैश हर दो घंटे में नया रूप लेता है'],
  ['13°20′ चंद्र नक्षत्र खंड की वास्तविक संरचना', 'प्रत्येक नक्षत्र खंड सामान्य राशि कथन के बजाय व्यवहार और निर्णय की सटीक कार्यप्रणाली दर्शाता है'],
  ['डर दिखाने के बजाय सटीक समय-बोध क्यों ज़रूरी है', 'जब ज्योतिष घबराहट पैदा करने लगे, तो वह मार्गदर्शन न रहकर भ्रम बन जाता है'],
  ['सुबह के निर्णयों से पहले मानसिक कैश साफ़ करना', 'दिन की शुरुआत से पहले प्रतिक्रियात्मक शोर हटाना जल्दबाज़ी के फ़ैसलों को रोकता है'],
  ['एक ही राशि चार पदों में चार अलग स्वभाव कैसे बनाती है', 'एक ही चंद्र राशि वाले दो लोग अलग प्रतिक्रिया देते हैं क्योंकि उनके पद भिन्न होते हैं'],
  ['अंधविश्वास शून्य, 100% वैज्ञानिक व व्यावहारिक दृष्टि', 'बिना समाधान के डराने वाली भविष्यवाणी केवल असहायता और व्यर्थ खर्च बढ़ाती है'],
  ['संवेदनशील गोचर के दिनों में मानसिक ऊर्जा का प्रबंधन', 'अपनी सीमित मानसिक क्षमता को पहचानना व्यर्थ टकराव और थकान से बचाता है'],
  ['लहरी अयनांश वास्तविक आकाश से कैसे जुड़ा रहता है', 'सटीक निरयण गणना लगभग 24 अंश के भ्रम को हटाकर सच्चा नक्षत्र स्थान दिखाती है'],
  ['महंगे उपायों को ना कहने की शांत शक्ति', 'अनुकूल दिन में किया गया अनुशासित कर्म वह कर दिखाता है जो भय-आधारित दिखावा कभी नहीं कर सकता'],
  ['ध्यान के भटकाव और चंद्रमा की तीव्र गति', 'स्थिर चंद्र लय के साथ गहन कार्य को जोड़ने से कम थकान में दोगुना परिणाम मिलता है'],
  ['धर्म, अर्थ, काम, मोक्ष का संतुलित जीवन तंत्र', '108 माला प्रणाली उद्देश्य, आय, संबंध और मानसिक शांति के बीच संतुलन रखती है'],
  ['सावधानी के दिनों को दुर्भाग्य के मिथक से अलग करना', 'विपत या प्रत्यरि तारा किसी अभिशाप का नहीं, बल्कि शांत समीक्षा का संकेत होता है'],
  ['भावनात्मक RAM को स्थिर रखने के लिए गहरी नींद', 'पूरी नींद कल की झुंझलाहट को आज के महत्वपूर्ण निर्णयों में घुलने से रोकती है'],
  ['जन्म नाम अक्षर और ध्वनि तरंग का संबंध', 'पारंपरिक नाम अक्षर प्रणाली हर नक्षत्र पद को एक विशिष्ट मानसिक लय से जोड़ती है'],
  ['अनुमान के बजाय वास्तविक खगोल गणना क्यों बेहतर है', 'सटीक खगोलीय गणित संदेह मिटाता है ताकि आप हर संकेत पर भरोसा कर सकें'],
  ['भावनात्मक उतार-चढ़ाव को स्पष्ट संकेत में बदलना', 'साठ सेकंड के भीतर अपनी प्रतिक्रिया को पहचान लेना आवेग को समझदारी में बदल देता है'],
  ['तारा बल और दैनिक कार्य सिद्धि का गहरा संबंध', 'जन्म नक्षत्र से आज के चंद्रमा की दूरी बताती है कि आज पहल करनी है या समीक्षा'],
  ['दबाव के समय निर्णय की स्वच्छता बनाए रखना', 'संतुलित ठहराव भय बेचने वालों को आपकी स्पष्ट सोच पर हावी होने से रोकता है'],
  ['सुबह सूचनाओं के शोर से पहले आंतरिक स्पष्टता', 'सोशल मीडिया से पहले अपना नक्षत्र संकेत देखना दिन को शांत दिशा देता है'],
  ['बिना भाग्यवादी डर के ग्रह स्वामियों को समझना', 'केतु, शुक्र, सूर्य, चंद्र, मंगल, राहु, गुरु, शनि और बुध समय के नौ चक्रों की तरह काम करते हैं'],
  ['बड़े दावों के बजाय शांत निरंतरता क्यों जीतती है', 'छोटे सत्यापित अभ्यास हर तिमाही में वास्तविक आत्मविश्वास का निर्माण करते हैं'],
  ['कार्य और परिवार के बीच मानसिक स्विच कैसे करें', 'काम और परिवार के समय के बीच सचेत विराम रिश्तों में मधुरता बनाए रखता है'],
  ['संपत और साधक तारा दिन प्रगति को गति क्यों देते हैं', 'उच्च स्पष्टता वाले दिनों को मुख्य लक्ष्यों पर लगाने से दीर्घकालिक लाभ कई गुना बढ़ता है'],
  ['दोषारोपण छोड़कर व्यक्तिगत उत्तरदायित्व अपनाना', 'ग्रह वातावरण की हवा दिखाते हैं, लेकिन जीवन का नियंत्रण हमेशा आपके हाथों में रहता है'],
  ['दैनिक छोटे विराम मानसिक स्मृति को हल्का कैसे रखते हैं', 'दो मिनट का शांत श्वास अभ्यास कार्यों के बीच जमा तनाव को तुरंत साफ कर देता है'],
  ['लग्न, चंद्र और सूर्य को तीन जीवन स्तरों में समझना', 'मन, जीवन पथ और आत्मा एक साथ कार्य करके आपके पूरे व्यक्तित्व का निर्माण करते हैं'],
  ['आधुनिक साधकों के लिए भय-मुक्त मार्गदर्शन सिद्धांत', 'हर दैनिक डिकोड के बाद आपका मन पहले से अधिक शांत और दिशा अधिक स्पष्ट होनी चाहिए'],
  ['धीमे गोचर के समय धैर्य का प्रशिक्षण', 'शांत दिनों में की गई सधी तैयारी संपत काल आने पर बड़ी सफलता की नींव बनती है'],
  ['वास्तविक सटीकता के लिए 12 नहीं 27 नक्षत्र क्यों', '360 अंश को 27 नक्षत्रों में बांटने से जीवन परिस्थितियों की बारीक समझ प्राप्त होती है'],
  ['मानसिक स्पष्टता से वास्तविक समृद्धि कैसे बनती है', 'शांत जोखिम मूल्यांकन भयभीत बचाव या अंधे साहस की तुलना में पूंजी को बेहतर सुरक्षित रखता है'],
  ['27-दिवसीय चंद्र चक्र से थकान के शुरुआती संकेत पकड़ना', 'नियमित चक्रों का अवलोकन छिपे हुए ऊर्जा रिसाव को समय रहते उजागर कर देता है'],
  ['प्राचीन पंचांग से आधुनिक 2-मिनट अभ्यास तक', 'तिथि, नक्षत्र और तारा को एक छोटे दैनिक अभ्यास में बदलना ज्ञान को व्यावहारिक बनाता है'],
  ['भय की कहानियां दीर्घकालिक विश्वास को क्यों तोड़ती हैं', 'सच्चा मार्गदर्शन इंसान की बुद्धि का सम्मान करता है और आत्मनिर्भरता सिखाता है'],
  ['कठिन संवाद के बाद मन के पुराने लूप रीसेट करना', 'सचेत समापन अभ्यास पुरानी कड़वाहट को नए सहयोग में आने से रोकते हैं'],
  ['तत्व और गण की समझ बिना किसी रूढ़ि के', 'देव, मनुष्य और राक्षस गण समस्या सुलझाने की शैली बताते हैं, किसी की श्रेष्ठता या हीनता नहीं'],
  ['निर्भरता के बजाय सशक्तिकरण पर आधारित दृष्टिकोण', 'सही प्रणाली रोज़ की अनुमति मांगने की आदत नहीं, बल्कि स्वतंत्र निर्णय क्षमता बढ़ाती है'],
  ['वित्तीय समय पर भावनात्मक वेग का सीधा प्रभाव', 'अत्यधिक मानसिक दबाव में बड़े अनुबंध करने से बाद में अनावश्यक संशोधन करना पड़ता है'],
  ['108 दिनों की सतत प्रगति लय का निर्माण', 'चारों द्वारों में नियमित अभ्यास हर परिस्थिति में टिकाऊ मानसिक स्थिरता देता है'],
  ['संवेदनशील दिनों का सम्मान करते हुए आगे बढ़ना', 'जन्म या वध तारा के दिन गति थोड़ी धीमी रखकर भी आप सुरक्षित प्रगति कर सकते हैं'],
  ['शांत चंद्र चिंतन गहरी रचनात्मकता को कैसे जगाता है', 'बिना जल्दबाजी का चिंतन समय व्यस्तता के नीचे दबे श्रेष्ठ विचारों को बाहर लाता है'],
  ['मनोवैज्ञानिक प्रेरणा के रूप में नक्षत्र देवता प्रतीक', 'पारंपरिक प्रतीक धैर्य, साहस और कौशल के व्यावहारिक पाठ अपने भीतर समेटे हुए हैं'],
  ['ईमानदार डेटा ही उपयोगकर्ता के प्रति सच्चा सम्मान है', 'जानकारी न होने पर काल्पनिक भविष्यवाणी न दिखाना NakshatraLive का नैतिक आधार है'],
  ['तेज़ महत्वाकांक्षा और चंद्र विश्राम का संतुलन', 'समय-समय पर लिया गया विश्राम कठिन महीनों में भी आपकी बुद्धि को धारदार बनाए रखता है'],
  ['तारा बल के अनुसार साझेदारी संवाद का तालमेल', 'दोनों व्यक्तियों की मानसिक ऊर्जा को समझना छोटी गलतफहमियों को बढ़ने से रोकता है'],
  ['सावधानी और अनावश्यक डर के बीच का स्पष्ट अंतर', 'बारिश में छाता रखना समझदारी है, लेकिन पूरे साल बादलों से डरना ऊर्जा की बर्बादी है'],
  ['अपनी RAM बचाने के लिए दैनिक सूचना फ़िल्टर सुधारना', 'सुबह मन में जाने वाली सामग्री को चुनना पूरे दिन के भावनात्मक संतुलन की रक्षा करता है'],
  ['108 मालाएं मानव कर्म के हर पहलू को कैसे छूती हैं', '27 नक्षत्रों को 4 पदों से गुणा करने पर व्यावहारिक विकास का संपूर्ण चक्र पूर्ण होता है'],
  ['व्यस्त जीवन के लिए शांत और सरल उत्तरदायित्व', 'लंबे जटिल नियमों के बजाय दिन का एक स्पष्ट कार्य हमेशा अधिक स्थायी परिणाम देता है'],
  ['संध्या समीक्षा से मानसिक बोझ हल्का करना', 'शाम के दो ईमानदार मिनट अगले दिन की रचनात्मकता के लिए ताज़ा स्थान बना देते हैं'],
  ['27 नक्षत्रों के माध्यम से शरीर, मन और समय का समन्वय', 'स्वास्थ्य दिनचर्या और गहन कार्य को चंद्र लय के साथ जोड़ने से जीवन में घर्षण घटता है'],
  ['वर्ष पूर्ण होने पर हर अनावश्यक भय को पीछे छोड़ना', '52 सप्ताहों की यात्रा सिद्ध करती है कि शांत जागरूकता हर अंधविश्वास से अधिक शक्तिशाली है'],
  ['आत्मविश्वास और स्पष्टता के साथ चक्र का समापन', 'हर चक्र अधिक आत्मज्ञान, स्थिर धैर्य और नई स्पष्ट दिशा के साथ पूर्ण होता है'],
] as const;

const WEEK_THEMES_HINGLISH = [
  ['Emotion Logic Se Pehle Trigger Kyun Hota Hai', 'jaise Moon har do ghante mein apni micro-degree badalta hai, hamara emotional cache bhi refresh hota rehta hai'],
  ['13°20′ Lunar Sector Ki Asli Architecture', 'har Nakshatra arc generic zodiac label ke bajay behaviour aur decision ka exact subroutine dikhata hai'],
  ['Dar Dikhane Ke Bajay Real Timing Literacy', 'jab astrology panic create karne lage toh woh guidance nahi, sirf confusion ban jaati hai'],
  ['Subah Ke Decisions Se Pehle Mind Cache Clear Karna', 'din start karne se pehle reactive noise flush karna impulsive mistakes ko rokta hai'],
  ['Ek Hi Rashi Chaar Pada Mein Kaise Alag Banti Hai', 'same Moon sign wale do log alag react karte hain kyunki unka Pada alag hota hai'],
  ['Zero Andhvishwas, 100% Real Pattern Observation', 'bina practical guide ke darane wali warnings sirf helplessness aur bekaar kharch badhati hain'],
  ['Sensitive Lunar Transit Mein Bandwidth Management', 'apni mental limit samajhna high-friction arguments aur burnout se bachata hai'],
  ['Lahiri Ayanamsa Asli Aasmaan Se Kaise Juda Hai', 'exact sidereal math kareeb 24 degree ke drift ko hata kar real Moon position dikhata hai'],
  ['Mehenge Remedies Ko Na Kehne Ki Shant Taaqat', 'green window par kiya gaya focused action woh kar dikhata hai jo fear-based rituals kabhi nahi kar sakte'],
  ['Attention Fragmentation Aur Moon Ki Tez Speed', 'steady lunar rhythm ke saath deep work match karne par kam thakan mein double output milta hai'],
  ['Dharma, Artha, Kama, Moksha Ka Balanced Grid', '108-bead loop purpose, paisa, relationships aur inner peace ko barabar balance mein rakhta hai'],
  ['Caution Windows Ko Bad Luck Myth Se Alag Karna', 'Vipat ya Pratyari Tara koi shraap nahi hota, balki ek calm inspection checkpoint hota hai'],
  ['Emotional RAM Stable Rakhne Ke Liye Deep Sleep', 'poori neend kal ki irritation ko aaj ke important decisions kharab karne se rokti hai'],
  ['Birth Syllable Aur Naam Akshar Ki Acoustic Rhythm', 'traditional Naam Akshar system har lunar quarter ko ek distinct mental cadence se jodta hai'],
  ['Andaaze Se Behtar Real Astronomical Ephemeris Kyun Hai', 'asli astronomical calculation doubt hata kar screen ke har timing signal par bharosa banati hai'],
  ['Emotional Volatility Ko Clear Signal Mein Badalna', 'saath second ke andar apni reaction notice kar lena impulse ko smart strategy bana deta hai'],
  ['Tara Bala Aur Daily Execution Ka Chhupa Link', 'Janma Nakshatra se aaj ke Moon ki doori batati hai ki aaj launch karna hai ya audit'],
  ['High Pressure Ke Waqt Clean Decision Hygiene', 'structured pause lene ki aadat fear-sellers ko aapki clarity hijack karne se rokti hai'],
  ['Morning Notifications Se Pehle Apna Compass Set Karna', 'social feed se pehle apna lunar weather dekhna pure din ko calm direction deta hai'],
  ['Bina Fatalism Ke Planetary Rulers Ko Samajhna', 'Ketu, Shukra, Sun, Moon, Mars, Rahu, Jupiter, Saturn aur Mercury timing gears ki tarah kaam karte hain'],
  ['Dramatic Promises Se Zyada Calm Consistency Jeet-ti Hai', 'chhote verifiable daily habits har quarter mein asli confidence build karte hain'],
  ['Work Aur Family Ke Beech Smooth Context Switching', 'office calls aur ghar ke samay ke beech intentional reset rakhna rishton ko strong banata hai'],
  ['Sampat Aur Sadhaka Windows Growth Ko Fast Kyun Karti Hain', 'high-clarity dinon ko flagship kaam par lagane se long-term returns kai guna badhte hain'],
  ['Blame Chhodkar Personal Agency Wapas Lena', 'stars sirf hawa ki speed batate hain, lekin steering wheel hamesha aapke haath mein rehta hai'],
  ['Chhote Micro-Resets Mind RAM Ko Fresh Kaise Rakhte Hain', 'do minute ki breathing aur journaling tasks ke beech jama friction turant saaf kar deti hai'],
  ['Lagna, Moon Aur Sun Ko Three Layers Mein Samajhna', 'Mann, Life Path aur Soul ek saath kaam karke aapki complete life firmware banate hain'],
  ['Modern Seekers Ke Liye Anti-Anxiety Principles', 'har forecast ke baad aapki dhadkan zyada calm aur agla step zyada clear hona chahiye'],
  ['Slow Transits Ke Dauraan Patience Train Karna', 'quiet dinon mein ki gayi steady taiyari Sampat aate hi clean breakthrough ban jaati hai'],
  ['Real Precision Ke Liye 12 Nahi 27 Nakshatra Kyun', '360 degrees ko 27 lunar stations mein divide karne se 2.25x sharper clarity milti hai'],
  ['Clear Thinking Se Asli Prosperity Kaise Banti Hai', 'calm risk assessment fear-based rukawat ya blind risk se kahin behtar paisa protect karta hai'],
  ['27-Din Ke Lunar Cycle Se Early Burnout Pakadna', 'recurring stress patterns ko notice karna chhupe hue energy leaks jaldi pakad leta hai'],
  ['Ancient Panchang Se Modern 2-Minute Habit Loop Tak', 'Tithi, Nakshatra aur Tara ko ek chhote daily bead mein badalna wisdom ko practical banata hai'],
  ['Fear Stories Long-Term Trust Ko Kyun Todti Hain', 'authentic guidance insaan ki samajh ka samman karti hai aur self-reliance sikhati hai'],
  ['Difficult Baatcheet Ke Baad Memory Loop Reset Karna', 'conscious closure rituals purani misunderstanding ko naye kaam mein aane se rokte hain'],
  ['Bina Stereotype Ke Element Aur Gana Dynamics Samajhna', 'Deva, Manushya aur Rakshasa Gana problem-solving instinct dikhate hain, koi uunch-neech nahi'],
  ['Dependency Ke Bajay Empowerment Par Focus', 'software ka kaam roz permission lena nahi, balki aapka khud ka judgment strong banana hai'],
  ['Financial Timing Par Emotional Momentum Ka Asar', 'overloaded bandwidth mein contracts rush karne se baad mein bekaar rework karna padta hai'],
  ['Apni 108-Day Compounding Rhythm Build Karna', 'charon doors mein consistency har market cycle mein tikau clarity deti hai'],
  ['Sensitive Dinon Ko Ruke Bina Respect Dena', 'Janma ya Vadha din par speed thodi halki rakhkar bhi aap safely progress kar sakte hain'],
  ['Unrushed Lunar Reflection Se Deep Creativity', 'jaldbaazi ke shor se door shant sochne ka waqt dabey hue best ideas bahar laata hai'],
  ['Deity Archetypes Ko Practical Mind Prompts Ki Tarah Dekhna', 'traditional symbols apne andar patience, courage aur craft ke real lessons chhupaye hue hain'],
  ['Honest Data Hi User Ke Prati Sabse Bada Respect Hai', 'details missing hone par fake prediction kabhi na dikhana NakshatraLive ka core principle hai'],
  ['Tez Ambition Aur Lunar Rest Ka Sahi Balance', 'periodic recovery demanding mahinon mein bhi aapke dimaag ko razor sharp rakhti hai'],
  ['Partner Communication Ko Tara Bandwidth Se Match Karna', 'dono partners ki lunar bandwidth samajhne se chhoti tone clashes badi nahi banti'],
  ['Precaution Aur Paranoia Ke Beech Ka Clear Farq', 'baarish mein chhata rakhna samajhdari hai, par poore saal baadalon se darna energy waste hai'],
  ['Mind RAM Bachane Ke Liye Daily Input Filter Sudharna', 'subah dimaag mein kya ja raha hai isko filter karna poore din ka balance bachata hai'],
  ['108 Beads Insaani Action Ke Har Rang Ko Cover Karte Hain', '27 Nakshatras ko 4 Padas se multiply karne par practical growth ka poora circle complete hota hai'],
  ['Busy Lives Ke Liye Calm Accountability Design Karna', 'badi checklist ke bajay din ka ek seedha action hamesha zyada consistent result deta hai'],
  ['Shaam Ki Honest Review Se Mental Debt Clear Karna', 'shaam ke do shant minute agle din ki creativity ke liye fresh jagah bana dete hain'],
  ['27 Sectors Se Body, Mind Aur Timing Ka Alignment', 'health routine aur creative sprints ko lunar phases se jodne par daily friction kam hota hai'],
  ['Saal Poora Hone Par Har Fear Loop Peeche Chhodna', '52 weeks ki journey saabit karti hai ki steady awareness har superstition se badi hoti hai'],
  ['Quiet Confidence Ke Saath Firmware Cycle Complete Karna', 'har cycle sharper self-knowledge, steady poise aur nayi clear direction ke saath close hota hai'],
] as const;

const WEEK_BLUEPRINTS: WeekBlueprint[] = Array.from({ length: 52 }, (_, idx) => {
  const weekNumber = idx + 1;
  const topic = FEATURED_TOPICS[idx % 3];
  const nakshatraIndex = (idx % 27) + 1;
  const [titleEn, angleEn] = WEEK_THEMES_EN[idx];
  const [titleHi, angleHi] = WEEK_THEMES_HI[idx];
  const [titleHing, angleHing] = WEEK_THEMES_HINGLISH[idx];

  return {
    weekNumber,
    topic,
    nakshatraIndex,
    title: {
      English: titleEn,
      Hindi: titleHi,
      Hinglish: titleHing,
    },
    preview: {
      English: `How ${angleEn}, and how you can calibrate today’s decisions with zero fear.`,
      Hindi: `${angleHi} — और बिना किसी डर के आज के निर्णय कैसे संतुलित करें।`,
      Hinglish: `${angleHing} — aur bina kisi dar ke aaj ke decisions kaise calibrate karein.`,
    },
    coreAngle: {
      English: angleEn,
      Hindi: angleHi,
      Hinglish: angleHing,
    },
    cognitiveShift: {
      English:
        topic === 'Moon is RAM'
          ? 'Treating the Moon as high-speed working memory rather than permanent fate instantly reduces emotional overwhelm.'
          : topic === '27 Nakshatra - Your Life Firmware'
          ? 'Zooming into 27 lunar stations exposes clear behavioral architecture that broad 12-sign generalizations completely miss.'
          : 'Rejecting fear-mongering replaces passive anxiety with measurable daily timing hygiene.',
      Hindi:
        topic === 'Moon is RAM'
          ? 'चंद्रमा को स्थायी भाग्य के बजाय तेज़ कार्यशील स्मृति (RAM) की तरह देखने से मानसिक बोझ तुरंत घटता है।'
          : topic === '27 Nakshatra - Your Life Firmware'
          ? '27 नक्षत्रों की बारीक गणना जीवन की स्पष्ट संरचना सामने लाती है, जिसे 12 राशियों का सामान्य कथन नहीं पकड़ पाता।'
          : 'भय-आधारित भविष्यवाणियों को नकारने से निष्क्रिय चिंता समाप्त होकर सचेत दैनिक स्पष्टता जन्म लेती है।',
      Hinglish:
        topic === 'Moon is RAM'
          ? 'Moon ko permanent fate ki jagah fast working memory (RAM) ki tarah dekhne se emotional overwhelm turant kam ho jaata hai.'
          : topic === '27 Nakshatra - Your Life Firmware'
          ? '27 Nakshatras ki detail dekhne par clear behavioural design saamne aata hai jo broad 12-sign horoscopes miss kar dete hain.'
          : 'Dar wale claims ko reject karne se passive chinta khatam hoti hai aur calm daily timing clarity milti hai.',
    },
    dailyDiscipline: {
      English:
        'Check your real Lahiri Moon degree once in the morning, respect your active Tara signal, finish one two-minute Bead, and close the loop calmly.',
      Hindi:
        'सुबह एक बार अपना वास्तविक लहरी चंद्र अंश देखें, आज के तारा संकेत का सम्मान करें, एक दो-मिनट की माला पूरी करें और मन शांत रखें।',
      Hinglish:
        'Subah ek baar apna real Lahiri Moon degree check karo, aaj ke Tara signal ko respect do, ek 2-minute ki Bead complete karo aur mind calm rakho.',
    },
  };
});

function buildArticleBody(
  bp: WeekBlueprint,
  lang: LanguageMode
): string {
  const nak = NAKSHATRAS[bp.nakshatraIndex - 1];
  const topic = bp.topic;

  if (lang === 'English') {
    const p1 =
      `Every tradition of self-observation begins with one honest question: why can two days with identical calendars, identical tasks, and identical external conditions feel completely different inside your mind? Most mainstream horoscopes attempt to answer that question by squeezing seven billion lives into twelve broad sun compartments. At NakshatraLive, our entire engineering philosophy starts from a deeper, cleaner premise built around ${bp.coreAngle[lang]}. When we honor how the Moon genuinely travels across the sidereal zodiac, we stop confusing temporary mental weather with permanent destiny and begin reading human clarity with precision.`;

    const p2 =
      `Think of your nervous system and daily mood like a high-speed workspace running on lunar memory. Within the pillar of ${topic}, this week’s reflection draws inspiration from ${nak.name} Nakshatra (Sector ${nak.id} of 27), governed by ${nak.planet} and rooted in the ${nak.element} element under the archetype of ${nak.archetype}. Just as random-access memory holds whatever processes are active in the present moment, the transiting Moon updates your emotional RAM continuously across every degree of sky travel. It does not lock you into defeat; it simply reflects which mental browser tabs are demanding extra bandwidth right now.`;

    const p3 =
      `${bp.cognitiveShift[lang]} Consider how much wasted effort happens when people force life-altering commitments on exhausted emotional RAM, or conversely hesitate during a clean Sampat or Sadhaka window simply because nobody taught them how lunar distance works. By calculating tropical coordinates with real ephemeris astronomy and subtracting the exact date-calibrated Lahiri Ayanamsa, we locate both your Natal Birth Sector and today’s live Moon accurately. Once you see the actual distance between those two sectors, confusion turns into legible feedback.`;

    const p4 =
      `A major pillar of our worldview is what we refuse to do. Modern digital platforms frequently monetize anxiety by attaching dramatic warning labels to planetary alignments, pushing fearful people toward overpriced rituals or superstitious panic. We reject that model completely. Caution windows such as Janma, Vipat, Pratyari, or Vadha are never curses or punishments; they are structured calibration checkpoints. Just as an experienced pilot checks instrument panels carefully before flying through thick cloud cover, a thoughtful person slows down irreversible signatures on high-friction days while continuing meaningful preparation quietly.`;

    const p5 =
      `Inside the 27-Nakshatra framework, practical action matters infinitely more than passive consumption. Each Nakshatra spans exactly thirteen degrees and twenty minutes, divided further into four Padas representing Dharma, Artha, Kama, and Moksha impulses. That 108-part geometry forms the backbone of our 108 Beads daily habit architecture. Instead of asking you to memorize heavy Sanskrit manuals or chase anxious predictions every evening, ${bp.dailyDiscipline[lang]} Over repeated weeks, two focused minutes a day create stronger emotional resilience than hours of scattered reading.`;

    const p6 =
      `Notice too what happens to your relationships, financial judgment, and creative output when fear is removed from the equation. Under ${nak.name}’s symbolic lens of ${nak.symbol} and presiding force ${nak.deity}, strength emerges from steady craftsmanship rather than theatrical urgency. When you know your lunar bandwidth is wide and green, you step forward boldly into conversations, pricing negotiations, and flagship launches. When telemetry indicates sensitivity or slower recovery, you protect sleep, organize existing commitments, refine technical details, and let the passing wave settle cleanly without self-blame.`;

    const p7 =
      `Above all, remember that NakshatraLive exists to hand agency back to your own awareness. Astronomy gives us an honest map of time, never an excuse for helplessness. Whether this week finds you building steady career authority, protecting family harmony, restoring health, or mastering new study material, treat every Tara reading as calm weather telemetry rather than a verdict. Observe clearly, act proportionally, protect your peace of mind, and let consistent daily beads build an unshakeable rhythm across every season ahead.`;

    return [p1, p2, p3, p4, p5, p6, p7, IDEOLOGY_CLOSING_LINE].join('\n\n');
  }

  if (lang === 'Hindi') {
    const p1 =
      `आत्म-अवलोकन की हर सच्ची परंपरा एक सरल लेकिन गहरे प्रश्न से शुरू होती है: समान कैलेंडर, समान कार्य और समान बाहरी परिस्थितियों के बावजूद दो अलग दिनों में हमारे मन की स्थिति बिल्कुल भिन्न क्यों लगती है? प्रचलित बारह राशियों वाले सामान्य भविष्यफल सात अरब लोगों को मोटे बारह खांचों में समेटकर इस सूक्ष्म अंतर को अनदेखा कर देते हैं। NakshatraLive का संपूर्ण दर्शन इस स्पष्ट आधार से आरंभ होता है कि ${bp.coreAngle[lang]}। जब हम वास्तविक आकाश में चंद्रमा की निरयण गति को समझते हैं, तो अस्थायी मानसिक मौसम को स्थायी भाग्य समझने की भूल स्वतः समाप्त हो जाती है।`;

    const p2 =
      `अपने मन और दैनिक भावदशा को किसी तेज़ कार्यशील स्मृति यानी RAM की तरह समझिए। "${topic}" के इस सिद्धांत के अंतर्गत इस सप्ताह का चिंतन ${nak.name} नक्षत्र (27 में से क्रमांक ${nak.id}) की सूक्ष्म प्रकृति से प्रेरित है, जिसके स्वामी ${nak.planet} हैं और जिसका मूल तत्व ${nak.element} है। जिस प्रकार कंप्यूटर की RAM वर्तमान में चल रहे कार्यों का भार संभालती है, ठीक उसी प्रकार गोचर करता हुआ चंद्रमा हर अंश पर आपकी भावनात्मक स्मृति को नया संकेत देता है। यह आपको किसी हार में बांधता नहीं है; यह केवल इतना दिखाता है कि इस क्षण मन के किस हिस्से में अधिक ऊर्जा या सावधानी की आवश्यकता है।`;

    const p3 =
      `${bp.cognitiveShift[lang]} ज़रा सोचिए कि जब लोग भारी मानसिक दबाव में जल्दबाज़ी भरे निर्णय ले लेते हैं, या फिर अनुकूल संपत और साधक तारा होने पर भी अज्ञात भय से आगे नहीं बढ़ पाते, तो कितनी ऊर्जा व्यर्थ होती है। वास्तविक खगोलीय गणना से प्राप्त चंद्र अंश में सटीक तिथि-आधारित लहरी अयनांश घटाकर हम आपके जन्म नक्षत्र और आज के लाइव चंद्रमा का वास्तविक अंतर निकालते हैं। जैसे ही यह सटीक दूरी आपके सामने स्पष्ट होती है, अनिश्चितता एक शांत और उपयोगी संकेत में बदल जाती है।`;

    const p4 =
      `हमारी विचारधारा का सबसे महत्वपूर्ण हिस्सा यह भी है कि हम क्या कभी नहीं करते। आज अनेक मंच ग्रहों के नाम पर डर पैदा करके लोगों को महंगे टोटकों या मानसिक तनाव की ओर धकेलते हैं। हम उस भय-व्यापार को पूरी तरह अस्वीकार करते हैं। जन्म, विपत, प्रत्यरि या वध जैसे संवेदनशील तारा दिन कभी कोई अभिशाप या दंड नहीं होते; वे केवल शांत जांच और सतर्कता के पड़ाव होते हैं। जिस प्रकार एक कुशल चालक घने कोहरे में गति थोड़ी धीमी कर देता है, उसी प्रकार समझदार व्यक्ति संवेदनशील दिनों में बड़े अनुबंध टालकर अपने वर्तमान कार्य को संवारता है।`;

    const p5 =
      `27-नक्षत्र संरचना में केवल पढ़ते रहना पर्याप्त नहीं, बल्कि छोटा व्यावहारिक अभ्यास सबसे अधिक प्रभावी होता है। प्रत्येक नक्षत्र ठीक 13 अंश 20 कला का होता है और आगे धर्म, अर्थ, काम तथा मोक्ष के चार पदों में विभाजित होता है। यही 108 भागों की ज्यामिति हमारी 108 माला दैनिक अभ्यास प्रणाली का आधार है। भारी-भरकम पुस्तकों में उलझने के बजाय, ${bp.dailyDiscipline[lang]} सप्ताह दर सप्ताह किया गया केवल दो मिनट का सचेत अभ्यास बिखरी हुई जानकारी से कहीं अधिक स्थायी मानसिक शक्ति का निर्माण करता है।`;

    const p6 =
      `जब आपके जीवन निर्णय से डर निकल जाता है, तो आपके संबंध, वित्तीय समझ और रचनात्मक कार्य स्वतः निखरने लगते हैं। ${nak.name} नक्षत्र के प्रतीक ${nak.symbol} और अधिष्ठाता ${nak.deity} की प्रेरणा से वास्तविक शक्ति नाटकीय जल्दबाज़ी में नहीं, बल्कि शांत कौशल और धैर्य में बसती है। जब आपका तारा संकेत हरा और समर्थक हो, तो पूरे आत्मविश्वास से नई पहल और महत्वपूर्ण संवाद करें। जब संकेत संवेदनशील हो, तो नींद की रक्षा करें, अधूरे विवरण ठीक करें और बिना आत्म-दोष के लहर को शांत होने दें।`;

    const p7 =
      `सबसे ऊपर यह स्मरण रखें कि NakshatraLive का उद्देश्य आपकी अपनी जागरूकता को मजबूत बनाना है। खगोल विज्ञान हमें समय का ईमानदार मानचित्र देता है, असहायता का कोई बहाना नहीं। चाहे आप करियर में स्थिरता बना रहे हों, परिवार में सामंजस्य बढ़ा रहे हों, स्वास्थ्य सुधार रहे हों या गहन अध्ययन में लगे हों, हर तारा संकेत को शांत मौसम सूचना की तरह देखें। स्पष्ट देखें, संतुलित कदम उठाएं, अपने मन की शांति की रक्षा करें और दैनिक माला अभ्यास से जीवन में स्थिर लय बनाए रखें।`;

    return [p1, p2, p3, p4, p5, p6, p7, IDEOLOGY_CLOSING_LINE].join('\n\n');
  }

  // Hinglish
  const p1 =
    `Self-awareness ki har asli parampara ek seedhe par gehre sawaal se shuru hoti hai: same calendar, same kaam aur same bahari haalaat hone ke baad bhi do alag dinon mein hamara mind bilkul alag kyun mehsoos karta hai? Zyadatar general horoscopes saat arab logon ko sirf baarah broad sun boxes mein daal kar is subtle difference ko miss kar dete hain. NakshatraLive ki poori philosophy is clean sach par khadi hai ki ${bp.coreAngle[lang]}. Jab hum real aasmaan mein Moon ke sidereal safar ko samajhte hain, toh temporary mental weather ko permanent kismat samajhne ki galti khatam ho jaati hai.`;

  const p2 =
    `Apne mind aur daily mood ko ek fast working memory yaani RAM ki tarah samjho. "${topic}" ke is pillar ke andar is hafte ka article ${nak.name} Nakshatra (27 mein se Sector ${nak.id}) ki energy se juda hai, jiske ruler ${nak.planet} hain aur element ${nak.element} hai under ${nak.archetype}. Jaise laptop ki RAM current active apps aur tabs ko hold karti hai, waise hi transit karta hua Moon har degree par aapki emotional RAM ko update karta rehta hai. Yeh aapko kisi haar mein lock nahi karta; yeh sirf dikhata hai ki is waqt mind ke kis hisse par zyada dhyan aur calm pace ki zaroorat hai.`;

  const p3 =
    `${bp.cognitiveShift[lang]} Socho kitni energy bekaar chali jaati hai jab log thaki hui mental RAM par bade faisle rush kar dete hain, ya phir Sampat aur Sadhaka jaise green dinon mein bhi bina wajah ke dar se peeche hat jaate hain. Real astronomical ephemeris se tropical degrees nikaal kar aur exact year-wise Lahiri Ayanamsa minus karke hum aapka Janma Nakshatra aur aaj ka Live Moon calculate karte hain. Jaise hi in dono sectors ke beech ki exact doori saamne aati hai, confusion clear aur useful signal mein badal jaata hai.`;

  const p4 =
    `Hamari ideology ka sabse bada hissa yeh bhi hai ki hum kya kabhi nahi karte. Aaj bahut saare platforms grahon ka naam lekar logon mein panic create karte hain aur mehenge upaay ya dar bechte hain. Hum is fear-business ko poori tarah reject karte hain. Janma, Vipat, Pratyari ya Vadha jaise cautious Tara din kabhi koi shraap ya saza nahi hote; woh sirf calm inspection checkpoints hote hain. Jaise ek samajhdaar driver tez baarish mein speed thodi slow rakhta hai, waise hi clear insaan sensitive dinon mein risky signatures rok kar apni planning refine karta hai.`;

  const p5 =
    `27-Nakshatra system mein sirf theory padhna kaafi nahi hota, balki roz ka chhota practical action sabse zyada farq laata hai. Har Nakshatra exact 13 degree 20 minute ka hota hai aur aage Dharma, Artha, Kama aur Moksha ke 4 Padas mein divide hota hai. Yahi 108-sector geometry hamare 108 Beads daily habit loop ka base hai. Heavy kitabon mein ulajhne ke bajay, ${bp.dailyDiscipline[lang]} Hafte dar hafte kiya gaya sirf 2 minute ka focused practice ghanton ki bikhri hui reading se kahin zyada solid resilience banata hai.`;

  const p6 =
    `Jab aapke decisions se dar bahar nikal jaata hai, toh aapke relationships, money judgment aur creative kaam apne aap clean hone lagte hain. ${nak.name} Nakshatra ke symbol ${nak.symbol} aur deity ${nak.deity} se seekh milti hai ki asli taaqat shor-sharabe mein nahi, balki steady craft aur patience mein hoti hai. Jab aaj ki Tara green aur supportive ho, tab poore confidence se important baatcheet aur launches karo. Aur jab telemetry sensitive ho, tab sleep protect karo, pending details check karo aur bina khud ko blame kiye wave ko settle hone do.`;

  const p7 =
    `Sabse upar yeh baat yaad rakho ki NakshatraLive aapki apni samajh aur self-confidence wapas dene ke liye bana hai. Astronomy humein time ka ek honest map deti hai, lachaari ka bahana nahi. Chahe is hafte aap career growth par focus kar rahe hon, family harmony bana rahe hon, health sudhaar rahe hon ya padhai mein lagan laga rahe hon, har Tara signal ko ek calm weather report ki tarah lo. Clear dekho, balanced action lo, apne mind ki shanti bachao aur roz ek Bead ke saath apna steady rhythm build karo.`;

  return [p1, p2, p3, p4, p5, p6, p7, IDEOLOGY_CLOSING_LINE].join('\n\n');
}

function estimateReadTime(text: string, lang: LanguageMode): string {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(3, Math.round(words / 180));
  if (lang === 'Hindi') return `${mins} मिनट पठन`;
  if (lang === 'Hinglish') return `${mins} min padhne ka samay`;
  return `${mins} min read`;
}

export function buildIdeologyArticle(
  weekNumber: number,
  language: LanguageMode,
  now: Date = new Date()
): IdeologyArticle | null {
  if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 52) {
    return null;
  }
  const bp = WEEK_BLUEPRINTS[weekNumber - 1];
  if (!bp) return null;

  const content = buildArticleBody(bp, language);
  return {
    id: getIdeologyDocId(weekNumber, language),
    title: bp.title[language],
    topic: bp.topic,
    content,
    publishDate: getPublishDateForWeek(weekNumber, now),
    weekNumber,
    language,
    readTime: estimateReadTime(content, language),
    preview: bp.preview[language],
  };
}

export function getAll52IdeologyArticles(
  language: LanguageMode,
  now: Date = new Date()
): IdeologyArticle[] {
  const list: IdeologyArticle[] = [];
  for (let w = 1; w <= 52; w++) {
    const art = buildIdeologyArticle(w, language, now);
    if (art) list.push(art);
  }
  return list;
}

export function getFeaturedTopicLatestArticle(
  topic: IdeologyTopic,
  language: LanguageMode,
  now: Date = new Date()
): IdeologyArticle {
  const info = getIdeologyWeekInfo(now);
  // Find the most recent week <= current weekNumber matching this featured topic
  for (let w = info.weekNumber; w >= 1; w--) {
    if (WEEK_BLUEPRINTS[w - 1]?.topic === topic) {
      const found = buildIdeologyArticle(w, language, now);
      if (found) return found;
    }
  }
  // Fallback in early weeks (e.g. Week 1 looking at Topic 2 or Topic 3):
  // Assign past cycle dates (before activeMondayIso) only if topic hasn't aired in current cycle yet
  const firstIdx = WEEK_BLUEPRINTS.findIndex((b) => b.topic === topic);
  const targetWeek = firstIdx >= 0 ? firstIdx + 1 : 1;
  const fallback = buildIdeologyArticle(targetWeek, language, now)!;
  return fallback;
}

export function buildPersonalNakshatraConnection(
  janmaNak: NakshatraInfo,
  todayTara: TaraInfo,
  topic: IdeologyTopic,
  language: LanguageMode
): string {
  if (language === 'Hindi') {
    if (topic === 'Moon is RAM') {
      return `आपके नक्षत्र से संबंध: आपका जन्म नक्षत्र ${janmaNak.name} (${janmaNak.planet} स्वामी, ${janmaNak.element} तत्व) है — आज की ${todayTara.name} तारा में भावनात्मक RAM शांत रखने से आपका निर्णय सबसे सटीक रहेगा।`;
    }
    if (topic === '27 Nakshatra - Your Life Firmware') {
      return `आपके नक्षत्र से संबंध: ${janmaNak.name} नक्षत्र (क्रमांक ${janmaNak.id}/27, देवता ${janmaNak.deity}) आपका मूल जीवन तंत्र है — आज ${todayTara.name} तारा इसे ${todayTara.coreMeaningByLang.Hindi} की दिशा दे रही है।`;
    }
    return `आपके नक्षत्र से संबंध: आपके ${janmaNak.name} (${janmaNak.gana} गण) स्वभाव के लिए आज की ${todayTara.name} तारा भय का नहीं, बल्कि शांत और सचेत कदम बढ़ाने का संकेत है।`;
  }

  if (language === 'English') {
    if (topic === 'Moon is RAM') {
      return `Connection to your Nakshatra: Because your birth Moon sits in ${janmaNak.name} (${janmaNak.planet}-ruled, ${janmaNak.element} element), keeping your mental cache uncluttered under today’s ${todayTara.name} Tara sharpens your judgment.`;
    }
    if (topic === '27 Nakshatra - Your Life Firmware') {
      return `Connection to your Nakshatra: ${janmaNak.name} (Sector #${janmaNak.id} of 27, guided by ${janmaNak.deity}) forms your natal firmware, which today’s ${todayTara.name} Tara calibrates toward ${todayTara.coreMeaningByLang.English.toLowerCase()}.`;
    }
    return `Connection to your Nakshatra: For your ${janmaNak.name} (${janmaNak.gana} Gana) temperament, today’s ${todayTara.name} Tara is calm timing feedback — never a source of fear.`;
  }

  // Hinglish (uses exact requested phrase)
  if (topic === 'Moon is RAM') {
    return `Aapke Nakshatra se connection: Aapka Janma Nakshatra ${janmaNak.name} (${janmaNak.planet} ruler, ${janmaNak.element} element) hai — aaj ki ${todayTara.name} Tara mein emotional RAM fresh rakhne se aapke decisions razor-sharp rahenge.`;
  }
  if (topic === '27 Nakshatra - Your Life Firmware') {
    return `Aapke Nakshatra se connection: ${janmaNak.name} (Sector #${janmaNak.id}/27, Deity ${nakDeityShort(janmaNak)}) aapka asli life firmware hai, jise aaj ki ${todayTara.name} Tara ${todayTara.coreMeaningByLang.Hinglish} ki direction de rahi hai.`;
  }
  return `Aapke Nakshatra se connection: Aapke ${janmaNak.name} (${janmaNak.gana} Gana) nature ke liye aaj ki ${todayTara.name} Tara kisi dar ka sanket nahi, balki shant aur sahi timing ka guidance hai.`;
}

function nakDeityShort(nak: NakshatraInfo): string {
  return nak.deity;
}

export function countArticleWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}
