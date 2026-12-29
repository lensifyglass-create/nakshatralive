import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import confetti from 'canvas-confetti';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Crown,
  FileDown,
  Flame,
  Globe,
  Home,
  Layers,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Moon,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  deleteAllUserDataFromFirestore,
  loadUserFromFirestore,
  saveSignedEntitlementToFirestore,
  saveProgressToFirestore,
  saveUserBeadStatsToFirestore,
  saveUserPreferencesToFirestore,
  saveUserProfileToFirestore,
} from './firebase';
import {
  DEFAULT_PARTNER,
  DEFAULT_PROFILE,
  NAKSHATRAS,
  RASHIS,
  TARA_TABLE,
  build108BeadsCatalog,
  buildBirthDateUtc,
  buildInitialJourney,
  calculateDailyScores,
  calculateTaraBala,
  calculateTaraDistanceSteps,
  computeDailyMoonSignHoroscope,
  computeNakshatraCompatibility,
  computeRealStreak,
  computeRelationshipDecode,
  findExactCityFromSaved,
  formatCityFullLabel,
  getAstroLongitudes,
  getNatalChartHouses,
  getTaraLifeSignals,
  getBeadForIsoDate,
  getDoorForBead,
  getIstNowDetails,
  hasPartnerBirthData,
  hasUserBirthData,
  runAccuracySelfTests,
  type DecodeSubView,
  type GoalType,
  type JourneyState,
  type LanguageMode,
  type MatchContextType,
  type PartnerProfile,
  type PdfReportType,
  type PlanId,
  type ReminderTime,
  type SavedMatchProfile,
  type SignedWorkerEntitlement,
  type TabId,
  type TaraInfo,
  type UserEntitlement,
  type UserProfile,
  type UserSubscription,
} from './nakshatraData';
import { TRANSLATIONS } from './i18n';
import {
  PLAN_CATALOG,
  canPlanDownloadReport,
} from './lifeSummaryEngine';
import {
  NakshatraWheel,
  ProgressRing108,
  StarfieldBackdrop,
} from './components/CelestialVisuals';
import { AuthGate } from './components/AuthGate';
import { CitySearchPicker } from './components/CitySearchPicker';
import { DecodeWorkspace } from './components/DecodeWorkspace';
import { HeroLeftLifeSignals } from './components/HeroLeftLifeSignals';
import { IdeologyPage } from './components/IdeologyPage';
import { NakshatraSaathiBot, type SaathiKundliContext } from './components/NakshatraSaathiBot';
import { DailyHoroscopeSection } from './components/DailyHoroscopeSection';
import { buildIdeologyArticle, getIdeologyWeekInfo } from './ideologyEngine';
import {
  PaywallModal,
  PlansAndPdfHub,
} from './components/PlansAndPdfHub';

const STORAGE_PROFILE_KEY = 'nakshatralive_profile_v2';
const STORAGE_PARTNER_KEY = 'nakshatralive_partner_v2';
const STORAGE_SAVED_MATCHES_KEY = 'nakshatralive_saved_matches_v1';
const STORAGE_JOURNEY_KEY = 'nakshatralive_journey_v2';
const STORAGE_SAVED_PROFILES_PREFIX = 'nakshatralive_saved_profiles_v1_';
const STORAGE_STAR_ANIM_KEY = 'nakshatralive_star_anim_v1';
const STORAGE_LOW_POWER_KEY = 'nakshatralive_low_power_v1';

interface SavedUserBirthEntry {
  name: string;
  dobDay: string;
  dobMonth: string;
  dobYear: string;
  birthHour: string;
  birthMinute: string;
  birthAmPm: 'AM' | 'PM';
  city: UserProfile['city'];
  goal: GoalType;
  language: LanguageMode;
}

function saveUserBirthEntryForUid(uid: string, p: UserProfile) {
  const cleanName = p.name.trim();
  if (!uid || !cleanName || !p.city || !p.dobDay || !p.dobMonth || !p.dobYear) return;
  try {
    const key = `${STORAGE_SAVED_PROFILES_PREFIX}${uid}`;
    const raw = localStorage.getItem(key);
    const map: Record<string, SavedUserBirthEntry> = raw ? JSON.parse(raw) : {};
    map[cleanName.toLowerCase()] = {
      name: cleanName,
      dobDay: p.dobDay,
      dobMonth: p.dobMonth,
      dobYear: p.dobYear,
      birthHour: p.birthHour,
      birthMinute: p.birthMinute,
      birthAmPm: p.birthAmPm,
      city: p.city,
      goal: p.goal,
      language: p.language,
    };
    localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function lookupSavedBirthEntryForUid(uid: string, typedName: string): SavedUserBirthEntry | null {
  const normalized = typedName.trim().toLowerCase();
  if (!uid || !normalized) return null;
  try {
    const raw = localStorage.getItem(`${STORAGE_SAVED_PROFILES_PREFIX}${uid}`);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, SavedUserBirthEntry>;
    return map[normalized] || null;
  } catch {
    return null;
  }
}

const DEFAULT_SUBSCRIPTION: UserSubscription = {
  planId: 'free',
  status: 'active',
  paidAmountInr: 0,
  oneTimeDownloadsUsed: 0,
  expiresAt: null,
};

// ============================================================================
// REACT ERROR BOUNDARY
// ============================================================================

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'Unexpected error' };
  }

  render() {
    if (this.state.hasError) {
      let lang: LanguageMode = 'English';
      try {
        const saved = localStorage.getItem(STORAGE_PROFILE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<UserProfile>;
          if (parsed.language === 'Hindi' || parsed.language === 'Hinglish' || parsed.language === 'English') {
            lang = parsed.language;
          }
        }
      } catch {
        // ignore
      }
      const m = TRANSLATIONS[lang].misc;

      return (
        <div className="min-h-screen bg-gradient-to-b from-[#050A1F] to-[#0A1230] text-[#F5F2EB] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[20px] border border-[#D4AF37]/40 bg-[#0B1226]/90 p-6 space-y-4 text-center">
            <h2 className="font-display text-2xl font-bold text-[#FFD700]">{m.recoveryTitle}</h2>
            <p className="text-sm text-[#F5F2EB]/75">{m.recoveryDesc}</p>
            <button
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold cursor-pointer"
            >
              {m.resumeApp}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ============================================================================
// MAIN APPLICATION
// ============================================================================

function getSignedWorkerEntitlement(entitlement: UserEntitlement): SignedWorkerEntitlement | null {
  if (
    entitlement.planId !== 'monthly' &&
    entitlement.planId !== 'yearly' &&
    entitlement.planId !== 'lifetime'
  ) {
    return null;
  }
  return {
    uid: entitlement.userId,
    planId: entitlement.planId,
    txnid: entitlement.txnid,
    amountInr: entitlement.paidAmountInr,
    expiresAt: entitlement.expiresAt ?? null,
    issuedAt: entitlement.verifiedAt,
  };
}

async function verifyWorkerEntitlement(
  user: FirebaseUser,
  entitlement: SignedWorkerEntitlement,
  signature: string
): Promise<SignedWorkerEntitlement | null> {
  const idToken = await user.getIdToken();
  const response = await fetch('/api/entitlements/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ entitlement, signature }),
  });
  const result = (await response.json().catch(() => null)) as {
    ok?: boolean;
    entitlement?: SignedWorkerEntitlement;
  } | null;
  if (!response.ok || !result?.ok || !result.entitlement) return null;
  if (
    result.entitlement.uid !== user.uid ||
    result.entitlement.txnid !== entitlement.txnid ||
    result.entitlement.planId !== entitlement.planId ||
    result.entitlement.amountInr !== entitlement.amountInr ||
    result.entitlement.expiresAt !== entitlement.expiresAt ||
    result.entitlement.issuedAt !== entitlement.issuedAt
  ) {
    return null;
  }
  return result.entitlement;
}

function toFirestoreEntitlement(
  entitlement: SignedWorkerEntitlement,
  signature: string
): UserEntitlement {
  return {
    userId: entitlement.uid,
    kundliPDF: true,
    paymentStatus: 'SUCCESS',
    planId: entitlement.planId,
    txnid: entitlement.txnid,
    mihpayid: entitlement.txnid,
    payuSaltVerified: true,
    saltProof: signature,
    paidAmountInr: entitlement.amountInr,
    expiresAt: entitlement.expiresAt,
    oneTimeDownloadsUsed: 0,
    verifiedAt: entitlement.issuedAt,
  };
}

function subscriptionFromEntitlement(entitlement: UserEntitlement): UserSubscription {
  const isExpired = Boolean(
    entitlement.expiresAt && Date.now() >= Date.parse(entitlement.expiresAt)
  );
  return {
    planId: entitlement.planId,
    status: isExpired ? 'expired' : 'active',
    paidAmountInr: entitlement.paidAmountInr,
    purchasedAt: entitlement.verifiedAt,
    expiresAt: entitlement.expiresAt ?? null,
    orderId: entitlement.txnid,
    paymentId: entitlement.mihpayid,
    paymentMethod: 'payu',
    oneTimeDownloadsUsed: 0,
    serverProof: entitlement.saltProof,
  };
}

function NakshatraLiveApp() {
  const [authReady, setAuthReady] = useState<boolean>(() => !auth);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [welcomeBanner, setWelcomeBanner] = useState<string | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TabId | 'saathi'>('home');
  const [decodeSubView, setDecodeSubView] = useState<DecodeSubView>('personal');
  const [now, setNow] = useState<Date>(() => new Date());
  const [liveMoonDate, setLiveMoonDate] = useState<Date>(() => new Date());
  const [, setProfileTapCount] = useState<number>(0);
  const [showAstroDebug, setShowAstroDebug] = useState<boolean>(false);

  const [profile, setProfile] = useState<UserProfile>(() => DEFAULT_PROFILE);

  const [partner, setPartner] = useState<PartnerProfile>(() => DEFAULT_PARTNER);

  const [matchContext, setMatchContext] = useState<MatchContextType>('Romantic');
  const [savedMatches, setSavedMatches] = useState<SavedMatchProfile[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_SAVED_MATCHES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed as SavedMatchProfile[];
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [journey, setJourney] = useState<JourneyState>(() => buildInitialJourney());

  const [starAnimation, setStarAnimation] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_STAR_ANIM_KEY);
      if (saved === 'false') return false;
    } catch {
      // ignore
    }
    return true;
  });

  const [lowPowerMode, setLowPowerMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_LOW_POWER_KEY) === 'true';
    } catch {
      // ignore
    }
    return false;
  });

  // Onboarding Wizard State
  const [showOnboarding, setShowOnboarding] = useState<boolean>(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [draftProfile, setDraftProfile] = useState<UserProfile>(profile);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [calculatingWizard, setCalculatingWizard] = useState<boolean>(false);
  const [wizardResultReady, setWizardResultReady] = useState<boolean>(false);

  // Interactive Nakshatra Selection & Journey Filter
  const [selectedSectorId, setSelectedSectorId] = useState<number>(1);
  const [expandedHomeCard, setExpandedHomeCard] = useState<'moon' | 'sector' | 'decode' | null>(null);
  const [beadFilter, setBeadFilter] = useState<
    'ALL' | 'DONE' | 'PENDING' | 'Dharma Door' | 'Artha Door' | 'Kama Door' | 'Moksha Door'
  >('ALL');
  const [beadCompleteFlash, setBeadCompleteFlash] = useState<boolean>(false);
  const [beadToastMsg, setBeadToastMsg] = useState<string | null>(null);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(
    () => getIstNowDetails(new Date()).istIsoDate
  );

  // Notification Bell, Profile Validation & Modals
  const [showNotifications, setShowNotifications] = useState<boolean>(false);
  const [unreadNotifications, setUnreadNotifications] = useState<boolean>(true);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);
  const [deletingData, setDeletingData] = useState<boolean>(false);
  const [copiedToast, setCopiedToast] = useState<boolean>(false);
  const [profileSavedToast, setProfileSavedToast] = useState<boolean>(false);
  const [profileErrorMsg, setProfileErrorMsg] = useState<string | null>(null);
  const [reminderStatusMsg, setReminderStatusMsg] = useState<string | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState<boolean>(false);
  const [emailInputDraft, setEmailInputDraft] = useState<string>('');
  const [emailInputError, setEmailInputError] = useState<string | null>(null);
  const [emailSuccessToast, setEmailSuccessToast] = useState<boolean>(false);
  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);
  const [shareErrorMsg, setShareErrorMsg] = useState<string | null>(null);
  const [shareCopiedFlash, setShareCopiedFlash] = useState<boolean>(false);

  // Subscription, Entitlement, Paywall, PayU Checkout & Server-Enforced PDF State
  const [subscription, setSubscription] = useState<UserSubscription>(DEFAULT_SUBSCRIPTION);
  const [entitlement, setEntitlement] = useState<UserEntitlement | null>(null);
  const [paywallReportType, setPaywallReportType] = useState<PdfReportType | null>(null);
  const [downloadingPdfReport, setDownloadingPdfReport] = useState<PdfReportType | null>(null);
  const [billingErrorMsg, setBillingErrorMsg] = useState<string | null>(null);
  const [nameModalOpen, setNameModalOpen] = useState<boolean>(false);
  const [pendingPdfAfterName, setPendingPdfAfterName] = useState<PdfReportType>('kundli');
  const [nameDraft, setNameDraft] = useState<string>('');
  const [nameModalError, setNameModalError] = useState<string | null>(null);
  const [savingNameForPdf, setSavingNameForPdf] = useState<boolean>(false);
  const [pendingLegacyPayuReturn, setPendingLegacyPayuReturn] = useState<{
    entitlement: SignedWorkerEntitlement;
    signature: string;
  } | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('legacy_payu_status')) return null;
    const encodedEntitlement = params.get('entitlement') || '';
    const signature = params.get('signature') || '';
    try {
      const base64 = encodedEntitlement.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
      const parsed = JSON.parse(new TextDecoder().decode(bytes)) as SignedWorkerEntitlement;
      if (
        params.get('legacy_payu_status') !== 'success' ||
        !signature ||
        !parsed.uid ||
        !parsed.planId ||
        !parsed.txnid ||
        !Number.isInteger(parsed.amountInr) ||
        !parsed.issuedAt
      ) {
        window.history.replaceState({}, '', window.location.pathname);
        return null;
      }
      return { entitlement: parsed, signature };
    } catch {
      window.history.replaceState({}, '', window.location.pathname);
      return null;
    }
  });

  const decodeSectionRef = useRef<HTMLElement | null>(null);

  // Live IST clock tick (1s) + Real Live Moon recalculation on open & every 60 minutes
  useEffect(() => {
    const clockId = window.setInterval(() => setNow(new Date()), 1000);
    const moonId = window.setInterval(() => setLiveMoonDate(new Date()), 60 * 60 * 1000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setLiveMoonDate(new Date());
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(clockId);
      window.clearInterval(moonId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Clear local user data helper
  const clearAllLocalUserData = () => {
    try {
      localStorage.removeItem(STORAGE_PROFILE_KEY);
      localStorage.removeItem(STORAGE_PARTNER_KEY);
      localStorage.removeItem(STORAGE_SAVED_MATCHES_KEY);
      localStorage.removeItem(STORAGE_JOURNEY_KEY);
      localStorage.removeItem('nakshatralive_guest_active_v2');
    } catch {
      // ignore
    }
  };

  // Firebase Auth listener + strict per-account isolation + auto-load Firestore user + progress
  useEffect(() => {
    clearAllLocalUserData();
    if (!auth) {
      setAuthReady(true);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (!user) {
        clearAllLocalUserData();
        setProfile(DEFAULT_PROFILE);
        setDraftProfile(DEFAULT_PROFILE);
        setPartner(DEFAULT_PARTNER);
        setSavedMatches([]);
        setJourney(buildInitialJourney());
        setSubscription(DEFAULT_SUBSCRIPTION);
        setEntitlement(null);
        setWelcomeBanner(null);
        setShowOnboarding(false);
        return;
      }

      // Immediately isolate session when an authenticated user logs in
      clearAllLocalUserData();
      setPartner(DEFAULT_PARTNER);
      setSavedMatches([]);
      setJourney(buildInitialJourney());
      setSubscription(DEFAULT_SUBSCRIPTION);
      setEntitlement(null);
      setWelcomeBanner(null);
      setShowOnboarding(false);

      const currentIstIso = getIstNowDetails(new Date()).istIsoDate;

      try {
        const { userDoc, progressDocs, entitlementDoc } = await loadUserFromFirestore(user.uid);
        let verifiedEntitlement: UserEntitlement | null = null;
        const signedEntitlement = entitlementDoc && getSignedWorkerEntitlement(entitlementDoc);
        if (signedEntitlement && entitlementDoc?.saltProof) {
          const verified = await verifyWorkerEntitlement(
            user,
            signedEntitlement,
            entitlementDoc.saltProof
          );
          if (verified) verifiedEntitlement = toFirestoreEntitlement(verified, entitlementDoc.saltProof);
        }

        const storedPlanId = String(
          (entitlementDoc as { planId?: unknown } | null)?.planId ??
            (userDoc?.subscription as { planId?: unknown } | undefined)?.planId ??
            ''
        );
        if (!verifiedEntitlement && ['one_time', 'one-time', 'onetime'].includes(storedPlanId)) {
          const legacyTxnid =
            entitlementDoc?.txnid ||
            userDoc?.subscription?.orderId ||
            userDoc?.subscription?.paymentId ||
            '';
          if (legacyTxnid) {
            try {
              const idToken = await user.getIdToken();
              const response = await fetch('/api/entitlements/legacy-migrate', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idToken}`,
                },
                body: JSON.stringify({ txnid: legacyTxnid }),
              });
              const migration = (await response.json().catch(() => null)) as {
                ok?: boolean;
                entitlement?: SignedWorkerEntitlement;
                signature?: string;
              } | null;
              if (response.ok && migration?.ok && migration.entitlement && migration.signature) {
                const verified = await verifyWorkerEntitlement(
                  user,
                  migration.entitlement,
                  migration.signature
                );
                if (verified) {
                  verifiedEntitlement = toFirestoreEntitlement(verified, migration.signature);
                  await saveSignedEntitlementToFirestore(user.uid, verifiedEntitlement);
                }
              }
            } catch (error) {
              console.warn('Historical PayU entitlement verification failed', error);
            }
          }
        }

        setEntitlement(verifiedEntitlement);
        setSubscription(
          verifiedEntitlement ? subscriptionFromEntitlement(verifiedEntitlement) : DEFAULT_SUBSCRIPTION
        );
        if (userDoc) {
          const [dd, mm, yyyy] = (userDoc.dob || '').split('/');
          const [hm, ap] = (userDoc.birthTime || '').split(' ');
          const [hh, min] = (hm || '').split(':');

          const matchedCity = findExactCityFromSaved(
            userDoc.birthPlace,
            userDoc.birthCityLat,
            userDoc.birthCityLon,
            userDoc.birthTzOffset
          );

          const resolvedLang: LanguageMode =
            userDoc.language === 'Hindi' || userDoc.language === 'Hinglish' || userDoc.language === 'English'
              ? userDoc.language
              : 'English';

          const hydratedProfile: UserProfile = {
            name: userDoc.name || '',
            language: resolvedLang,
            languageSelected: true,
            dobDay: dd || '',
            dobMonth: mm || '',
            dobYear: yyyy || '',
            birthHour: hh || '',
            birthMinute: min || '',
            birthAmPm: ap === 'PM' ? 'PM' : 'AM',
            city: matchedCity,
            goal: userDoc.goal || 'Career',
            onboarded: Boolean(userDoc.name && dd && mm && yyyy && matchedCity),
            email: userDoc.email || user.email || undefined,
            photoUrl: userDoc.photoUrl || user.photoURL || undefined,
            reminderEnabled: Boolean(userDoc.reminderEnabled),
            reminderTime: userDoc.reminderTime || '08:00',
          };

          setProfile(hydratedProfile);
          setDraftProfile(hydratedProfile);
          if (hydratedProfile.onboarded) {
            saveUserBirthEntryForUid(user.uid, hydratedProfile);
          }
          setWelcomeBanner(`${TRANSLATIONS[resolvedLang].home.welcomeBack}, ${hydratedProfile.name}`);

          if (progressDocs.length > 0) {
            const sorted = [...progressDocs].sort((a, b) => b.date.localeCompare(a.date));
            const allCompletedBeads = Array.from(
              new Set(
                sorted.flatMap((p) =>
                  p.completedBeads && p.completedBeads.length > 0
                    ? p.completedBeads
                    : p.beadCompleted
                    ? [p.beadNumber]
                    : []
                )
              )
            );
            const completedDates = sorted.filter((p) => p.beadCompleted).map((p) => p.date);
            const realStreak = computeRealStreak(completedDates, currentIstIso);
            const latestDone = sorted.find((p) => p.beadCompleted);
            setJourney({
              completedBeads: allCompletedBeads,
              streak: realStreak,
              lastCompletedDate: latestDone ? latestDone.date : null,
              completedDates,
            });
          } else {
            setJourney(buildInitialJourney());
          }
        } else {
          // Brand new authenticated user -> Language Selection screen first (languageSelected: false), NO demo data!
          const baseName = (user.displayName || '').trim();
          const freshProfile: UserProfile = {
            ...DEFAULT_PROFILE,
            name: baseName,
            email: user.email || undefined,
            photoUrl: user.photoURL || undefined,
            language: 'English',
            languageSelected: false,
            onboarded: false,
            city: null,
          };
          setProfile(freshProfile);
          setDraftProfile(freshProfile);
          setJourney(buildInitialJourney());
          setSubscription(DEFAULT_SUBSCRIPTION);
          setEntitlement(null);
        }
      } catch {
        // Fallback offline new profile without fake demo data
        const freshOffline: UserProfile = {
          ...DEFAULT_PROFILE,
          name: (user.displayName || '').trim(),
          email: user.email || undefined,
          photoUrl: user.photoURL || undefined,
          language: 'English',
          languageSelected: false,
          onboarded: false,
          city: null,
        };
        setProfile(freshOffline);
        setDraftProfile(freshOffline);
        setSubscription(DEFAULT_SUBSCRIPTION);
        setEntitlement(null);
      }
    });

    return () => unsub();
  }, []);

  // LocalStorage persistence (scoped only while authenticated session is active)
  useEffect(() => {
    if (!firebaseUser) return;
    try {
      localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile, firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    try {
      localStorage.setItem(STORAGE_PARTNER_KEY, JSON.stringify(partner));
    } catch {
      // ignore
    }
  }, [partner, firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    try {
      localStorage.setItem(STORAGE_JOURNEY_KEY, JSON.stringify(journey));
    } catch {
      // ignore
    }
  }, [journey, firebaseUser]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_STAR_ANIM_KEY, String(starAnimation));
    } catch {
      // ignore
    }
  }, [starAnimation]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOW_POWER_KEY, String(lowPowerMode));
    } catch {
      // ignore
    }
  }, [lowPowerMode]);

  // ==========================================================================
  // LIVE & NATAL ASTRONOMICAL COMPUTATIONS (EXACT FORMULAS 1 - 8)
  // ==========================================================================

  const lang: LanguageMode = profile.language;
  const t = TRANSLATIONS[lang];
  const userReady = hasUserBirthData(profile);
  const partnerReady = hasPartnerBirthData(partner);

  const accuracyReport = useMemo(() => runAccuracySelfTests(), []);
  const istInfo = useMemo(() => getIstNowDetails(now), [now]);
  const liveMoonIst = useMemo(() => getIstNowDetails(liveMoonDate), [liveMoonDate]);

  const refLat = profile.city?.lat ?? 28.61;
  const refLon = profile.city?.lon ?? 77.2;
  const refTz = profile.city?.tzOffsetHours ?? 5.5;

  const liveAstro = useMemo(
    () => getAstroLongitudes(liveMoonDate, refLat, refLon, refTz),
    [liveMoonDate, refLat, refLon, refTz]
  );

  const natalBirthDate = useMemo(() => buildBirthDateUtc(profile), [profile]);
  const natalAstro = useMemo(
    () => getAstroLongitudes(natalBirthDate, refLat, refLon, refTz),
    [natalBirthDate, refLat, refLon, refTz]
  );
  const natalChartHouses = useMemo(
    () => getNatalChartHouses(natalBirthDate, natalAstro.lagnaRashiNum),
    [natalBirthDate, natalAstro.lagnaRashiNum]
  );

  const liveNakshatra = NAKSHATRAS[liveAstro.moonNakshatraNum - 1];
  const liveRashi = RASHIS[liveAstro.moonRashiNum - 1];

  const janmaNakshatra = NAKSHATRAS[natalAstro.moonNakshatraNum - 1];
  const janmaRashi = RASHIS[natalAstro.moonRashiNum - 1];
  const naamAkshar = janmaNakshatra.akshar[natalAstro.moonPada - 1];

  const lagnaNakshatra = NAKSHATRAS[natalAstro.lagnaNakshatraNum - 1];
  const lagnaRashi = RASHIS[natalAstro.lagnaRashiNum - 1];

  const sunNakshatra = NAKSHATRAS[natalAstro.sunNakshatraNum - 1];
  const sunRashi = RASHIS[natalAstro.sunRashiNum - 1];

  const taraNumber = calculateTaraBala(liveNakshatra.id, janmaNakshatra.id);
  const todayTara = TARA_TABLE[taraNumber];
  const goldEnergyPct = calculateDailyScores(todayTara.number, liveAstro).goldEnergyPct;

  const saathiKundli: SaathiKundliContext = useMemo(() => {
    const venusRashi = RASHIS[natalAstro.venusRashiNum - 1];
    const venusNak = NAKSHATRAS[natalAstro.venusNakshatraNum - 1];
    const venusHouseFromLagna = ((natalAstro.venusRashiNum - natalAstro.lagnaRashiNum + 12) % 12) + 1;
    const fourthHouseRashi = RASHIS[(natalAstro.lagnaRashiNum + 2) % 12];
    const seventhHouseRashi = RASHIS[natalAstro.seventhHouseRashiNum - 1];
    const formattedDob =
      profile.dobDay && profile.dobMonth && profile.dobYear
        ? `${profile.dobDay.padStart(2, '0')}/${profile.dobMonth.padStart(2, '0')}/${profile.dobYear}`
        : '';
    const formattedBirthTime =
      profile.birthHour && profile.birthMinute
        ? `${profile.birthHour}:${profile.birthMinute.padStart(2, '0')} ${profile.birthAmPm}`
        : '';

    const romanticDecode = computeRelationshipDecode({
      context: 'Romantic',
      lang,
      janmaNak: janmaNakshatra,
      natalAstro,
      liveNak: liveNakshatra,
      liveAstro,
      todayTaraNum: todayTara.number,
    });

    const propertyDecode = computeRelationshipDecode({
      context: 'Property',
      lang,
      janmaNak: janmaNakshatra,
      natalAstro,
      liveNak: liveNakshatra,
      liveAstro,
      todayTaraNum: todayTara.number,
    });
    const propertyYogPct = propertyDecode.score;

    const signalsEn = getTaraLifeSignals(todayTara.number, 'English', liveAstro).signals;
    const signalsHi = getTaraLifeSignals(todayTara.number, 'Hindi', liveAstro).signals;
    const signalsHg = getTaraLifeSignals(todayTara.number, 'Hinglish', liveAstro).signals;

    const findSig = (list: ReturnType<typeof getTaraLifeSignals>['signals'], dom: 'money' | 'career' | 'health') =>
      list.find((s) => s.domain === dom);

    return {
      userName: profile.name || 'Friend',
      dob: formattedDob,
      birthTime: formattedBirthTime,
      birthPlace: profile.city ? formatCityFullLabel(profile.city) : '',
      janmaNakshatraName: janmaNakshatra.name,
      janmaNakshatraNumber: janmaNakshatra.id,
      janmaPada: natalAstro.moonPada,
      janmaRashiName: janmaRashi.name,
      naamAkshar,
      janmaPlanet: janmaNakshatra.planet,
      janmaGana: janmaNakshatra.gana,
      janmaElement: janmaNakshatra.element,
      lagnaRashiName: lagnaRashi.name,
      lagnaNakshatraName: lagnaNakshatra.name,
      sunRashiName: sunRashi.name,
      venusRashiName: venusRashi.name,
      venusNakshatraName: venusNak.name,
      venusHouseFromLagna,
      fourthHouseRashiName: fourthHouseRashi.name,
      fourthHouseLord: fourthHouseRashi.lord,
      seventhHouseRashiName: seventhHouseRashi.name,
      seventhHouseLord: seventhHouseRashi.lord,
      liveMoonNakshatraName: liveNakshatra.name,
      liveMoonPada: liveAstro.moonPada,
      todayIstDate: istInfo.dateOnlyIst,
      todayTaraName: todayTara.name,
      todayTaraNumber: todayTara.number,
      todayGoldEnergyPct: goldEnergyPct,
      todayMeaningByLang: todayTara.coreMeaningByLang,
      todayDoByLang: {
        English: todayTara.karoByLang.English[0] || todayTara.action.English,
        Hindi: todayTara.karoByLang.Hindi[0] || todayTara.action.Hindi,
        Hinglish: todayTara.karoByLang.Hinglish[0] || todayTara.action.Hinglish,
      },
      todayAvoidByLang: {
        English: todayTara.matKaroByLang.English[0] || '',
        Hindi: todayTara.matKaroByLang.Hindi[0] || '',
        Hinglish: todayTara.matKaroByLang.Hinglish[0] || '',
      },
      premYogPct: romanticDecode.score,
      propertyYogPct,
      signalMoneyPct: findSig(signalsEn, 'money')?.pct ?? goldEnergyPct,
      signalCareerPct: findSig(signalsEn, 'career')?.pct ?? goldEnergyPct,
      signalHealthPct: findSig(signalsEn, 'health')?.pct ?? goldEnergyPct,
      signalMoneyAdviceByLang: {
        English: findSig(signalsEn, 'money')?.advice || todayTara.action.English,
        Hindi: findSig(signalsHi, 'money')?.advice || todayTara.action.Hindi,
        Hinglish: findSig(signalsHg, 'money')?.advice || todayTara.action.Hinglish,
      },
      signalCareerAdviceByLang: {
        English: findSig(signalsEn, 'career')?.advice || todayTara.action.English,
        Hindi: findSig(signalsHi, 'career')?.advice || todayTara.action.Hindi,
        Hinglish: findSig(signalsHg, 'career')?.advice || todayTara.action.Hinglish,
      },
      signalHealthAdviceByLang: {
        English: findSig(signalsEn, 'health')?.advice || todayTara.action.English,
        Hindi: findSig(signalsHi, 'health')?.advice || todayTara.action.Hindi,
        Hinglish: findSig(signalsHg, 'health')?.advice || todayTara.action.Hinglish,
      },
    };
  }, [
    profile.name,
    profile.dobDay,
    profile.dobMonth,
    profile.dobYear,
    profile.birthHour,
    profile.birthMinute,
    profile.birthAmPm,
    profile.city,
    lang,
    natalAstro,
    liveAstro,
    janmaNakshatra,
    janmaRashi.name,
    naamAkshar,
    lagnaRashi.name,
    lagnaNakshatra.name,
    sunRashi.name,
    liveNakshatra,
    istInfo.dateOnlyIst,
    todayTara,
  ]);

  const dailyHoroscope = useMemo(
    () =>
      computeDailyMoonSignHoroscope(
        liveMoonDate,
        natalAstro.moonRashiNum,
        janmaNakshatra,
        todayTara,
        liveAstro,
        liveAstro.sunriseLocal,
        lang
      ),
    [
      liveMoonDate,
      natalAstro.moonRashiNum,
      janmaNakshatra,
      todayTara,
      liveAstro,
      liveAstro.sunriseLocal,
      lang,
    ]
  );

  // Partner calculations for Decode -> Compatibility sub-view
  const partnerBirthDate = useMemo(() => buildBirthDateUtc(partner), [partner]);
  const partnerAstro = useMemo(
    () =>
      getAstroLongitudes(
        partnerBirthDate,
        partner.city?.lat ?? 28.61,
        partner.city?.lon ?? 77.2,
        partner.city?.tzOffsetHours ?? 5.5
      ),
    [partnerBirthDate, partner.city]
  );

  const partnerJanmaNak = NAKSHATRAS[partnerAstro.moonNakshatraNum - 1];
  const partnerJanmaRashi = RASHIS[partnerAstro.moonRashiNum - 1];
  const partnerNaamAkshar = partnerJanmaNak.akshar[partnerAstro.moonPada - 1];
  const partnerLagnaNak = NAKSHATRAS[partnerAstro.lagnaNakshatraNum - 1];
  const partnerSunNak = NAKSHATRAS[partnerAstro.sunNakshatraNum - 1];
  const partnerTodayTaraNum = calculateTaraBala(liveNakshatra.id, partnerJanmaNak.id);
  const partnerTodayTara = TARA_TABLE[partnerTodayTaraNum];

  const compatibility = useMemo(
    () =>
      computeNakshatraCompatibility(
        janmaNakshatra,
        natalAstro.moonPada,
        natalAstro.moonRashiNum,
        lagnaNakshatra,
        sunNakshatra,
        partnerJanmaNak,
        partnerAstro.moonPada,
        partnerAstro.moonRashiNum,
        partnerLagnaNak,
        partnerSunNak,
        matchContext,
        lang
      ),
    [
      janmaNakshatra,
      natalAstro.moonPada,
      natalAstro.moonRashiNum,
      lagnaNakshatra,
      sunNakshatra,
      partnerJanmaNak,
      partnerAstro.moonPada,
      partnerAstro.moonRashiNum,
      partnerLagnaNak,
      partnerSunNak,
      matchContext,
      lang,
    ]
  );

  // Formula 6: Today's Bead & Door (IST) + Localized 108 Beads Catalog
  const dayOfYear = istInfo.istDayOfYear;
  const todayBeadNumber = (dayOfYear % 108) + 1;
  const todayDoor = getDoorForBead(todayBeadNumber);
  const localizedBeads = useMemo(
    () => build108BeadsCatalog(lang, profile.goal),
    [lang, profile.goal]
  );
  const todayBeadItem = localizedBeads[todayBeadNumber - 1];
  const todayIso = istInfo.istIsoDate;
  const isTodayBeadCompleted = journey.completedDates.includes(todayIso);
  const realStreak = useMemo(
    () => computeRealStreak(journey.completedDates, todayIso),
    [journey.completedDates, todayIso]
  );
  const journeyProgressPct = (journey.completedBeads.length / 108) * 100;

  useEffect(() => {
    setSelectedSectorId(liveNakshatra.id);
  }, [liveNakshatra.id]);

  const inspectedNakshatra = NAKSHATRAS[selectedSectorId - 1] || liveNakshatra;

  // ==========================================================================
  // DAILY REMINDER SCHEDULER (BROWSER NOTIFICATION API)
  // ==========================================================================

  const getReminderNotificationBody = (tara: TaraInfo, l: LanguageMode): string => {
    if (l === 'Hindi') {
      return `आज की Tara ${tara.name} है — अपना डिकोड देखें`;
    }
    if (l === 'English') {
      return `Today's Tara is ${tara.name} — view your daily decode`;
    }
    return `Aaj ki Tara ${tara.name} hai — Apna Decode Dekho`;
  };

  useEffect(() => {
    if (!userReady || !profile.reminderEnabled || typeof window === 'undefined' || !('Notification' in window)) {
      return;
    }
    const checkReminder = () => {
      const currentHHMM = `${now.getHours().toString().padStart(2, '0')}:${now
        .getMinutes()
        .toString()
        .padStart(2, '0')}`;
      const firedKey = `nakshatralive_notified_${todayIso}`;
      if (
        currentHHMM === profile.reminderTime &&
        Notification.permission === 'granted' &&
        localStorage.getItem(firedKey) !== '1'
      ) {
        new Notification('NakshatraLive', {
          body: getReminderNotificationBody(todayTara, lang),
        });
        localStorage.setItem(firedKey, '1');
      }
    };
    checkReminder();
  }, [now, userReady, profile.reminderEnabled, profile.reminderTime, todayIso, todayTara, lang]);

  // Monday 7:00 AM IST Auto Weekly Ideology Push Notification
  const currentIdeologyWeek = useMemo(() => getIdeologyWeekInfo(now), [now]);
  const currentIdeologyArticle = useMemo(
    () => buildIdeologyArticle(currentIdeologyWeek.weekNumber, lang, now),
    [currentIdeologyWeek.weekNumber, lang, now]
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    if (currentIdeologyWeek.istWeekday === 'Mon' && currentIdeologyWeek.istHHMM >= '07:00') {
      const monKey = `nl_ideology_mon_notif_w${currentIdeologyWeek.weekNumber}_${currentIdeologyWeek.activeMondayIso}`;
      try {
        if (localStorage.getItem(monKey) !== '1' && currentIdeologyArticle) {
          new Notification('NakshatraLive', {
            body: `New Ideology Article: ${currentIdeologyArticle.title} - Padhna mat bhoolna`,
          });
          localStorage.setItem(monKey, '1');
        }
      } catch {
        // ignore storage errors
      }
    }
  }, [currentIdeologyWeek, currentIdeologyArticle]);

  const handleToggleDailyReminder = async (enabled: boolean, time?: ReminderTime) => {
    const nextTime = time ?? profile.reminderTime;
    let finalEnabled = enabled;

    if (enabled && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          finalEnabled = false;
          setReminderStatusMsg(t.profile.reminderNotifPrompt);
        } else {
          new Notification('NakshatraLive', {
            body: `${getReminderNotificationBody(todayTara, lang)} (${nextTime})`,
          });
          setReminderStatusMsg(`${t.profile.reminderSetPrefix} ${nextTime}`);
        }
      } else if (Notification.permission === 'granted') {
        new Notification('NakshatraLive', {
          body: `${getReminderNotificationBody(todayTara, lang)} (${nextTime})`,
        });
        setReminderStatusMsg(`${t.profile.reminderSetPrefix} ${nextTime}`);
      } else {
        setReminderStatusMsg(t.profile.reminderBlocked);
      }
    } else if (!enabled) {
      setReminderStatusMsg(t.profile.reminderPaused);
    }

    const updated = { ...profile, reminderEnabled: finalEnabled, reminderTime: nextTime };
    setProfile(updated);

    if (firebaseUser) {
      try {
        await saveUserPreferencesToFirestore(firebaseUser.uid, {
          reminderEnabled: finalEnabled,
          reminderTime: nextTime,
        });
      } catch {
        // local state preserved
      }
    }
  };

  // ==========================================================================
  // SHARING LINKS (WHATSAPP, EMAIL, CLIPBOARD, INVITE FRIEND) - LOCALIZED
  // ==========================================================================

  const shareText = useMemo(() => {
    if (!userReady) {
      if (lang === 'Hindi') {
        return 'NakshatraLive पर अपना वास्तविक 27-नक्षत्र जन्म विवरण और आज की Tara देखें: https://nakshatralive.com';
      }
      if (lang === 'English') {
        return 'Discover your real 27-Nakshatra blueprint and daily Tara on NakshatraLive: https://nakshatralive.com';
      }
      return 'NakshatraLive par apna real 27-Nakshatra blueprint aur aaj ki Tara decode karo: https://nakshatralive.com';
    }
    const userName = profile.name.trim() || 'Seeker';
    const nakName = janmaNakshatra.name;
    const pada = natalAstro.moonPada || 1;
    const rashiName = janmaRashi.name;
    const taraName = todayTara.name;
    const taraMeaning = todayTara.coreMeaningByLang[lang] || todayTara.coreMeaningByLang.Hinglish;

    if (lang === 'Hindi') {
      return `नमस्ते, मेरा आज का NakshatraLive डिकोड:\nनाम: ${userName}\nजन्म नक्षत्र: ${nakName} (पद ${pada})\nचंद्र राशि: ${rashiName}\nआज की तारा: ${taraName} — ${taraMeaning}\nस्वर्ण ऊर्जा: ${goldEnergyPct}%\n\nअपना डिकोड देखें: https://nakshatralive.com`;
    }
    if (lang === 'English') {
      return `Namaste, My NakshatraLive Daily Decode:\nName: ${userName}\nBirth Nakshatra: ${nakName} (Pada ${pada})\nMoon Sign: ${rashiName}\nToday's Tara: ${taraName} — ${taraMeaning}\nGold Energy: ${goldEnergyPct}%\n\nExplore yours at: https://nakshatralive.com`;
    }
    return `Namaste, Mera Aaj Ka Decode - NakshatraLive:\nNaam: ${userName}\nJanma Nakshatra: ${nakName} (Pada ${pada})\nMoon Rashi: ${rashiName}\nAaj ki Tara: ${taraName} — ${taraMeaning}\nSwarn Urja: ${goldEnergyPct}%\n\nApna Decode dekho: https://nakshatralive.com`;
  }, [lang, todayTara, userReady, profile.name, janmaNakshatra.name, janmaRashi.name, natalAstro.moonPada, goldEnergyPct]);

  const inviteText = useMemo(() => {
    if (lang === 'Hindi') {
      return 'मैं दैनिक स्पष्टता के लिए NakshatraLive (27 नक्षत्र प्रणाली) का उपयोग कर रहा हूँ। अपना वास्तविक जन्म नक्षत्र और आज की Tara मुफ्त में देखें: https://nakshatralive.com';
    }
    if (lang === 'English') {
      return 'I use NakshatraLive (27-Nakshatra Life Firmware) for daily clarity. Decode your real Birth Nakshatra and today’s Tara free: https://nakshatralive.com';
    }
    return 'Main apni daily clarity ke liye NakshatraLive (27 Nakshatra Life Firmware) use kar raha hoon. Apna Janma Nakshatra aur aaj ki Tara free mein decode karo: https://nakshatralive.com';
  }, [lang]);

  const emailSubject = 'NakshatraLive - Mera Kundli Decode';

  const emailBody = useMemo(() => {
    const userName = profile.name.trim() || 'Seeker';
    const nakName = janmaNakshatra.name;
    const pada = natalAstro.moonPada || 1;
    const rashiName = janmaRashi.name;
    const taraName = todayTara.name;
    const taraMeaning = todayTara.coreMeaningByLang[lang] || todayTara.coreMeaningByLang.Hinglish;

    if (!userReady) {
      return (
        `Namaste,\n\n` +
        `Mera Aaj Ka Decode - NakshatraLive:\n` +
        `Apna sampoorna 27-Nakshatra janm vivaran aur daily Tara yahan decode karein:\n` +
        `https://nakshatralive.com`
      );
    }

    return (
      `Namaste,\n\n` +
      `Mera Aaj Ka Decode - NakshatraLive:\n` +
      `• Naam: ${userName}\n` +
      `• Janma Nakshatra: ${nakName} (Pada ${pada})\n` +
      `• Moon Rashi: ${rashiName}\n` +
      `• Aaj Ki Tara: ${taraName} — ${taraMeaning}\n` +
      `• Swarn Urja: ${goldEnergyPct}%\n\n` +
      `Apna sampoorna 27-Nakshatra decode yahan dekhein:\n` +
      `https://nakshatralive.com`
    );
  }, [lang, profile.name, janmaNakshatra.name, natalAstro.moonPada, janmaRashi.name, todayTara, goldEnergyPct, userReady]);

  const savedUserEmail = (profile.email || firebaseUser?.email || '').trim();

  const triggerMailto = (toAddress: string) => {
    const cleanTo = toAddress.trim();
    const mailtoUrl = `mailto:${encodeURIComponent(cleanTo)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;

    try {
      const a = document.createElement('a');
      a.href = mailtoUrl;
      a.target = '_top';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      window.location.href = mailtoUrl;
    }

    setEmailSuccessToast(true);
    window.setTimeout(() => setEmailSuccessToast(false), 4500);
  };

  const handleEmailShare = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const currentEmail = (profile.email || firebaseUser?.email || '').trim();
    if (!currentEmail) {
      setEmailInputDraft('');
      setEmailInputError(null);
      setEmailModalOpen(true);
      return;
    }
    triggerMailto(currentEmail);
  };

  const handleSubmitEmailModal = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = emailInputDraft.trim();
    if (!clean || !clean.includes('@') || !clean.includes('.')) {
      setEmailInputError(
        lang === 'Hindi'
          ? 'कृपया सही ईमेल पता दर्ज करें'
          : lang === 'English'
          ? 'Please enter a valid email address'
          : 'Kripya sahi email address likhein'
      );
      return;
    }
    setEmailInputError(null);
    setEmailModalOpen(false);

    const updatedProfile: UserProfile = { ...profile, email: clean };
    setProfile(updatedProfile);
    if (firebaseUser) {
      saveUserBirthEntryForUid(firebaseUser.uid, updatedProfile);
      void syncProfileToCloud(updatedProfile);
    }

    triggerMailto(clean);
  };

  const inviteSubject =
    lang === 'Hindi'
      ? 'NakshatraLive आज़माएं'
      : lang === 'English'
      ? 'Try NakshatraLive - Your Life Firmware'
      : 'Try NakshatraLive - Your Life Firmware';

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  const emailShareUrl = savedUserEmail
    ? `mailto:${encodeURIComponent(savedUserEmail)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`
    : `mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;
  const whatsappInviteUrl = `https://wa.me/?text=${encodeURIComponent(inviteText)}`;
  const emailInviteUrl = `mailto:?subject=${encodeURIComponent(inviteSubject)}&body=${encodeURIComponent(inviteText)}`;

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText('https://nakshatralive.com');
      setCopiedToast(true);
      window.setTimeout(() => setCopiedToast(false), 2000);
    } catch {
      setCopiedToast(true);
      window.setTimeout(() => setCopiedToast(false), 2000);
    }
  };

  const SHARE_URL = 'https://nakshatralive.com';
  const SHARE_TEXT_MSG = 'Mera aaj ka decode dekho - NakshatraLive par apni Rashi ka sahi decode pao.';

  const handleShareNow = async () => {
    const shareTitle = 'NakshatraLive - Mera Aaj Ka Decode';
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: shareTitle, text: SHARE_TEXT_MSG, url: SHARE_URL });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setShareErrorMsg('Share nahi ho paya, dobara try karo');
        window.setTimeout(() => setShareErrorMsg(null), 3500);
        return;
      }
    }
    setShareModalOpen(true);
  };

  const handleShareCopyClick = async () => {
    try {
      await navigator.clipboard.writeText(SHARE_URL);
      setShareCopiedFlash(true);
      window.setTimeout(() => setShareCopiedFlash(false), 2200);
    } catch {
      setShareCopiedFlash(true);
      window.setTimeout(() => setShareCopiedFlash(false), 2200);
    }
  };

  const handleShareWhatsappClick = () => {
    const waText = `${SHARE_TEXT_MSG} ${SHARE_URL}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(waText)}`, '_blank', 'noopener,noreferrer');
    setShareModalOpen(false);
  };

  // ==========================================================================
  // REAL HUMAN-LIKE AUDIO ENGINE (GEMINI WAV + CACHING + SILENT FALLBACK)
  // ==========================================================================


  // ==========================================================================
  // PERSISTENCE HANDLERS
  // ==========================================================================

  const syncProfileToCloud = async (targetProfile: UserProfile) => {
    if (!firebaseUser || !targetProfile.city) return;
    saveUserBirthEntryForUid(firebaseUser.uid, targetProfile);
    const birthDt = buildBirthDateUtc(targetProfile);
    const astro = getAstroLongitudes(
      birthDt,
      targetProfile.city.lat,
      targetProfile.city.lon,
      targetProfile.city.tzOffsetHours
    );
    const nak = NAKSHATRAS[astro.moonNakshatraNum - 1];
    const rashi = RASHIS[astro.moonRashiNum - 1];
    const akshar = nak.akshar[astro.moonPada - 1];

    const dobFormatted = `${targetProfile.dobDay.padStart(2, '0')}/${targetProfile.dobMonth.padStart(
      2,
      '0'
    )}/${targetProfile.dobYear.padStart(4, '0')}`;
    const timeFormatted = `${targetProfile.birthHour.padStart(2, '0')}:${targetProfile.birthMinute.padStart(
      2,
      '0'
    )} ${targetProfile.birthAmPm}`;

    try {
      await saveUserProfileToFirestore(firebaseUser.uid, {
        name: targetProfile.name.trim(),
        email: targetProfile.email || firebaseUser.email || undefined,
        photoUrl: targetProfile.photoUrl || firebaseUser.photoURL || undefined,
        dob: dobFormatted,
        birthTime: timeFormatted,
        birthPlace: formatCityFullLabel(targetProfile.city),
        birthCityLat: targetProfile.city.lat,
        birthCityLon: targetProfile.city.lon,
        birthTzOffset: targetProfile.city.tzOffsetHours,
        language: targetProfile.language,
        goal: targetProfile.goal,
        janmaNakshatra: nak.name,
        pada: astro.moonPada,
        rashi: rashi.name,
        naamAkshar: akshar,
        reminderEnabled: targetProfile.reminderEnabled,
        reminderTime: targetProfile.reminderTime,
      });
    } catch {
      setCloudNotice('Saved locally.');
    }
  };

  const handleSelectInitialLanguage = async (chosenLang: LanguageMode) => {
    const updated: UserProfile = {
      ...profile,
      language: chosenLang,
      languageSelected: true,
    };
    setProfile(updated);
    setDraftProfile(updated);
    try {
      localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }

    if (firebaseUser) {
      try {
        await saveUserPreferencesToFirestore(firebaseUser.uid, { language: chosenLang });
      } catch {
        // ignore if doc does not exist yet
      }
    }

    if (!hasUserBirthData(updated)) {
      setWizardStep(1);
      setWizardError(null);
      setWizardResultReady(false);
      setCalculatingWizard(false);
      setShowOnboarding(true);
    }
  };

  const handleLanguageChangeInApp = async (newLang: LanguageMode) => {
    const updated = { ...profile, language: newLang, languageSelected: true };
    setProfile(updated);
    if (welcomeBanner && updated.name) {
      setWelcomeBanner(`${TRANSLATIONS[newLang].home.welcomeBack}, ${updated.name}`);
    }
    if (firebaseUser) {
      try {
        await saveUserPreferencesToFirestore(firebaseUser.uid, { language: newLang });
      } catch {
        // ignore
      }
    }
  };

  const openOnboarding = () => {
    setDraftProfile({ ...profile, languageSelected: true });
    setWizardStep(1);
    setWizardError(null);
    setWizardResultReady(false);
    setCalculatingWizard(false);
    setShowOnboarding(true);
  };

  const isStepValid = (step: 1 | 2 | 3 | 4): boolean => {
    if (step === 1) return draftProfile.name.trim().length > 0;
    if (step === 2) {
      const d = parseInt(draftProfile.dobDay, 10);
      const m = parseInt(draftProfile.dobMonth, 10);
      const y = parseInt(draftProfile.dobYear, 10);
      return (
        draftProfile.dobDay.length >= 1 &&
        draftProfile.dobMonth.length >= 1 &&
        draftProfile.dobYear.length === 4 &&
        d >= 1 &&
        d <= 31 &&
        m >= 1 &&
        m <= 12 &&
        y >= 1920 &&
        y <= new Date().getFullYear()
      );
    }
    if (step === 3) {
      const h = parseInt(draftProfile.birthHour, 10);
      const min = parseInt(draftProfile.birthMinute, 10);
      return (
        draftProfile.birthHour.length >= 1 &&
        draftProfile.birthMinute.length >= 1 &&
        h >= 1 &&
        h <= 12 &&
        min >= 0 &&
        min <= 59
      );
    }
    return draftProfile.city !== null;
  };

  const submitOnboarding = () => {
    if (!isStepValid(1) || !isStepValid(2) || !isStepValid(3) || !isStepValid(4)) {
      setWizardError(t.wizard.enterRequiredWarning);
      return;
    }
    setWizardError(null);
    setCalculatingWizard(true);
    setWizardResultReady(false);
    window.setTimeout(async () => {
      const finalized: UserProfile = {
        ...draftProfile,
        languageSelected: true,
        onboarded: true,
      };
      setProfile(finalized);
      await syncProfileToCloud(finalized);
      setCalculatingWizard(false);
      setWizardResultReady(true);
    }, 900);
  };

  const fireGoldConfetti = () => {
    try {
      confetti({
        particleCount: 95,
        spread: 76,
        origin: { y: 0.65 },
        colors: ['#FFD700', '#D4AF37', '#00E5FF', '#FFF3B0'],
      });
    } catch {
      // ignore confetti failures
    }
  };

  const handleCompleteTodayBead = async () => {
    if (isTodayBeadCompleted) return;
    const nextBeads = journey.completedBeads.includes(todayBeadNumber)
      ? journey.completedBeads
      : [...journey.completedBeads, todayBeadNumber];
    const nextDates = journey.completedDates.includes(todayIso)
      ? journey.completedDates
      : [...journey.completedDates, todayIso];
    const nextStreak = computeRealStreak(nextDates, todayIso);

    const updatedJourney: JourneyState = {
      completedBeads: nextBeads,
      streak: nextStreak,
      lastCompletedDate: todayIso,
      completedDates: nextDates,
    };

    setJourney(updatedJourney);
    setBeadCompleteFlash(true);
    setBeadToastMsg(t.journey.completedToast);
    fireGoldConfetti();
    window.setTimeout(() => setBeadCompleteFlash(false), 2200);
    window.setTimeout(() => setBeadToastMsg(null), 3600);

    if (firebaseUser) {
      try {
        await saveProgressToFirestore(firebaseUser.uid, {
          date: todayIso,
          beadNumber: todayBeadNumber,
          beadCompleted: true,
          completedBeads: nextBeads,
          streak: nextStreak,
          tara: todayTara.name,
        });
        await saveUserBeadStatsToFirestore(firebaseUser.uid, nextBeads.length, nextStreak);
      } catch {
        // local state preserved
      }
    }
  };

  const toggleSpecificBead = async (beadNum: number) => {
    const exists = journey.completedBeads.includes(beadNum);
    const nextBeads = exists
      ? journey.completedBeads.filter((b) => b !== beadNum)
      : [...journey.completedBeads, beadNum];
    const updatedJourney = { ...journey, completedBeads: nextBeads };
    setJourney(updatedJourney);
    if (!exists) fireGoldConfetti();

    if (firebaseUser) {
      try {
        await saveProgressToFirestore(firebaseUser.uid, {
          date: todayIso,
          beadNumber: todayBeadNumber,
          beadCompleted: updatedJourney.completedDates.includes(todayIso),
          completedBeads: nextBeads,
          streak: realStreak,
          tara: todayTara.name,
        });
        await saveUserBeadStatsToFirestore(firebaseUser.uid, nextBeads.length, realStreak);
      } catch {
        // ignore
      }
    }
  };

  const isValidPdfUserName = (rawName: string | undefined | null): boolean => {
    const clean = (rawName || '').trim();
    return Boolean(clean) && clean.toLowerCase() !== 'seeker';
  };

const hasValidFirestoreEntitlement =
  Boolean(firebaseUser) &&
  entitlement !== null &&
  entitlement.kundliPDF === true &&
  entitlement.paymentStatus === 'SUCCESS' &&
  entitlement.payuSaltVerified === true;
const canDownloadReportViaEntitlement = (reportType: PdfReportType): boolean => {
  if (!hasValidFirestoreEntitlement || !entitlement) return false;
    return canPlanDownloadReport(
      entitlement.planId,
      'active',
      reportType,
      entitlement.expiresAt
    ).allowed;
  };

  const triggerServerPdfDownload = async (reportType: PdfReportType, overrideProfile?: UserProfile) => {
    const activeProfile = overrideProfile || profile;

    if (!firebaseUser) {
      setBillingErrorMsg(t.billing.paymentRequiredMsg);
      setPaywallReportType(reportType);
      return;
    }

    if (!isValidPdfUserName(activeProfile.name)) {
      setPendingPdfAfterName(reportType);
      setNameDraft('');
      setNameModalError(null);
      setNameModalOpen(true);
      return;
    }
    const activeCity = activeProfile.city;
    if (!activeCity) {
      setBillingErrorMsg(t.billing.paymentFailedMsg);
      return;
    }

    setDownloadingPdfReport(reportType);
    setBillingErrorMsg(null);

    try {
      if (!entitlement || entitlement.paymentStatus !== 'SUCCESS' || !entitlement.saltProof) {
        setEntitlement(null);
        setSubscription(DEFAULT_SUBSCRIPTION);
        setPaywallReportType(reportType);
        setBillingErrorMsg(t.billing.paymentRequiredMsg);
        setDownloadingPdfReport(null);
        return;
      }
      const signed = getSignedWorkerEntitlement(entitlement);
      const verified = signed
        ? await verifyWorkerEntitlement(firebaseUser, signed, entitlement.saltProof)
        : null;
      if (
        !verified ||
        !canPlanDownloadReport(verified.planId, 'active', reportType, verified.expiresAt).allowed
      ) {
        setEntitlement(null);
        setSubscription(DEFAULT_SUBSCRIPTION);
        setPaywallReportType(reportType);
        setBillingErrorMsg(t.billing.paymentRequiredMsg);
        setDownloadingPdfReport(null);
        return;
      }

      const idToken = await firebaseUser.getIdToken();
      const resp = await fetch('/api/pdf/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          reportType,
          language: activeProfile.language,
          entitlement: verified,
          signature: entitlement.saltProof,
          name: activeProfile.name,
          dob: `${activeProfile.dobDay}/${activeProfile.dobMonth}/${activeProfile.dobYear}`,
          birthTime: `${activeProfile.birthHour}:${activeProfile.birthMinute} ${activeProfile.birthAmPm}`,
          birthPlace: formatCityFullLabel(activeCity),
        }),
      });

      if (!resp.ok) {
        const errData = (await resp.json().catch(() => null)) as {
          errorCode?: string;
          message?: string;
        } | null;
        const code = errData?.errorCode;

        if (code === 'NAME_REQUIRED') {
          setPendingPdfAfterName(reportType);
          setNameDraft('');
          setNameModalError(null);
          setNameModalOpen(true);
          setDownloadingPdfReport(null);
          return;
        }

        if (
          code === 'PAYMENT_REQUIRED' ||
          code === 'UPGRADE_REQUIRED' ||
          code === 'PLAN_EXPIRED' ||
          resp.status === 401 ||
          resp.status === 402 ||
          resp.status === 403
        ) {
          setBillingErrorMsg(errData?.message || t.billing.paymentRequiredMsg);
          setPaywallReportType(reportType);
        } else {
          setBillingErrorMsg(errData?.message || t.billing.paymentFailedMsg);
        }
        setDownloadingPdfReport(null);
        return;
      }

      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const slug = activeProfile.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      a.download = `NakshatraLive-${slug || 'kundli'}-${reportType}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setDownloadingPdfReport(null);
    } catch (error) {
      console.error('Signed entitlement PDF download failed', error);
      setBillingErrorMsg(t.billing.paymentFailedMsg);
      setDownloadingPdfReport(null);
    }
  };

  const handleRequestPdfDownload = (reportType: PdfReportType) => {
    setBillingErrorMsg(null);

    // 1. ALWAYS enforce payment/entitlement lock FIRST (even if logged out or missing profile)
    if (!firebaseUser || !canDownloadReportViaEntitlement(reportType)) {
      setBillingErrorMsg(t.billing.paymentRequiredMsg);
      setPaywallReportType(reportType);
      return;
    }

    // 2. Ensure birth data is present
    if (!userReady) {
      openOnboarding();
      return;
    }

    // 3. Require valid full name before generating PDF ("Apna Poora Naam likho" popup)
    if (!isValidPdfUserName(profile.name)) {
      setPendingPdfAfterName(reportType);
      setNameDraft('');
      setNameModalError(null);
      setNameModalOpen(true);
      return;
    }

    void triggerServerPdfDownload(reportType);
  };

  const handleSaveNameAndDownloadPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = nameDraft.trim().slice(0, 80);
    if (!isValidPdfUserName(cleanedName)) {
      setNameModalError(t.billing.nameValidationErr);
      return;
    }

    setSavingNameForPdf(true);
    setNameModalError(null);
    const updatedProfile: UserProfile = {
      ...profile,
      name: cleanedName,
    };
    setProfile(updatedProfile);
    setDraftProfile((prev) => ({ ...prev, name: cleanedName }));

    try {
      localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(updatedProfile));
    } catch {
      // ignore
    }

    if (firebaseUser) {
      await syncProfileToCloud(updatedProfile);
    }

    setSavingNameForPdf(false);
    setNameModalOpen(false);
    await triggerServerPdfDownload(pendingPdfAfterName, updatedProfile);
  };

  const startWorkerPayuCheckout = async (planId: Exclude<PlanId, 'free'>) => {
    if (!firebaseUser) {
      setBillingErrorMsg(t.billing.signInRequiredForBilling);
      return;
    }

    setBillingErrorMsg(null);
    try {
      const idToken = await firebaseUser.getIdToken();
      const response = await fetch('/api/entitlements/start-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ planId }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        planId?: PlanId;
        uid?: string;
        txnid?: string;
        orderToken?: string;
        amountInr?: number;
        errorCode?: string;
      } | null;
      if (
        !response.ok ||
        !data?.ok ||
        data.uid !== firebaseUser.uid ||
        data.planId !== planId ||
        data.amountInr !== PLAN_CATALOG[planId].priceInr ||
        !data.txnid ||
        !data.orderToken
      ) {
        setBillingErrorMsg(data?.errorCode || t.billing.paymentFailedMsg);
        return;
      }

      const checkoutUrl = new URL('/pay', window.location.origin);
      checkoutUrl.search = new URLSearchParams({
        plan: planId,
        uid: firebaseUser.uid,
        txnid: data.txnid,
        orderToken: data.orderToken,
      }).toString();
      window.location.assign(checkoutUrl.toString());
    } catch {
      setBillingErrorMsg(t.billing.paymentFailedMsg);
    }
  };

  useEffect(() => {
    if (!pendingLegacyPayuReturn || !authReady) return;
    if (!firebaseUser) {
      setBillingErrorMsg(t.billing.signInRequiredForBilling);
      setActiveTab('profile');
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    if (pendingLegacyPayuReturn.entitlement.uid !== firebaseUser.uid) {
      setBillingErrorMsg(t.billing.paymentFailedMsg);
      setActiveTab('profile');
      setPendingLegacyPayuReturn(null);
      window.history.replaceState({}, '', window.location.pathname);
      return;
    }

    const callback = pendingLegacyPayuReturn;
    setPendingLegacyPayuReturn(null);
    void (async () => {
      try {
        const verified = await verifyWorkerEntitlement(
          firebaseUser,
          callback.entitlement,
          callback.signature
        );
        if (!verified) {
          setBillingErrorMsg(t.billing.paymentFailedMsg);
          setActiveTab('profile');
          return;
        }

        const savedEntitlement = toFirestoreEntitlement(verified, callback.signature);
        await saveSignedEntitlementToFirestore(firebaseUser.uid, savedEntitlement);
        setSubscription(subscriptionFromEntitlement(savedEntitlement));
        setEntitlement(savedEntitlement);
        setBillingErrorMsg(null);
        setActiveTab('profile');
        setCloudNotice(t.billing.paymentSuccessTitle);
        fireGoldConfetti();
      } catch {
        setBillingErrorMsg(t.billing.paymentFailedMsg);
        setActiveTab('profile');
      } finally {
        window.history.replaceState({}, '', window.location.pathname);
      }
    })();
  }, [
    pendingLegacyPayuReturn,
    authReady,
    firebaseUser,
    t.billing.paymentFailedMsg,
    t.billing.signInRequiredForBilling,
    t.billing.paymentSuccessTitle,
  ]);

  const handleLogout = async () => {
    clearAllLocalUserData();
    setWelcomeBanner(null);
    setCloudNotice(null);
    setShowOnboarding(false);
    setShowAstroDebug(false);
    setProfile(DEFAULT_PROFILE);
    setDraftProfile(DEFAULT_PROFILE);
    setPartner(DEFAULT_PARTNER);
    setSavedMatches([]);
    setJourney(buildInitialJourney());
    setSubscription(DEFAULT_SUBSCRIPTION);
    setEntitlement(null);
    setPaywallReportType(null);
    setNameModalOpen(false);
    setBillingErrorMsg(null);
    setActiveTab('home');
    if (auth && firebaseUser) {
      await signOut(auth);
    }
  };

  const handleDeleteMyData = async () => {
    setDeletingData(true);
    const deletedUid = firebaseUser?.uid;
    try {
      if (firebaseUser) {
        await deleteAllUserDataFromFirestore(firebaseUser.uid);
        if (auth) await signOut(auth);
      }
    } catch {
      // proceed to clear local state regardless
    } finally {
      clearAllLocalUserData();
      if (deletedUid) {
        try {
          localStorage.removeItem(`${STORAGE_SAVED_PROFILES_PREFIX}${deletedUid}`);
        } catch {
          // ignore
        }
      }
      setProfile(DEFAULT_PROFILE);
      setDraftProfile(DEFAULT_PROFILE);
      setPartner(DEFAULT_PARTNER);
      setSavedMatches([]);
      setJourney(buildInitialJourney());
      setSubscription(DEFAULT_SUBSCRIPTION);
      setEntitlement(null);
      setPaywallReportType(null);
      setNameModalOpen(false);
      setBillingErrorMsg(null);
      setWelcomeBanner(null);
      setShowDeleteConfirm(false);
      setDeletingData(false);
      setActiveTab('home');
    }
  };

  const persistSavedMatches = (next: SavedMatchProfile[]) => {
    setSavedMatches(next);
    try {
      localStorage.setItem(STORAGE_SAVED_MATCHES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSaveCurrentMatch = () => {
    if (!partnerReady) return;
    const keyName = `${partner.name.trim().toLowerCase()}|${partner.dobDay}|${partner.dobMonth}|${partner.dobYear}`;
    const filtered = savedMatches.filter((m) => {
      const mKey = `${m.partner.name.trim().toLowerCase()}|${m.partner.dobDay}|${m.partner.dobMonth}|${m.partner.dobYear}`;
      return mKey !== keyName;
    });
    const uidSuffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : String(savedMatches.length + 1);
    const nextItem: SavedMatchProfile = {
      id: `${Date.now()}_${uidSuffix}`,
      partner: { ...partner },
      context: matchContext,
      savedAt: Date.now(),
    };
    persistSavedMatches([nextItem, ...filtered].slice(0, 6));
  };

  const handleLoadSavedMatch = (item: SavedMatchProfile) => {
    setPartner({ ...item.partner });
    setMatchContext(item.context);
  };

  const handleDeleteSavedMatch = (id: string) => {
    persistSavedMatches(savedMatches.filter((m) => m.id !== id));
  };

  const filteredBeads = useMemo(() => {
    return localizedBeads.filter((b) => {
      const isDone = journey.completedBeads.includes(b.beadNumber);
      if (beadFilter === 'DONE') return isDone;
      if (beadFilter === 'PENDING') return !isDone;
      if (
        beadFilter === 'Dharma Door' ||
        beadFilter === 'Artha Door' ||
        beadFilter === 'Kama Door' ||
        beadFilter === 'Moksha Door'
      ) {
        return b.door === beadFilter;
      }
      return true;
    });
  }, [beadFilter, journey.completedBeads, localizedBeads]);

  const doorProgressStats = useMemo(() => {
    const doors: Array<{
      key: 'Dharma Door' | 'Artha Door' | 'Kama Door' | 'Moksha Door';
      range: string;
      start: number;
      end: number;
    }> = [
      { key: 'Dharma Door', range: '1–27', start: 1, end: 27 },
      { key: 'Artha Door', range: '28–54', start: 28, end: 54 },
      { key: 'Kama Door', range: '55–81', start: 55, end: 81 },
      { key: 'Moksha Door', range: '82–108', start: 82, end: 108 },
    ];
    return doors.map((d) => {
      const doneCount = journey.completedBeads.filter((n) => n >= d.start && n <= d.end).length;
      return { ...d, doneCount, pct: Math.round((doneCount / 27) * 100) };
    });
  }, [journey.completedBeads]);

  const calendarDays = useMemo(() => {
    const arr: { iso: string; dayNum: number; done: boolean; isToday: boolean }[] = [];
    for (let i = 27; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const istDay = getIstNowDetails(d);
      const iso = istDay.istIsoDate;
      const dayNum = parseInt(iso.slice(8, 10), 10);
      arr.push({
        iso,
        dayNum,
        done: journey.completedDates.includes(iso),
        isToday: iso === todayIso,
      });
    }
    return arr;
  }, [now, journey.completedDates, todayIso]);

  const selectedCalendarBead = useMemo(
    () => getBeadForIsoDate(selectedCalendarDate || todayIso, lang, profile.goal),
    [selectedCalendarDate, todayIso, lang, profile.goal]
  );

  const selectedCalendarStatus = useMemo(() => {
    const iso = selectedCalendarDate || todayIso;
    if (journey.completedDates.includes(iso)) return 'completed' as const;
    if (iso === todayIso) return 'pending' as const;
    return 'missed' as const;
  }, [selectedCalendarDate, todayIso, journey.completedDates]);

  const wizardPreviewAstro = useMemo(() => {
    const dt = buildBirthDateUtc(draftProfile);
    return getAstroLongitudes(
      dt,
      draftProfile.city?.lat ?? 28.61,
      draftProfile.city?.lon ?? 77.2,
      draftProfile.city?.tzOffsetHours ?? 5.5
    );
  }, [draftProfile]);

  const wizardPreviewNak = NAKSHATRAS[wizardPreviewAstro.moonNakshatraNum - 1];
  const wizardPreviewRashi = RASHIS[wizardPreviewAstro.moonRashiNum - 1];
  const wizardPreviewLagnaRashi = RASHIS[wizardPreviewAstro.lagnaRashiNum - 1];
  const wizardPreviewSunRashi = RASHIS[wizardPreviewAstro.sunRashiNum - 1];
  const wizardPreviewAkshar = wizardPreviewNak.akshar[wizardPreviewAstro.moonPada - 1];

  const toneTextColor = (tone: TaraInfo['tone']) => {
    if (tone === 'gold') return 'text-[#FFD700]';
    if (tone === 'cyan') return 'text-[#00E5FF]';
    if (tone === 'amber') return 'text-amber-400';
    return 'text-rose-400';
  };

  // ==========================================================================
  // EMPTY STATE CARD HELPER (NO DEMO DATA)
  // ==========================================================================

  const renderEmptyStateCard = () => (
    <div className="rounded-[20px] border border-[#D4AF37]/35 bg-[#0B1226]/85 backdrop-blur-xl p-7 sm:p-10 text-center space-y-5 shadow-[0_0_50px_rgba(212,175,55,0.12)] max-w-2xl mx-auto">
      <div className="inline-flex items-center gap-2 rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 px-3.5 py-1 text-xs font-mono-tech text-[#00E5FF]">
        <Sparkles className="w-3.5 h-3.5" />
        <span>{t.emptyState.badge}</span>
      </div>
      <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#FFD700]">
        {t.emptyState.title}
      </h2>
      <p className="text-sm sm:text-base text-[#F5F2EB]/75 leading-relaxed max-w-lg mx-auto">
        {t.emptyState.subtitle}
      </p>
      <div className="pt-2">
        <button
          onClick={openOnboarding}
          className="min-h-[52px] px-8 py-3.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-base font-bold inline-flex items-center gap-2.5 hover:brightness-110 transition-all cursor-pointer shadow-[0_0_32px_rgba(255,215,0,0.38)]"
        >
          <span>{t.emptyState.ctaButton}</span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );

  // ==========================================================================
  // SINGLE GLOBAL CONSTELLATION CANVAS LAYER (SHARED ACROSS ALL SCREENS)
  // ==========================================================================

  const isAstroReady =
    accuracyReport.allPassed &&
    Number.isFinite(liveAstro.siderealMoon) &&
    Number.isFinite(natalAstro.siderealMoon);

  const currentScreenKey = !authReady
    ? 'boot'
    : !firebaseUser
    ? 'auth'
    : !profile.languageSelected
    ? 'lang'
    : !isAstroReady
    ? 'calc'
    : activeTab;

  const isHomeWithProfile =
    currentScreenKey === 'home' && userReady;
  const featuredNakId = isHomeWithProfile ? janmaNakshatra.id : liveNakshatra.id;
  const featuredColorMode: 'gold' | 'live' = isHomeWithProfile ? 'gold' : 'live';

  const userInitial = (profile.name || 'N').trim().charAt(0).toUpperCase();
  const avatarUrl = profile.photoUrl || firebaseUser?.photoURL || null;

  return (
    <div className="min-h-screen text-[#F5F2EB] relative">
      <StarfieldBackdrop
        featuredNakId={featuredNakId}
        featuredColorMode={featuredColorMode}
        starAnimation={starAnimation}
        lowPowerMode={lowPowerMode}
        screenKey={currentScreenKey}
      />

      {!authReady ? (
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 relative z-10">
          <div className="w-12 h-12 rounded-full border-2 border-[#D4AF37]/30 border-t-[#FFD700] animate-spin" />
          <p className="font-display text-2xl text-[#FFD700]">{t.misc.initializing}</p>
        </div>
      ) : !firebaseUser ? (
        <AuthGate language={lang} />
      ) : !profile.languageSelected ? (
        <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 relative z-10">
          <div className="w-full max-w-xl rounded-[20px] border border-[#D4AF37]/40 bg-[#0B1226]/85 backdrop-blur-xl p-6 sm:p-9 space-y-6 shadow-[0_0_70px_rgba(212,175,55,0.18)]">
            <div className="text-center space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-mono-tech text-[#00E5FF]">
                <Globe className="w-4 h-4" />
                <span>{t.langScreen.badge}</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#FFD700]">
                {t.langScreen.title}
              </h1>
              <p className="text-sm text-[#F5F2EB]/75 leading-relaxed">{t.langScreen.subtitle}</p>
            </div>

            <div className="space-y-3">
              {(
                [
                  ['English', 'English', TRANSLATIONS.English.langScreen.englishDesc],
                  ['Hindi', 'हिन्दी (Hindi)', TRANSLATIONS.Hindi.langScreen.hindiDesc],
                  ['Hinglish', 'Hinglish', TRANSLATIONS.Hinglish.langScreen.hinglishDesc],
                ] as [LanguageMode, string, string][]
              ).map(([code, title, desc]) => (
                <button
                  key={code}
                  onClick={() => handleSelectInitialLanguage(code)}
                  className="w-full min-h-[68px] px-5 py-4 rounded-2xl border border-[#D4AF37]/40 bg-[#080E21]/90 hover:border-[#FFD700] hover:bg-[#D4AF37]/12 transition-all flex items-center justify-between gap-4 text-left cursor-pointer group"
                >
                  <div>
                    <div className="text-lg font-bold text-[#FFD700] group-hover:text-[#FFF2B2]">
                      {title}
                    </div>
                    <div className="text-xs text-[#F5F2EB]/65 mt-0.5">{desc}</div>
                  </div>
                  <ArrowRight className="w-5 h-5 text-[#FFD700] shrink-0" />
                </button>
              ))}
            </div>

            <p className="text-xs text-center text-[#F5F2EB]/55">{t.langScreen.continueNote}</p>
          </div>
        </div>
      ) : !isAstroReady ? (
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 relative z-10">
          <div className="w-12 h-12 rounded-full border-2 border-[#D4AF37]/30 border-t-[#FFD700] animate-spin" />
          <p className="font-display text-2xl text-[#FFD700]">{t.misc.calculating}</p>
        </div>
      ) : (
        <div className="min-h-screen flex flex-col pb-24 relative z-10">
          {/* ====================================================================
              TOP BAR: LOGO + MOON ICON + DESKTOP LINKS + NOTIFICATION BELL + PROFILE CIRCLE
          ==================================================================== */}
          <header className="sticky top-0 z-40 h-14 border-b border-[#D4AF37]/20 bg-[#050A1F]/88 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            onClick={() => setActiveTab('home')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-md"
          >
            <span className="w-8 h-8 rounded-full bg-[radial-gradient(circle_at_35%_35%,#FFD700,#D4AF37_65%,#7A5C12)] shadow-[0_0_18px_rgba(255,215,0,0.55)] flex items-center justify-center">
              <Moon className="w-4 h-4 text-[#050505] fill-[#050505]" />
            </span>
            <span className="font-display text-xl sm:text-2xl font-bold tracking-wide text-[#FFD700]">
              NakshatraLive
            </span>
          </button>

          {/* Desktop 5-Tab Navigation */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#F5F2EB]/70">
            {(
              [
                ['home', t.nav.home],
                ['decode', t.nav.decode],
                ['journey', t.nav.journey],
                ['ideology', t.nav.ideology],
                ['profile', t.nav.profile],
              ] as [TabId, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer border-b-2 ${
                  activeTab === id
                    ? 'text-[#FFD700] border-[#D4AF37]'
                    : 'border-transparent hover:text-[#F5F2EB]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Right Controls: Notification Bell + Profile Circle */}
          <div className="flex items-center gap-3 shrink-0 relative">
            <button
              onClick={() => {
                setShowNotifications((prev) => !prev);
                setUnreadNotifications(false);
              }}
              aria-label={t.misc.alertsTitle}
              className="relative w-10 h-10 rounded-full border border-[#D4AF37]/30 bg-[#0B1226]/90 flex items-center justify-center text-[#FFD700] hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
              )}
            </button>

            <button
              onClick={() => setActiveTab('profile')}
              aria-label={t.nav.profile}
              className="w-10 h-10 rounded-full border-2 border-[#FFD700]/70 overflow-hidden bg-gradient-to-br from-[#D4AF37] to-[#8C6D1F] text-[#050505] font-bold text-sm flex items-center justify-center cursor-pointer shadow-[0_0_16px_rgba(212,175,55,0.3)]"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile.name || t.nav.profile}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{userInitial}</span>
              )}
            </button>

            {/* In-App Notification Popover */}
            {showNotifications && (
              <div className="absolute right-0 top-13 w-80 sm:w-96 rounded-[20px] border border-[#D4AF37]/40 bg-[#0B1226]/95 backdrop-blur-xl p-4 space-y-3 shadow-[0_12px_48px_rgba(0,0,0,0.85)] z-50">
                <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                  <span className="text-sm font-bold text-[#FFD700]">{t.misc.alertsTitle}</span>
                  <button
                    onClick={() => setShowNotifications(false)}
                    className="text-[#F5F2EB]/60 hover:text-[#F5F2EB] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="space-y-2.5 text-xs">
                  {userReady ? (
                    <>
                      <div className="rounded-xl border border-[#00E5FF]/25 bg-[#00E5FF]/[0.05] p-3">
                        <div className="font-semibold text-[#00E5FF]">{todayTara.name}</div>
                        <p className="text-[#F5F2EB]/75 mt-1">{todayTara.coreMeaningByLang[lang]}</p>
                      </div>
                      <div className="rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.05] p-3">
                        <div className="font-semibold text-[#FFD700]">
                          {t.home.beadPrefix} #{todayBeadNumber} · {t.doors[todayDoor]}
                        </div>
                        <p className="text-[#F5F2EB]/75 mt-1">
                          {isTodayBeadCompleted ? t.misc.beadCompletedAlert : t.misc.beadPendingAlert}
                        </p>
                      </div>
                    </>
                  ) : (
                    <div className="rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.05] p-3">
                      <p className="text-[#F5F2EB]/80">{t.emptyState.subtitle}</p>
                    </div>
                  )}
                  {currentIdeologyArticle && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowNotifications(false);
                        setActiveTab('ideology');
                      }}
                      className="w-full text-left rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.08] hover:bg-[#D4AF37]/15 p-3 transition-colors cursor-pointer"
                    >
                      <div className="font-semibold text-[#FFD700] flex items-center justify-between gap-2">
                        <span>{t.ideology.newThisWeekBadge}</span>
                        <span className="font-mono-tech text-[10px] text-[#00E5FF]">
                          {t.ideology.weekLabelPrefix} {currentIdeologyWeek.weekNumber}
                        </span>
                      </div>
                      <p className="text-[#F5F2EB]/85 mt-1 font-medium leading-snug">
                        {currentIdeologyArticle.title}
                      </p>
                    </button>
                  )}
                  <div className="flex items-center justify-between pt-1 text-[#F5F2EB]/60">
                    <span>
                      {t.misc.dailyReminderLabel}:{' '}
                      {profile.reminderEnabled ? `${t.profile.on} (${profile.reminderTime})` : t.profile.off}
                    </span>
                    <button
                      onClick={() => {
                        setShowNotifications(false);
                        setActiveTab('profile');
                      }}
                      className="text-[#FFD700] font-semibold hover:underline cursor-pointer"
                    >
                      {t.misc.settingsLink}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ====================================================================
          MAIN VIEWPORT CONTENT
      ==================================================================== */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-8 space-y-10 relative z-10">
        {cloudNotice && (
          <div className="rounded-xl border border-[#00E5FF]/30 bg-[#00E5FF]/[0.06] px-4 py-2.5 text-xs text-[#00E5FF] flex items-center justify-between">
            <span>{cloudNotice}</span>
            <button onClick={() => setCloudNotice(null)} className="cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {billingErrorMsg && (
          <div className="rounded-xl border border-rose-500/55 bg-rose-500/14 px-4 py-3 text-xs sm:text-sm text-rose-100 flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <span className="font-bold text-rose-200 block">{t.billing.verifyFailedPrefix}</span>
              <span>{billingErrorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setBillingErrorMsg(null)}
              aria-label={t.billing.closeBtn}
              className="cursor-pointer text-rose-200 hover:text-white shrink-0 mt-0.5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ================================================================
            TAB 1: HOME
        ================================================================ */}
        {activeTab === 'home' && !userReady && (
          <div className="space-y-8">
            {/* Live Astronomical Moon Banner + Empty State CTA */}
            <div className="rounded-[20px] border border-[#00E5FF]/25 bg-[#0B1226]/85 backdrop-blur-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#00E5FF] animate-pulse" />
                <div>
                  <span className="text-xs font-mono-tech text-[#00E5FF] block">
                    {t.emptyState.liveMoonLabel} · {istInfo.timeOnlyIst}
                  </span>
                  <span className="text-base font-bold text-[#F5F2EB]">
                    {liveNakshatra.name} · {t.home.padaLabel} {liveAstro.moonPada} ({liveAstro.siderealMoon.toFixed(2)}°)
                  </span>
                </div>
              </div>
              <span className="text-xs font-mono-tech text-[#F5F2EB]/65">
                {t.home.tithiLabel}: {liveAstro.tithi} · {liveAstro.phaseName}
              </span>
            </div>

            {renderEmptyStateCard()}
          </div>
        )}

        {activeTab === 'home' && userReady && (
          <>
            {/* SECTION 1 - TOP (Full Width): Mera Aaj Ka Decode + 27 Nakshatra Wheel */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              {/* Left: Instant 3-Second Hook with 6 Life Signals & Gold Energy Meter */}
              <HeroLeftLifeSignals
                lang={lang}
                welcomeBanner={welcomeBanner}
                liveTelemetryLabel={t.home.liveTelemetry}
                istDate={istInfo.dateOnlyIst}
                istTime={istInfo.timeOnlyIst}
                heroTitlePrefix={t.home.heroTitlePrefix}
                heroTitleAccent={t.home.heroTitleAccent}
                heroLeadStart={t.home.heroLeadStart}
                heroLeadMiddle={t.home.heroLeadMiddle}
                heroLeadEnd={t.home.heroLeadEnd}
                liveNakshatraName={liveNakshatra.name}
                todayTara={todayTara}
                liveAstro={liveAstro}
                toneTextColor={toneTextColor}
                goldEnergyLabel={t.home.goldEnergyLabel}
                viewDecodeLabel={t.home.viewDecodeBtn}
                askSaathiLabel={t.home.askSaathiBtn}
                onViewDecode={() => { setActiveTab('ideology'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                onAskSaathi={() => { setActiveTab('saathi'); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                janmaSectorLabel={t.home.janmaSectorLabel}
                janmaNakshatraName={janmaNakshatra.name}
                padaLabel={t.home.padaLabel}
                moonPada={natalAstro.moonPada}
                aksharLabel={t.home.aksharLabel}
                naamAkshar={naamAkshar}
                editBirthDetailsLabel={t.home.editBirthDetails}
                onEditBirthDetails={openOnboarding}
              />

              {/* Right: Big Glowing Golden Moon + Rotating 27-Sector Wheel */}
              <div className="lg:col-span-7 flex flex-col items-center">
                <NakshatraWheel
                  liveNakId={liveNakshatra.id}
                  janmaNakId={janmaNakshatra.id}
                  selectedSectorId={selectedSectorId}
                  onSelectSector={(id) => setSelectedSectorId(id)}
                  siderealMoonDeg={liveAstro.siderealMoon}
                />
                <div className="mt-3 flex flex-wrap items-center justify-center gap-5 text-xs text-[#F5F2EB]/75">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#00E5FF]" />
                    {t.home.liveMoonTag}: <strong className="text-[#00E5FF]">{liveNakshatra.name}</strong>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[#FFD700]" />
                    {t.home.myJanmaTag}: <strong className="text-[#FFD700]">{janmaNakshatra.name}</strong>
                  </span>
                  <span className="font-mono-tech text-[#F5F2EB]/60">
                    {liveAstro.siderealMoon.toFixed(2)}° {t.home.siderealUnit}
                  </span>
                </div>
              </div>
            </section>

            {/* 3 Expandable Glassmorphism Telemetry Cards Below Map (20px Rounded Corners) */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start">
              {/* Card 1: Live Moon */}
              <article
                className={`rounded-[20px] border-[1.5px] backdrop-blur-xl p-5 flex flex-col justify-between transition-all duration-300 ${
                  expandedHomeCard === 'moon'
                    ? 'border-yellow-500 shadow-[0_0_40px_rgba(212,175,55,0.45)]'
                    : 'border-yellow-500 shadow-[0_0_35px_rgba(212,175,55,0.35)]'
                }`}
                style={{ background: 'radial-gradient(circle at 85% 20%, #4A1020 0%, #1A0510 55%, #050505 100%)' }}
              >
                <button
                  type="button"
                  aria-expanded={expandedHomeCard === 'moon'}
                  onClick={() => setExpandedHomeCard((prev) => (prev === 'moon' ? null : 'moon'))}
                  className="w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] rounded-lg"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#F5F2EB]/60">{t.home.liveMoonCardTitle}</span>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] tracking-wider uppercase text-[#00E5FF] border border-[#00E5FF]/35 px-2 py-0.5 rounded-sm">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#00E5FF]" />
                        {t.home.liveBadge}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#00E5FF]/80 transition-transform duration-300 ${
                          expandedHomeCard === 'moon' ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{liveNakshatra.name}</h2>
                    <span className="font-mono-tech text-xs text-[#00E5FF]">
                      {t.home.padaLabel} {liveAstro.moonPada}
                    </span>
                  </div>
                  <p className="text-xs text-[#F5F2EB]/65 mt-1">
                    {liveRashi.name} · {t.home.lordLabel}: {liveNakshatra.planet} · {liveAstro.siderealMoon.toFixed(2)}°
                  </p>
                  <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-[#F5F2EB]/50 block">{t.home.moonPhaseLabel}</span>
                      <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{liveAstro.phaseName}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[#F5F2EB]/50 block">{t.home.illuminationLabel}</span>
                      <span className="font-mono-tech text-sm font-semibold text-[#00E5FF] mt-0.5 block">
                        {liveAstro.illumination.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-[#00E5FF]/80">
                    <span>{expandedHomeCard === 'moon' ? t.home.tapToCollapse : t.home.tapToExpand}</span>
                  </div>
                </button>

                {expandedHomeCard === 'moon' && (
                  <div className="mt-4 pt-4 border-t border-[#00E5FF]/20 space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2.5 font-mono-tech text-[11px]">
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.home.tropicalMoonLabel}</span>
                        <span className="text-[#F5F2EB] font-semibold mt-0.5 block">
                          {liveAstro.tropicalMoon.toFixed(3)}°
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.home.ayanamsaValueLabel}</span>
                        <span className="text-[#FFD700] font-semibold mt-0.5 block">
                          {liveAstro.ayanamsa.toFixed(4)}°
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.home.sunriseLabel}</span>
                        <span className="text-[#00E5FF] font-semibold mt-0.5 block">{liveAstro.sunriseLocal}</span>
                      </div>
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.home.sunsetLabel}</span>
                        <span className="text-[#FFD700] font-semibold mt-0.5 block">{liveAstro.sunsetLocal}</span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-3 space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono-tech">
                        <span className="text-[#00E5FF]">{t.home.transitNoteLabel}</span>
                        <span className="text-[#F5F2EB]/55">JD {liveAstro.jd.toFixed(2)}</span>
                      </div>
                      <p className="text-[#F5F2EB]/80 leading-relaxed">
                        {t.home.tithiLabel}: {liveAstro.tithi} · {t.home.yogaLabel}: {liveAstro.yoga} ·{' '}
                        {t.home.karanaLabel}: {liveAstro.karana}. {liveNakshatra.archetype}.
                      </p>
                      <p className="text-[10px] font-mono-tech text-[#00E5FF]/85 pt-1">
                        {t.home.calculatedByLahiri}
                      </p>
                    </div>
                  </div>
                )}
              </article>

              {/* Card 2: My Sector */}
              <article
                className={`rounded-[20px] border-[1.5px] backdrop-blur-xl p-5 flex flex-col justify-between transition-all duration-300 ${
                  expandedHomeCard === 'sector'
                    ? 'border-yellow-500 shadow-[0_0_40px_rgba(212,175,55,0.45)]'
                    : 'border-yellow-500 shadow-[0_0_35px_rgba(212,175,55,0.35)]'
                }`}
                style={{ background: 'radial-gradient(circle at 85% 20%, #4A1020 0%, #1A0510 55%, #050505 100%)' }}
              >
                <button
                  type="button"
                  aria-expanded={expandedHomeCard === 'sector'}
                  onClick={() => setExpandedHomeCard((prev) => (prev === 'sector' ? null : 'sector'))}
                  className="w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] rounded-lg"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#F5F2EB]/60 truncate">
                      {t.home.mySectorCardTitle} · {profile.name}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-tech text-[11px] text-[#FFD700]">#{janmaNakshatra.id} / 27</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#FFD700]/80 transition-transform duration-300 ${
                          expandedHomeCard === 'sector' ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between gap-2">
                    <h2 className="font-display text-2xl font-bold text-[#FFD700]">{janmaNakshatra.name}</h2>
                    <span className="font-mono-tech text-xs text-[#F5F2EB]/80">
                      {t.home.padaLabel} {natalAstro.moonPada}
                    </span>
                  </div>
                  <p className="text-xs text-[#F5F2EB]/75 mt-1 leading-relaxed">
                    {t.decode.moonRashiLabel}: <strong className="text-[#FFD700]">{janmaRashi.name}</strong> |{' '}
                    {t.decode.lagnaRashiLabel}: <strong className="text-[#00E5FF]">{lagnaRashi.name}</strong> |{' '}
                    {t.decode.suryaRashiLabel}: <strong className="text-amber-300">{sunRashi.name}</strong>
                  </p>
                  <p className="text-xs text-[#F5F2EB]/60 mt-1">
                    {t.home.aksharLabel}: <strong className="text-[#FFD700]">{naamAkshar}</strong>
                  </p>
                  <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-[#F5F2EB]/50 block">{t.home.planetLabel}</span>
                      <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{janmaNakshatra.planet}</span>
                    </div>
                    <div>
                      <span className="text-[#F5F2EB]/50 block">{t.home.elementLabel}</span>
                      <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{janmaNakshatra.element}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-[#F5F2EB]/50 block">{t.home.ganaLabel}</span>
                      <span className="font-semibold text-[#FFD700] mt-0.5 block truncate">
                        {janmaNakshatra.gana}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-[#FFD700]/80">
                    <span>{expandedHomeCard === 'sector' ? t.home.tapToCollapse : t.home.tapToExpand}</span>
                  </div>
                </button>

                {expandedHomeCard === 'sector' && (
                  <div className="mt-4 pt-4 border-t border-[#D4AF37]/25 space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2.5 font-mono-tech text-[11px]">
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.decode.lagnaRashiLabel}</span>
                        <span className="text-[#FFD700] font-semibold mt-0.5 block">
                          {lagnaRashi.name} ({lagnaNakshatra.name} P{natalAstro.lagnaPada})
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.decode.suryaRashiLabel}</span>
                        <span className="text-[#F5F2EB] font-semibold mt-0.5 block">
                          {sunRashi.name} ({sunNakshatra.name} P{natalAstro.sunPada})
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.decode.deity}</span>
                        <span className="text-[#F5F2EB] font-semibold mt-0.5 block truncate">
                          {janmaNakshatra.deity}
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.decode.colDeg}</span>
                        <span className="text-[#00E5FF] font-semibold mt-0.5 block">
                          {natalAstro.siderealMoon.toFixed(3)}°
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#FFD700]">
                          {t.decode.birthDetailsUsedTitle}
                        </span>
                        <button
                          type="button"
                          onClick={openOnboarding}
                          className="text-[11px] font-semibold text-[#00E5FF] hover:underline cursor-pointer"
                        >
                          {t.decode.editBirthBtn}
                        </button>
                      </div>
                      <p className="font-mono-tech text-[11px] text-[#F5F2EB]/80">
                        {profile.dobDay.padStart(2, '0')}/{profile.dobMonth.padStart(2, '0')}/{profile.dobYear} ·{' '}
                        {profile.birthHour.padStart(2, '0')}:{profile.birthMinute.padStart(2, '0')} {profile.birthAmPm} ·{' '}
                        {profile.city ? formatCityFullLabel(profile.city) : '—'}
                      </p>
                      <p className="text-[10px] font-mono-tech text-[#00E5FF]/85">
                        {t.home.calculatedByLahiri} ({natalAstro.ayanamsa.toFixed(4)}°)
                      </p>
                    </div>
                  </div>
                )}
              </article>

              {/* Card 3: Today's Decode + 108 Progress Ring */}
              <article
                className={`rounded-[20px] border-[1.5px] backdrop-blur-xl p-5 flex flex-col justify-between transition-all duration-300 ${
                  expandedHomeCard === 'decode'
                    ? 'border-yellow-500 shadow-[0_0_40px_rgba(212,175,55,0.45)]'
                    : 'border-yellow-500 shadow-[0_0_35px_rgba(212,175,55,0.35)]'
                }`}
                style={{ background: 'radial-gradient(circle at 85% 20%, #4A1020 0%, #1A0510 55%, #050505 100%)' }}
              >
                <div className="flex items-start justify-between gap-4">
                  <button
                    type="button"
                    aria-expanded={expandedHomeCard === 'decode'}
                    onClick={() => setExpandedHomeCard((prev) => (prev === 'decode' ? null : 'decode'))}
                    className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD700] rounded-lg"
                  >
                    <div className="flex items-center gap-2 text-xs flex-wrap">
                      <span className="text-[#F5F2EB]/60">{t.home.todaysDecodeCardTitle}</span>
                      <span className="text-[#F5F2EB]/30">·</span>
                      <span className={`font-semibold ${toneTextColor(todayTara.tone)}`}>{todayTara.name}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#FFD700]/80 transition-transform duration-300 ${
                          expandedHomeCard === 'decode' ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                    <h2 className="font-display text-xl font-bold text-[#F5F2EB] mt-2 leading-snug">
                      {todayTara.coreMeaningByLang[lang]}
                    </h2>
                    <p className="text-xs text-[#F5F2EB]/68 mt-1.5 line-clamp-2 leading-relaxed">
                      {todayTara.matlab[lang]}
                    </p>
                    <span className="mt-2 inline-block text-[11px] text-[#FFD700]/80">
                      {expandedHomeCard === 'decode' ? t.home.tapToCollapse : t.home.tapToExpand}
                    </span>
                  </button>
                  <ProgressRing108 completed={journey.completedBeads.length} />
                </div>

                {expandedHomeCard === 'decode' && (
                  <div className="mt-4 pt-4 border-t border-[#D4AF37]/25 space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2.5 font-mono-tech text-[11px]">
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.home.taraFormulaLabel}</span>
                        <span className="text-[#00E5FF] font-semibold mt-0.5 block">
                          {calculateTaraDistanceSteps(liveNakshatra.id, janmaNakshatra.id)} / 27 → Tara #{taraNumber}
                        </span>
                      </div>
                      <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-2.5">
                        <span className="text-[#F5F2EB]/50 block">{t.home.goldEnergyScoreLabel}</span>
                        <span className="text-[#FFD700] font-semibold mt-0.5 block">
                          {goldEnergyPct}%
                        </span>
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#080E21]/80 border border-white/10 p-3 space-y-1">
                      <span className="text-[11px] font-mono-tech text-[#FFD700] block">
                        {t.home.todaysActionHeader}
                      </span>
                      <p className="text-[#F5F2EB]/85 leading-relaxed">{todayTara.action[lang]}</p>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setActiveTab('journey')}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#FFD700] hover:underline cursor-pointer self-start"
                >
                  <span>
                    {t.home.beadPrefix} #{todayBeadNumber} · {t.doors[todayDoor]}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </article>
            </section>

            <section>
                             {/* Kundli Report + Actions (Premium) */}
<div className="pt-5 border-t border-yellow-700/40 space-y-3">
  <div className="relative overflow-hidden rounded-3xl border-2 border-yellow-500 p-5" style={{ background: 'radial-gradient(circle at 85% 20%, #4A1020 0%, #1A0510 55%, #050505 100%)', boxShadow: '0 0 35px rgba(212,175,55,0.35), inset 0 0 0 4px #12060B, inset 0 0 0 5px rgba(255,215,0,0.5)' }}>
    <span className="absolute top-1 left-2 text-yellow-500 text-xl">✿</span>
    <span className="absolute top-1 right-2 text-yellow-500 text-xl">✿</span>
    <span className="absolute bottom-1 left-2 text-yellow-500 text-xl">✿</span>
    <span className="absolute bottom-1 right-2 text-yellow-500 text-xl">✿</span>
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 100 100" className="w-28 h-28 sm:w-32 sm:h-32 shrink-0 rounded-lg">
        <rect x="2" y="2" width="96" height="96" fill="#F3E2B3" stroke="#B8860B" strokeWidth="2" />
        <path d="M2 2 L98 98 M98 2 L2 98 M50 2 L98 50 L50 98 L2 50 Z" fill="none" stroke="#8A5A12" strokeWidth="1.2" />
        <text x="50" y="14" textAnchor="middle" fontSize="8" fill="#5A2D0C">कुंडली</text>
        {[
          [50, 29], [26, 10], [10, 25], [25, 50],
          [10, 75], [26, 89], [50, 75], [74, 89],
          [90, 75], [75, 50], [90, 25], [74, 10],
        ].map(([x, y], index) => (
          <text key={index} x={x} y={y} textAnchor="middle" fontSize="4.5" fill="#5A2D0C">
            <tspan x={x}>{natalChartHouses[index].rashiNumber}</tspan>
            <tspan x={x} dy="5" textLength={natalChartHouses[index].planets.length > 2 ? 18 : undefined} lengthAdjust="spacingAndGlyphs">
              {natalChartHouses[index].planets.join(' ')}
            </tspan>
          </text>
        ))}
      </svg>
      <div className="min-w-0">
        <h3 className="font-display text-2xl sm:text-3xl font-bold text-yellow-400 leading-snug">आपकी<br />संपूर्ण कुंडली रिपोर्ट</h3>
        <div className="my-2 h-px bg-yellow-600/60" />
        <div className="space-y-1 text-sm sm:text-base text-amber-50">
          <div>📅 नाम : <b>{(profile as any)?.name || (profile as any)?.fullName || 'आपका नाम'}</b></div>
          <div>☀️ जन्म तिथि : {profile.dobDay.padStart(2, '0')} {new Intl.DateTimeFormat('en', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, Number(profile.dobMonth) - 1, 1)))} {profile.dobYear}</div>
          <div>📍 जन्म स्थान : {(profile as any)?.birthPlace || (profile as any)?.place || profile?.city?.name || (profile as any)?.birthCity || '—'}</div>
        </div>
      </div>
      <div className="ml-auto self-end text-4xl">🪔</div>
    </div>
  </div>

  <div className="text-center pt-1">
    <div className="font-display text-2xl font-bold text-yellow-400">आपकी रिपोर्ट तैयार है</div>
    <div className="text-xs tracking-widest text-amber-100/70 mt-1">YOUR DETAILED KUNDLI REPORT IS READY</div>
  </div>

  <button type="button" disabled={downloadingPdfReport === 'kundli'} onClick={() => handleRequestPdfDownload('kundli')} className="w-full rounded-full border-2 border-yellow-300 py-3 px-4 flex items-center gap-4 cursor-pointer hover:brightness-110 transition-all disabled:opacity-60" style={{ background: 'linear-gradient(180deg,#FFE98A 0%,#F5C542 45%,#B8860B 100%)', boxShadow: '0 0 30px rgba(255,215,0,0.45)' }}>
    <span className="w-14 h-14 shrink-0 rounded-full bg-amber-50 border-2 border-yellow-700 flex items-center justify-center text-yellow-900">
      {downloadingPdfReport === 'kundli' ? <span className="w-6 h-6 border-2 border-yellow-900 border-t-transparent rounded-full animate-spin" /> : canDownloadReportViaEntitlement('kundli') ? <FileDown className="w-7 h-7" /> : <Lock className="w-7 h-7" />}
    </span>
    <span className="text-left">
      <span className="block text-xl sm:text-2xl font-extrabold text-red-950">{downloadingPdfReport === 'kundli' ? t.billing.downloadingPdfBtn : 'संपूर्ण PDF डाउनलोड करें'}</span>
      <span className="block text-xs tracking-widest text-red-950/80">DOWNLOAD FULL PDF REPORT</span>
    </span>
  </button>

  <a href={whatsappShareUrl} target="_blank" rel="noopener noreferrer" className="w-full rounded-full border-2 border-green-300 py-3 px-4 flex items-center gap-4 hover:brightness-110 transition-all" style={{ background: 'linear-gradient(180deg,#2EE06F 0%,#12A150 55%,#0B7A3B 100%)', boxShadow: '0 0 30px rgba(37,211,102,0.40)' }}>
    <span className="w-14 h-14 shrink-0 rounded-full bg-white flex items-center justify-center text-green-600"><MessageCircle className="w-8 h-8" /></span>
    <span className="text-left">
      <span className="block text-xl sm:text-2xl font-extrabold text-white">व्हाट्सएप पर भेजें</span>
      <span className="block text-xs tracking-widest text-white/85">SEND ON WHATSAPP</span>
    </span>
  </a>

  <div className="grid grid-cols-4 gap-2">
    <button onClick={() => void handleShareNow()} className="rounded-2xl border-2 border-yellow-600 py-3 flex flex-col items-center gap-1 cursor-pointer hover:brightness-125" style={{ background: 'linear-gradient(180deg,#3A0A14,#16040A)' }}>
      <span className="w-11 h-11 rounded-full border border-yellow-500 flex items-center justify-center text-yellow-400"><Share2 className="w-5 h-5" /></span>
      <span className="text-sm font-bold text-amber-50">Share</span>
    </button>
    <button onClick={() => { setDecodeSubView('match'); setActiveTab('decode'); }} className="rounded-2xl border-2 border-yellow-600 py-3 flex flex-col items-center gap-1 cursor-pointer hover:brightness-125" style={{ background: 'linear-gradient(180deg,#3A0A14,#16040A)' }}>
      <span className="w-11 h-11 rounded-full border border-yellow-500 flex items-center justify-center text-yellow-400"><Users className="w-5 h-5" /></span>
      <span className="text-sm font-bold text-amber-50">मिलान जांच</span>
      <span className="text-xs tracking-wider text-amber-100/60">KUNDLI MILAN</span>
    </button>
    <a href={emailShareUrl} onClick={handleEmailShare} className="rounded-2xl border-2 border-yellow-600 py-3 flex flex-col items-center gap-1 cursor-pointer hover:brightness-125" style={{ background: 'linear-gradient(180deg,#3A0A14,#16040A)' }}>
      <span className="w-11 h-11 rounded-full border border-yellow-500 flex items-center justify-center text-yellow-400"><Mail className="w-5 h-5" /></span>
      <span className="text-sm font-bold text-amber-50">ईमेल</span>
      <span className="text-xs tracking-wider text-amber-100/60">EMAIL</span>
    </a>
    <button onClick={handleCopyShareLink} className="rounded-2xl border-2 border-yellow-600 py-3 flex flex-col items-center gap-1 cursor-pointer hover:brightness-125" style={{ background: 'linear-gradient(180deg,#3A0A14,#16040A)' }}>
      <span className="w-11 h-11 rounded-full border border-yellow-500 flex items-center justify-center text-yellow-400">{copiedToast ? <Check className="w-5 h-5" /> : <Copy className="w-5 h-5" />}</span>
      <span className="text-sm font-bold text-amber-50">{copiedToast ? 'कॉपी हो गया' : 'लिंक कॉपी'}</span>
      <span className="text-xs tracking-wider text-amber-100/60">COPY LINK</span>
    </button>
  </div>

  <button onClick={() => { setDecodeSubView('personal'); setActiveTab('decode'); }} className="w-full rounded-full border-2 border-yellow-500 py-3 px-4 flex items-center gap-4 cursor-pointer hover:brightness-125 transition-all" style={{ background: 'linear-gradient(180deg,#6B1220 0%,#3A0A14 60%,#1A040A 100%)', boxShadow: '0 0 30px rgba(212,175,55,0.35)' }}>
    <span className="w-14 h-14 shrink-0 rounded-full border-2 border-yellow-500 flex items-center justify-center text-2xl">🛕</span>
    <span className="text-left flex-1">
      <span className="block text-lg sm:text-2xl font-extrabold text-yellow-300">पूरा 3-स्तरीय डिकोड और कुंडली</span>
      <span className="block text-xs tracking-widest text-amber-100/70">FULL 3-LEVEL DECODE &amp; KUNDLI</span>
    </span>
    <span className="w-12 h-12 shrink-0 rounded-full border-2 border-yellow-500 flex items-center justify-center text-yellow-300"><ChevronRight className="w-7 h-7" /></span>
  </button>
</div>
            </section>

            {/* TODAY'S DECODE CARD + WHATSAPP SHARE */}
            <section
              ref={decodeSectionRef}
              className="rounded-[20px] border border-[#D4AF37]/30 bg-[#0B1226]/85 backdrop-blur-xl overflow-hidden shadow-[0_0_50px_rgba(212,175,55,0.08)]"
            >
              {/* Daily Tara Bala Decode & Sharing */}
              <div className="p-5 sm:p-7 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#F5F2EB]/60">
                      <span>{istInfo.dateOnlyIst}</span>
                      <span>·</span>
                      <span className="text-[#00E5FF]">
                        {t.home.liveMoonTag}: {liveNakshatra.name} ({t.home.padaLabel} {liveAstro.moonPada})
                      </span>
                      <span>·</span>
                      <span>
                        {liveAstro.phaseName} ({liveAstro.illumination.toFixed(1)}%)
                      </span>
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#F5F2EB] mt-1.5">
                      {t.home.dailyTaraPrefix}{' '}
                      <span className={toneTextColor(todayTara.tone)}>{todayTara.name}</span>
                    </h3>
                  </div>

                  <div className="grid grid-cols-3 gap-4 sm:gap-6 text-xs">
                    <div>
                      <span className="text-[#F5F2EB]/50 block">{t.home.tithiLabel}</span>
                      <span className="font-medium text-[#F5F2EB] mt-0.5 block">{liveAstro.tithi}</span>
                    </div>
                    <div>
                      <span className="text-[#F5F2EB]/50 block">{t.home.yogaLabel}</span>
                      <span className="font-medium text-[#F5F2EB] mt-0.5 block">{liveAstro.yoga}</span>
                    </div>
                    <div>
                      <span className="text-[#F5F2EB]/50 block">{t.home.karanaLabel}</span>
                      <span className="font-medium text-[#F5F2EB] mt-0.5 block">{liveAstro.karana}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 space-y-4">
                    <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#F5F2EB]/55">
                        <span>
                          {t.home.todaysTaraHeader} (#{taraNumber} / 9)
                        </span>
                        <span className="font-mono-tech text-[#00E5FF]">
                          (({liveNakshatra.id} - {janmaNakshatra.id} + 27) % 27) % 9 + 1 = {taraNumber}
                        </span>
                      </div>
                      <div className={`text-lg font-bold ${toneTextColor(todayTara.tone)}`}>
                        {todayTara.name} — {todayTara.coreMeaningByLang[lang]}
                      </div>
                      <p className="text-sm text-[#F5F2EB]/82 leading-relaxed pt-1">{todayTara.matlab[lang]}</p>
                    </div>

                    <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/[0.06] p-4">
                      <span className="text-xs font-semibold text-[#FFD700] block">
                        {t.home.todaysActionHeader} ({t.goals[profile.goal]} {t.home.focusSuffix})
                      </span>
                      <p className="text-sm text-[#F5F2EB] mt-1.5 leading-relaxed">{todayTara.action[lang]}</p>
                    </div>
                  </div>

                  <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-[#00E5FF]/25 bg-[#00E5FF]/[0.03] p-4 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-[#00E5FF]">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t.home.doThisTitle}</span>
                      </div>
                      <ul className="space-y-2.5 text-sm text-[#F5F2EB]/85">
                        {todayTara.karoByLang[lang].map((pt, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span className="font-mono-tech text-xs text-[#00E5FF] mt-0.5">0{i + 1}</span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-2xl border border-rose-500/25 bg-rose-500/[0.03] p-4 space-y-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-rose-400">
                        <X className="w-4 h-4" />
                        <span>{t.home.avoidThisTitle}</span>
                      </div>
                      <ul className="space-y-2.5 text-sm text-[#F5F2EB]/85">
                        {todayTara.matKaroByLang[lang].map((pt, i) => (
                          <li key={i} className="flex items-start gap-2.5">
                            <span className="font-mono-tech text-xs text-rose-400 mt-0.5">0{i + 1}</span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

              </div>
            </section>
            {/* DEDICATED DAILY MOON-SIGN & PLANETARY TRANSITS HOROSCOPE */}
            <DailyHoroscopeSection
              lang={lang}
              istDate={istInfo.dateOnlyIst}
              horoscope={dailyHoroscope}
            />

            {/* 3-Pillar Architecture */}
            <section className="space-y-5 pt-2">
              <div>
                <span className="text-xs font-medium text-[#D4AF37]">{t.home.pillarsEyebrow}</span>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F2EB] mt-1">
                  {t.home.pillarsHeading}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="rounded-[20px] border border-[#D4AF37]/25 bg-[#0B1226]/85 backdrop-blur-xl p-6 space-y-2">
                  <span className="font-mono-tech text-xs text-[#00E5FF]">{t.home.p1Tag}</span>
                  <h3 className="font-display text-xl font-bold text-[#FFD700]">{t.home.p1Title}</h3>
                  <p className="text-sm text-[#F5F2EB]/72 leading-relaxed">{t.home.p1Desc}</p>
                </div>
                <div className="rounded-[20px] border border-[#D4AF37]/25 bg-[#0B1226]/85 backdrop-blur-xl p-6 space-y-2">
                  <span className="font-mono-tech text-xs text-[#00E5FF]">{t.home.p2Tag}</span>
                  <h3 className="font-display text-xl font-bold text-[#FFD700]">{t.home.p2Title}</h3>
                  <p className="text-sm text-[#F5F2EB]/72 leading-relaxed">{t.home.p2Desc}</p>
                </div>
                <div className="rounded-[20px] border border-[#D4AF37]/25 bg-[#0B1226]/85 backdrop-blur-xl p-6 space-y-2">
                  <span className="font-mono-tech text-xs text-[#00E5FF]">{t.home.p3Tag}</span>
                  <h3 className="font-display text-xl font-bold text-[#FFD700]">{t.home.p3Title}</h3>
                  <p className="text-sm text-[#F5F2EB]/72 leading-relaxed">{t.home.p3Desc}</p>
                </div>
              </div>
            </section>
          </>
        )}

        {/* ================================================================
            TAB 2: DECODE
        ================================================================ */}
        {activeTab === 'decode' && !userReady && renderEmptyStateCard()}

        {activeTab === 'decode' && userReady && (
          <DecodeWorkspace
            subView={decodeSubView}
            setSubView={setDecodeSubView}
            profile={profile}
            janmaNakshatra={janmaNakshatra}
            janmaRashi={janmaRashi}
            naamAkshar={naamAkshar}
            lagnaNakshatra={lagnaNakshatra}
            lagnaRashi={lagnaRashi}
            sunNakshatra={sunNakshatra}
            sunRashi={sunRashi}
            liveNakshatra={liveNakshatra}
            liveRashi={liveRashi}
            natalAstro={natalAstro}
            liveAstro={liveAstro}
            todayTara={todayTara}
            selectedSectorId={selectedSectorId}
            setSelectedSectorId={setSelectedSectorId}
            inspectedNakshatra={inspectedNakshatra}
            whatsappShareUrl={whatsappShareUrl}
            emailShareUrl={emailShareUrl}
            onEmailShare={handleEmailShare}
            copiedToast={copiedToast}
            onCopyLink={handleCopyShareLink}
            onOpenOnboarding={openOnboarding}
            partner={partner}
            setPartner={setPartner}
            partnerReady={partnerReady}
            matchContext={matchContext}
            setMatchContext={setMatchContext}
            partnerAstro={partnerAstro}
            partnerJanmaNak={partnerJanmaNak}
            partnerJanmaRashi={partnerJanmaRashi}
            partnerNaamAkshar={partnerNaamAkshar}
            partnerLagnaNak={partnerLagnaNak}
            partnerTodayTaraNum={partnerTodayTaraNum}
            partnerTodayTara={partnerTodayTara}
            taraNumber={taraNumber}
            compatibility={compatibility}
            savedMatches={savedMatches}
            onSaveCurrentMatch={handleSaveCurrentMatch}
            onLoadSavedMatch={handleLoadSavedMatch}
            onDeleteSavedMatch={handleDeleteSavedMatch}
            toneTextColor={toneTextColor}
            onDownloadKundliPdf={() => handleRequestPdfDownload('kundli')}
            downloadingPdf={downloadingPdfReport === 'kundli'}
            canUnlockKundliPdf={canDownloadReportViaEntitlement('kundli')}
          />
        )}

        {/* ================================================================
            TAB 3: 108 JOURNEY PAGE
        ================================================================ */}
        {activeTab === 'journey' && !userReady && renderEmptyStateCard()}

        {activeTab === 'journey' && userReady && (
          <section className="space-y-8">
            {beadToastMsg && (
              <div className="rounded-2xl border border-[#FFD700]/60 bg-[#D4AF37]/15 px-5 py-3.5 text-sm font-semibold text-[#FFD700] flex items-center gap-2.5 shadow-[0_0_32px_rgba(255,215,0,0.25)]">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>{beadToastMsg}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs font-medium text-[#D4AF37]">{t.journey.eyebrow}</span>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F2EB] mt-1">
                  {t.journey.title}
                </h1>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Today's Bead Card */}
              <div
                className={`lg:col-span-7 rounded-[20px] border p-6 sm:p-7 space-y-5 transition-all duration-500 backdrop-blur-xl ${
                  beadCompleteFlash || isTodayBeadCompleted
                    ? 'border-[#FFD700] bg-[#0B1226]/90 shadow-[0_0_52px_rgba(255,215,0,0.28)]'
                    : 'border-[#D4AF37]/30 bg-[#0B1226]/85'
                }`}
              >
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <span className="font-mono-tech text-xs text-[#00E5FF]">
                      {t.journey.todayBeadFormula} · {t.home.beadPrefix} #{todayBeadNumber} / 108
                    </span>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FFD700] mt-1">
                      {t.doors[todayDoor]}
                    </h2>
                  </div>
                  <ProgressRing108 completed={journey.completedBeads.length} size={92} />
                </div>

                <div className="rounded-2xl border border-white/10 bg-[#080E21]/75 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#F5F2EB]/60">
                    <span>
                      {todayBeadItem.nakshatraName} · {t.home.padaLabel} {todayBeadItem.pada} ·{' '}
                      {t.goals[profile.goal]}
                    </span>
                    <span>{t.journey.microPracticeLabel}</span>
                  </div>
                  <p className="text-base text-[#F5F2EB] font-medium leading-relaxed">{todayBeadItem.action}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <button
                    onClick={handleCompleteTodayBead}
                    disabled={isTodayBeadCompleted}
                    className={`min-h-[50px] px-6 py-3 rounded-xl text-sm sm:text-base font-bold flex items-center gap-2 transition-all ${
                      isTodayBeadCompleted
                        ? 'bg-[#D4AF37]/20 border border-[#FFD700] text-[#FFD700] cursor-default'
                        : 'bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] shadow-[0_0_28px_rgba(212,175,55,0.35)] hover:brightness-110 cursor-pointer'
                    }`}
                  >
                    <Check className="w-5 h-5" />
                    <span>{isTodayBeadCompleted ? t.journey.completedBtn : t.journey.completeBtn}</span>
                  </button>

                  <div className="flex items-center gap-5 text-xs font-mono-tech">
                    <div>
                      <span className="text-[#F5F2EB]/50 block">{t.journey.completedCountLabel}</span>
                      <span className="text-sm font-bold text-[#FFD700]">
                        {journey.completedBeads.length}/108 ({journeyProgressPct.toFixed(1)}%)
                      </span>
                    </div>
                    <div>
                      <span className="text-[#F5F2EB]/50 block">{t.journey.activeStreakLabel}</span>
                      <span className="text-sm font-bold text-[#00E5FF] flex items-center gap-1">
                        <Flame className="w-3.5 h-3.5 text-[#FFD700]" />
                        {realStreak} {t.journey.daysUnit}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 112 Doors Architecture + Real Clickable 28-Day Calendar */}
              <div className="lg:col-span-5 rounded-[20px] border border-white/10 bg-[#0B1226]/85 backdrop-blur-xl p-6 space-y-5">
                <div>
                  <h3 className="font-display text-xl font-bold text-[#F5F2EB]">{t.journey.architectureTitle}</h3>
                  <p className="text-xs text-[#F5F2EB]/65 mt-1 leading-relaxed">{t.journey.architectureDesc}</p>

                  {/* 4 Doors Real Progress */}
                  <div className="grid grid-cols-2 gap-2.5 mt-3">
                    {doorProgressStats.map((door) => (
                      <div
                        key={door.key}
                        className="rounded-xl border border-[#D4AF37]/25 bg-white/[0.02] p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-[#FFD700] truncate">{t.doors[door.key]}</span>
                          <span className="font-mono-tech text-[#00E5FF]">{door.doneCount}/27</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-[#D4AF37] to-[#FFD700]"
                            style={{ width: `${door.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Clickable 28-Day Calendar */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#F5F2EB]/70 font-medium">{t.journey.calendarTitle}</span>
                    <span className="font-mono-tech text-[#FFD700]">
                      {journey.completedDates.length} {t.journey.goldDaysUnit}
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-2">
                    {calendarDays.map((d) => {
                      const isSelected = d.iso === selectedCalendarDate;
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          onClick={() => setSelectedCalendarDate(d.iso)}
                          title={d.iso}
                          className={`h-9 rounded-lg flex items-center justify-center font-mono-tech text-xs border transition-all cursor-pointer ${
                            d.done
                              ? 'bg-gradient-to-br from-[#D4AF37]/30 to-[#FFD700]/20 border-[#FFD700]/60 text-[#FFD700] font-bold shadow-[0_0_10px_rgba(212,175,55,0.2)]'
                              : d.isToday
                              ? 'border-[#00E5FF]/60 text-[#00E5FF] bg-[#00E5FF]/5'
                              : 'border-white/10 text-[#F5F2EB]/45 bg-white/[0.02]'
                          } ${isSelected ? 'ring-2 ring-[#FFD700] ring-offset-1 ring-offset-[#050A1F]' : ''}`}
                        >
                          {d.dayNum}
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Date Bead Detail Card */}
                  <div className="rounded-xl border border-[#D4AF37]/25 bg-[#080E21]/75 p-3.5 space-y-1.5 text-xs mt-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono-tech text-[#00E5FF]">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{selectedCalendarDate}</span>
                      </span>
                      <span
                        className={`font-semibold ${
                          selectedCalendarStatus === 'completed'
                            ? 'text-[#FFD700]'
                            : selectedCalendarStatus === 'pending'
                            ? 'text-[#00E5FF]'
                            : 'text-[#F5F2EB]/55'
                        }`}
                      >
                        {selectedCalendarStatus === 'completed'
                          ? t.journey.statusCompleted
                          : selectedCalendarStatus === 'pending'
                          ? t.journey.statusPending
                          : t.journey.statusMissed}
                      </span>
                    </div>
                    <div className="font-semibold text-[#F5F2EB]">
                      {t.home.beadPrefix} #{selectedCalendarBead.beadNumber} ·{' '}
                      {t.doors[selectedCalendarBead.door]} ({selectedCalendarBead.nakshatraName}{' '}
                      {t.home.padaLabel} {selectedCalendarBead.pada})
                    </div>
                    <p className="text-[#F5F2EB]/70 leading-relaxed">{selectedCalendarBead.action}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-bold text-[#F5F2EB]">{t.journey.allBeadsTitle}</h2>
                <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0B1226]/85 backdrop-blur-xl border border-white/10">
                  {(
                    ['ALL', 'PENDING', 'DONE', 'Dharma Door', 'Artha Door', 'Kama Door', 'Moksha Door'] as const
                  ).map((f) => (
                    <button
                      key={f}
                      onClick={() => setBeadFilter(f)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        beadFilter === f
                          ? 'bg-[#D4AF37] text-[#050505] font-semibold'
                          : 'text-[#F5F2EB]/65 hover:text-[#F5F2EB]'
                      }`}
                    >
                      {f === 'ALL'
                        ? t.journey.filterAll
                        : f === 'DONE'
                        ? t.journey.filterDone
                        : f === 'PENDING'
                        ? t.journey.filterPending
                        : t.doors[f]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredBeads.map((bead) => {
                  const isDone = journey.completedBeads.includes(bead.beadNumber);
                  const isToday = bead.beadNumber === todayBeadNumber;
                  return (
                    <button
                      key={bead.beadNumber}
                      onClick={() => toggleSpecificBead(bead.beadNumber)}
                      className={`text-left p-4 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 backdrop-blur-xl ${
                        isDone
                          ? 'border-[#D4AF37]/45 bg-[#0B1226]/85'
                          : isToday
                          ? 'border-[#00E5FF]/50 bg-[#0B1226]/85'
                          : 'border-white/10 bg-[#0B1226]/85 hover:border-white/25'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center font-mono-tech text-xs border mt-0.5 ${
                          isDone
                            ? 'bg-[#FFD700] border-[#FFD700] text-[#050505] font-bold'
                            : 'border-white/25 text-[#F5F2EB]/60'
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5" /> : bead.beadNumber}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tech">
                          <span className={isDone ? 'text-[#FFD700]' : 'text-[#F5F2EB]/55'}>
                            {t.home.beadPrefix} #{bead.beadNumber} · {t.doors[bead.door]}
                          </span>
                          {isToday && <span className="text-[#00E5FF]">{t.journey.todayTag}</span>}
                        </div>
                        <div className="text-xs font-semibold text-[#F5F2EB] mt-1">
                          {bead.nakshatraName} · {t.home.padaLabel} {bead.pada}
                        </div>
                        <p className="text-xs text-[#F5F2EB]/65 mt-1 leading-relaxed">{bead.action}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {activeTab === 'saathi' && userReady && (
          <section className="w-full max-w-3xl mx-auto">
            <NakshatraSaathiBot
              uiLang={lang}
              kundli={saathiKundli}
            />
          </section>
        )}

        {/* ================================================================
            TAB 4: EXPLORE OUR IDEOLOGY (PRESERVES GLOBAL BACKGROUND)
        ================================================================ */}
        {activeTab === 'ideology' && (
          <IdeologyPage
            language={lang}
            now={now}
            userReady={userReady}
            janmaNakshatra={janmaNakshatra}
            todayTara={todayTara}
            firebaseUid={firebaseUser?.uid ?? null}
            firebaseEmail={firebaseUser?.email ?? null}
            onOpenOnboarding={openOnboarding}
          />
        )}

        {/* ================================================================
            TAB 5: PROFILE (100% LOCALIZED + SEARCHABLE CITY + INSTANT LANGUAGE SWITCH)
        ================================================================ */}
        {activeTab === 'profile' && (
          <section className="max-w-4xl mx-auto space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div
                onClick={() => {
                  setProfileTapCount((prev) => {
                    const next = prev + 1;
                    if (next >= 5) {
                      setShowAstroDebug((open) => !open);
                      return 0;
                    }
                    return next;
                  });
                }}
                className="flex items-center gap-4 select-none cursor-pointer"
              >
                <div className="w-14 h-14 rounded-full border-2 border-[#FFD700] overflow-hidden bg-gradient-to-br from-[#D4AF37] to-[#8C6D1F] text-[#050505] font-bold text-xl flex items-center justify-center shrink-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={profile.name || t.nav.profile}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{userInitial}</span>
                  )}
                </div>
                <div>
                  <span className="text-xs font-mono-tech text-[#00E5FF]">
                    {`${t.profile.cloudSynced}${firebaseUser?.email ? ` · ${firebaseUser.email}` : ''}`}
                  </span>
                  <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#F5F2EB] mt-0.5">
                    {userReady
                      ? `${profile.name} · ${janmaNakshatra.name}`
                      : profile.name || t.nav.profile}
                  </h1>
                  <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-[#FFD700]/40 bg-[#D4AF37]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFD700]">
                    <Crown className="w-3.5 h-3.5" />
                    <span>
                      {t.billing.activePlanLabel}: {PLAN_CATALOG[subscription.planId].name[lang]} ·{' '}
                      {PLAN_CATALOG[subscription.planId].priceBadge[lang]}
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleLogout}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/20 bg-[#0B1226]/85 text-xs font-semibold text-[#F5F2EB] hover:border-[#FFD700] flex items-center gap-2 self-start cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-[#FFD700]" />
                <span>{t.profile.logout}</span>
              </button>
            </div>

            {showAstroDebug && (
              <div className="rounded-[20px] border border-[#00E5FF]/40 bg-[#0B1226]/95 backdrop-blur-xl p-5 sm:p-6 space-y-5 shadow-[0_0_40px_rgba(0,229,255,0.12)]">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <span className="font-mono-tech text-[11px] uppercase tracking-wider text-[#00E5FF]">
                      Astronomical Accuracy & Ephemeris Diagnostics
                    </span>
                    <h2 className="font-display text-xl font-bold text-[#FFD700] mt-0.5">
                      Real Astronomy Engine Telemetry
                    </h2>
                  </div>
                  <button
                    onClick={() => setShowAstroDebug(false)}
                    className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#F5F2EB]/70 hover:text-[#F5F2EB] cursor-pointer"
                    aria-label="Close diagnostics"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono-tech">
                  <div className="rounded-xl border border-[#00E5FF]/25 bg-[#00E5FF]/[0.04] p-4 space-y-2">
                    <div className="text-[#00E5FF] font-bold">LIVE IST MOON ({liveMoonIst.fullIstString})</div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Julian Day (JD):</span>
                      <span className="text-[#F5F2EB]">{liveAstro.jd.toFixed(6)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Tropical Sun Lon:</span>
                      <span className="text-[#F5F2EB]">{liveAstro.tropicalSun.toFixed(4)}°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Tropical Moon Lon:</span>
                      <span className="text-[#F5F2EB]">{liveAstro.tropicalMoon.toFixed(4)}°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Lahiri Ayanamsa:</span>
                      <span className="text-[#FFD700]">{liveAstro.ayanamsa.toFixed(6)}°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Sidereal Moon Lon:</span>
                      <span className="text-[#00E5FF] font-bold">{liveAstro.siderealMoon.toFixed(4)}°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Panchang:</span>
                      <span className="text-[#F5F2EB]">
                        T{liveAstro.tithiNumber} · Y{liveAstro.yogaNumber} · K{liveAstro.karanaNumber}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.04] p-4 space-y-2">
                    <div className="text-[#FFD700] font-bold">
                      NATAL BIRTH EPHEMERIS ({profile.city?.name || 'Not Set'})
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Julian Day (JD):</span>
                      <span className="text-[#F5F2EB]">{natalAstro.jd.toFixed(6)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Tropical Sun Lon:</span>
                      <span className="text-[#F5F2EB]">{natalAstro.tropicalSun.toFixed(4)}°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Tropical Moon Lon:</span>
                      <span className="text-[#F5F2EB]">{natalAstro.tropicalMoon.toFixed(4)}°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Lahiri Ayanamsa:</span>
                      <span className="text-[#FFD700]">{natalAstro.ayanamsa.toFixed(6)}°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Sidereal Moon Lon:</span>
                      <span className="text-[#FFD700] font-bold">{natalAstro.siderealMoon.toFixed(4)}°</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#F5F2EB]/60">Sidereal Lagna Lon:</span>
                      <span className="text-[#F5F2EB]">{natalAstro.siderealLagna.toFixed(4)}°</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between text-xs font-mono-tech">
                    <span className="text-[#F5F2EB]/70">ACCURACY SELF-TEST SUITE (TESTS 1–5)</span>
                    <span className={accuracyReport.allPassed ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                      {accuracyReport.allPassed ? 'ALL 5 PASSED' : 'VERIFICATION FAILED'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-[11px] font-mono-tech">
                    {accuracyReport.tests.map((tst) => (
                      <div key={tst.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[#FFD700] font-bold">
                            {tst.id}: {tst.label}
                          </span>
                          <span className={tst.passed ? 'text-emerald-400' : 'text-rose-400'}>
                            {tst.passed ? 'PASS' : 'FAIL'}
                          </span>
                        </div>
                        <div className="text-[#F5F2EB]/65 mt-1">{tst.detail}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Editable Birth & Firmware Details */}
            <div className="rounded-[20px] border border-[#D4AF37]/30 bg-[#0B1226]/85 backdrop-blur-xl p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/70 block mb-1.5">
                    {t.profile.fullName}
                  </label>
                  <input
                    type="text"
                    value={profile.name}
                    placeholder={t.profile.namePlaceholder}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/70 block mb-1.5">
                    {t.profile.primaryGoal}
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(['Paisa', 'Career', 'Love', 'Health', 'Study'] as GoalType[]).map((g) => (
                      <button
                        key={g}
                        onClick={() => setProfile({ ...profile, goal: g })}
                        className={`h-11 rounded-xl text-xs font-medium border transition-colors cursor-pointer px-1 truncate ${
                          profile.goal === g
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#050505] font-bold'
                            : 'bg-[#080E21]/90 border-white/15 text-[#F5F2EB]/75 hover:border-[#D4AF37]/40'
                        }`}
                      >
                        {t.goals[g]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/70 block mb-1.5">
                    {t.profile.decodeLanguage}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['English', 'English'],
                        ['Hindi', 'हिन्दी'],
                        ['Hinglish', 'Hinglish'],
                      ] as [LanguageMode, string][]
                    ).map(([l, label]) => (
                      <button
                        key={l}
                        onClick={() => handleLanguageChangeInApp(l)}
                        className={`h-11 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                          profile.language === l
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#050505] font-bold'
                            : 'bg-[#080E21]/90 border-white/15 text-[#F5F2EB]/75 hover:border-[#D4AF37]/40'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <CitySearchPicker
                  selectedCity={profile.city}
                  onSelectCity={(c) => {
                    setProfile({ ...profile, city: c });
                    setProfileErrorMsg(null);
                  }}
                  language={lang}
                  accent="gold"
                  label={t.profile.birthPlaceCity}
                />

                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/70 block mb-1.5">
                    {t.profile.dateOfBirth}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="DD"
                      value={profile.dobDay}
                      onChange={(e) => setProfile({ ...profile, dobDay: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                    />
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="MM"
                      value={profile.dobMonth}
                      onChange={(e) => setProfile({ ...profile, dobMonth: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                    />
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="YYYY"
                      value={profile.dobYear}
                      onChange={(e) => setProfile({ ...profile, dobYear: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/70 block mb-1.5">
                    {t.profile.exactBirthTime}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="HH"
                      value={profile.birthHour}
                      onChange={(e) => setProfile({ ...profile, birthHour: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                    />
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="MM"
                      value={profile.birthMinute}
                      onChange={(e) => setProfile({ ...profile, birthMinute: e.target.value.replace(/\D/g, '') })}
                      className="h-11 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setProfile({
                          ...profile,
                          birthAmPm: profile.birthAmPm === 'AM' ? 'PM' : 'AM',
                        })
                      }
                      className="h-11 rounded-xl bg-[#080E21]/90 border border-[#D4AF37]/40 text-sm font-mono-tech font-bold text-[#FFD700] cursor-pointer"
                    >
                      {profile.birthAmPm}
                    </button>
                  </div>
                </div>
              </div>

              {profileErrorMsg && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{profileErrorMsg}</span>
                </div>
              )}

              {/* Daily Morning Reminder Toggle */}
              <div className="pt-5 border-t border-white/10 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#F5F2EB]">{t.profile.dailyReminderTitle}</h2>
                    <p className="text-xs text-[#F5F2EB]/60 mt-0.5">{t.profile.dailyReminderSub}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {(['07:00', '08:00', '09:00'] as ReminderTime[]).map((remTime) => (
                      <button
                        key={remTime}
                        onClick={() => handleToggleDailyReminder(true, remTime)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono-tech border cursor-pointer ${
                          profile.reminderEnabled && profile.reminderTime === remTime
                            ? 'bg-[#00E5FF] border-[#00E5FF] text-[#050505] font-bold'
                            : 'bg-[#080E21]/90 border-white/15 text-[#F5F2EB]/75'
                        }`}
                      >
                        {remTime}
                      </button>
                    ))}
                    <button
                      onClick={() => handleToggleDailyReminder(!profile.reminderEnabled)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        profile.reminderEnabled
                          ? 'bg-[#D4AF37] border-[#D4AF37] text-[#050505]'
                          : 'bg-[#080E21]/90 border-white/20 text-[#F5F2EB]/70'
                      }`}
                    >
                      {profile.reminderEnabled ? t.profile.on : t.profile.off}
                    </button>
                  </div>
                </div>
                {reminderStatusMsg && <p className="text-xs text-[#00E5FF]">{reminderStatusMsg}</p>}
              </div>

              {/* Constellation Theme Controls: Star Animation + Low Power Mode */}
              <div className="pt-5 border-t border-white/10 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#F5F2EB]">{t.profile.starAnimationTitle}</h2>
                    <p className="text-xs text-[#F5F2EB]/60 mt-0.5">{t.profile.starAnimationSub}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStarAnimation((v) => !v)}
                    className={`min-w-[68px] px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer shrink-0 transition-colors ${
                      starAnimation
                        ? 'bg-[#D4AF37] border-[#D4AF37] text-[#050505]'
                        : 'bg-[#080E21]/90 border-white/20 text-[#F5F2EB]/70'
                    }`}
                  >
                    {starAnimation ? t.profile.on : t.profile.off}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-[#F5F2EB]">{t.profile.lowPowerModeTitle}</h2>
                    <p className="text-xs text-[#F5F2EB]/60 mt-0.5">{t.profile.lowPowerModeSub}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLowPowerMode((v) => !v)}
                    className={`min-w-[68px] px-3.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer shrink-0 transition-colors ${
                      lowPowerMode
                        ? 'bg-[#00E5FF] border-[#00E5FF] text-[#050505]'
                        : 'bg-[#080E21]/90 border-white/20 text-[#F5F2EB]/70'
                    }`}
                  >
                    {lowPowerMode ? t.profile.on : t.profile.off}
                  </button>
                </div>
              </div>

              {/* Invite Friend Strip */}
              <div className="pt-5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold text-[#FFD700] flex items-center gap-2">
                    <Share2 className="w-4 h-4" />
                    <span>{t.profile.inviteTitle}</span>
                  </h2>
                  <p className="text-xs text-[#F5F2EB]/60 mt-0.5">{t.profile.inviteDesc}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <a
                    href={whatsappInviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#25D366] text-[#050505] text-xs font-bold flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{t.profile.whatsappInvite}</span>
                  </a>
                  <a
                    href={emailInviteUrl}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#080E21]/90 text-[#FFD700] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Mail className="w-4 h-4" />
                    <span>{t.profile.emailInvite}</span>
                  </a>
                </div>
              </div>

              {/* Action Footer: Save + Wizard + Privacy Delete */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={openOnboarding}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4AF37]/40 text-xs font-semibold text-[#FFD700] hover:bg-[#D4AF37]/10 cursor-pointer"
                  >
                    {t.profile.launchWizard}
                  </button>
                  <button
                    onClick={() => setShowDeleteConfirm(true)}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-rose-500/35 bg-rose-500/[0.06] text-xs font-semibold text-rose-400 hover:bg-rose-500/15 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.profile.deleteMyData}</span>
                  </button>
                </div>

                <button
                  onClick={async () => {
                    if (!profile.city) {
                      setProfileErrorMsg(t.profile.cityWarningBeforeSave);
                      return;
                    }
                    const draftForCheck: UserProfile = { ...profile, onboarded: true };
                    if (!hasUserBirthData(draftForCheck)) {
                      setProfileErrorMsg(t.wizard.enterRequiredWarning);
                      return;
                    }
                    setProfileErrorMsg(null);
                    const updated: UserProfile = { ...profile, onboarded: true, languageSelected: true };
                    setProfile(updated);
                    setLiveMoonDate(new Date());
                    await syncProfileToCloud(updated);
                    setProfileSavedToast(true);
                    window.setTimeout(() => setProfileSavedToast(false), 2000);
                  }}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold cursor-pointer shadow-[0_0_24px_rgba(212,175,55,0.3)]"
                >
                  {profileSavedToast ? t.profile.saved : t.profile.saveRecalculate}
                </button>
              </div>
            </div>

            {/* Subscription Plans & Printable PDF Reports Hub */}
            <PlansAndPdfHub
              language={lang}
              subscription={subscription}
              entitlement={entitlement}
              isSignedIn={Boolean(firebaseUser)}
              downloadingReport={downloadingPdfReport}
              billingError={billingErrorMsg}
              onSelectPlanForCheckout={(pid) => {
                void startWorkerPayuCheckout(pid);
              }}
              onRequestPdfDownload={handleRequestPdfDownload}
            />
          </section>
        )}

        {/* ================================================================
            FOOTER + TRUST DATA SOURCE LINE
        ================================================================ */}
        <footer className="pt-8 pb-6 border-t border-[#D4AF37]/15 space-y-3 text-xs text-[#F5F2EB]/60">
          <div className="rounded-xl border border-[#00E5FF]/20 bg-[#0B1226]/85 backdrop-blur-xl px-4 py-2.5 text-center font-mono-tech text-[11px] sm:text-xs text-[#00E5FF]">
            {t.misc.dataSourcePrefix} • {t.misc.updatedLabel}: {liveMoonIst.timeOnlyIst}
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-bold text-[#FFD700]">nakshatralive.com</span>
              <span>·</span>
              <span>{t.misc.footerTagline}</span>
            </div>
            <a href="mailto:info@nakshatralive.com" className="hover:text-[#FFD700] transition-colors">
              {t.misc.contactLabel}: info@nakshatralive.com
            </a>
          </div>
        </footer>
      </main>

      {/* ====================================================================
          FIXED BOTTOM NAVIGATION BAR (5 TABS: HOME / DECODE / 108 / IDEOLOGY / PROFILE)
      ==================================================================== */}
      <nav
        aria-label="Primary Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-[#D4AF37]/25 bg-[#050A1F]/92 backdrop-blur-xl"
      >
        <div className="max-w-2xl mx-auto h-full grid grid-cols-5 items-center px-1.5 sm:px-2">
          {(
            [
              ['home', t.nav.home, Home],
              ['decode', t.nav.decode, Layers],
              ['journey', t.nav.journeyShort, Award],
              ['ideology', t.nav.ideology, BookOpen],
              ['profile', t.nav.profile, User],
            ] as [TabId, string, React.ComponentType<{ className?: string }>][]
          ).map(([id, label, Icon]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`min-h-[46px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer px-1 ${
                  active ? 'text-[#FFD700]' : 'text-[#F5F2EB]/55 hover:text-[#F5F2EB]'
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${active ? 'drop-shadow-[0_0_8px_rgba(255,215,0,0.55)]' : ''}`}
                />
                <span className="text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ====================================================================
          4-STEP ONBOARDING MODAL
      ==================================================================== */}
      {showOnboarding && (
        <div className="fixed inset-0 z-50 bg-[#050A1F]/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-[20px] border border-[#D4AF37]/40 bg-[#0B1226]/95 backdrop-blur-xl p-6 sm:p-7 space-y-6 shadow-[0_0_60px_rgba(212,175,55,0.22)]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span className="font-mono-tech text-xs text-[#00E5FF]">
                  {calculatingWizard
                    ? t.wizard.calculatingLabel
                    : wizardResultReady
                    ? t.wizard.readyLabel
                    : `${t.wizard.stepPrefix} ${wizardStep}/4`}
                </span>
                <h2 className="font-display text-2xl font-bold text-[#FFD700] mt-0.5">
                  {wizardResultReady
                    ? `${draftProfile.name}${t.wizard.blueprintTitleSuffix}`
                    : t.wizard.personalizeTitle}
                </h2>
              </div>
              <button
                onClick={() => setShowOnboarding(false)}
                aria-label={t.wizard.cancel}
                className="w-10 h-10 rounded-full border border-white/15 flex items-center justify-center text-[#F5F2EB]/70 hover:text-[#F5F2EB] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!calculatingWizard && !wizardResultReady && (
              <div className="grid grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((s) => (
                  <div
                    key={s}
                    className={`h-1.5 rounded-full transition-colors ${
                      s <= wizardStep ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD700]' : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>
            )}

            {wizardError && !calculatingWizard && !wizardResultReady && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{wizardError}</span>
              </div>
            )}

            {calculatingWizard && (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
                <div className="w-14 h-14 rounded-full border-2 border-[#D4AF37]/30 border-t-[#FFD700] animate-spin" />
                <p className="font-display text-2xl text-[#FFD700]">{t.wizard.calculatingTitle}</p>
                <p className="text-xs text-[#F5F2EB]/60 font-mono-tech">{t.wizard.calculatingSub}</p>
              </div>
            )}

            {!calculatingWizard && wizardResultReady && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/[0.08] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs text-[#00E5FF] font-mono-tech">
                        #{wizardPreviewNak.id} · {t.home.padaLabel} {wizardPreviewAstro.moonPada}
                      </span>
                      <h3 className="font-display text-3xl font-bold text-[#FFD700] mt-0.5">
                        {wizardPreviewNak.name}
                      </h3>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-[#F5F2EB]/60 block">{t.home.aksharLabel}</span>
                      <span className="font-display text-2xl font-bold text-[#FFD700]">
                        {wizardPreviewAkshar}
                      </span>
                    </div>
                  </div>

                  {/* Clear Rashi Summary: Moon Rashi | Lagna | Surya Rashi */}
                  <div className="rounded-xl border border-[#FFD700]/30 bg-[#080E21]/80 px-3.5 py-2.5 text-xs font-semibold text-[#F5F2EB] flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>
                      <span className="text-[#FFD700]">{t.decode.moonRashiLabel}:</span>{' '}
                      {wizardPreviewRashi.name}
                    </span>
                    <span className="text-[#FFD700]/45" aria-hidden="true">|</span>
                    <span>
                      <span className="text-[#00E5FF]">{t.decode.lagnaRashiLabel}:</span>{' '}
                      {wizardPreviewLagnaRashi.name}
                    </span>
                    <span className="text-[#FFD700]/45" aria-hidden="true">|</span>
                    <span>
                      <span className="text-amber-300">{t.decode.suryaRashiLabel}:</span>{' '}
                      {wizardPreviewSunRashi.name}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs">
                    <div>
                      <span className="text-[#F5F2EB]/55 block">{t.decode.moonRashiLabel}</span>
                      <span className="font-semibold text-[#F5F2EB] mt-0.5 block">{wizardPreviewRashi.name}</span>
                    </div>
                    <div>
                      <span className="text-[#F5F2EB]/55 block">{t.decode.lagnaRashiLabel}</span>
                      <span className="font-semibold text-[#00E5FF] mt-0.5 block">{wizardPreviewLagnaRashi.name}</span>
                    </div>
                    <div>
                      <span className="text-[#F5F2EB]/55 block">{t.decode.suryaRashiLabel}</span>
                      <span className="font-semibold text-amber-300 mt-0.5 block">{wizardPreviewSunRashi.name}</span>
                    </div>
                  </div>

                  {/* Birth Details Used + Edit Button */}
                  <div className="rounded-xl border border-white/10 bg-[#080E21]/80 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#FFD700]">{t.decode.birthDetailsUsedTitle}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setWizardResultReady(false);
                          setWizardStep(2);
                        }}
                        className="text-xs font-semibold text-[#00E5FF] hover:underline cursor-pointer"
                      >
                        {t.decode.editBirthBtn}
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      <div>
                        <span className="text-[#F5F2EB]/50 block">{t.decode.birthDateLabel}</span>
                        <span className="font-mono-tech text-[#F5F2EB]">
                          {draftProfile.dobDay.padStart(2, '0')}/{draftProfile.dobMonth.padStart(2, '0')}/{draftProfile.dobYear}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#F5F2EB]/50 block">{t.decode.exactTimeLabel}</span>
                        <span className="font-mono-tech text-[#F5F2EB]">
                          {draftProfile.birthHour.padStart(2, '0')}:{draftProfile.birthMinute.padStart(2, '0')} {draftProfile.birthAmPm}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#F5F2EB]/50 block">{t.decode.birthCityLabel}</span>
                        <span className="text-[#F5F2EB] truncate block">
                          {draftProfile.city ? formatCityFullLabel(draftProfile.city) : '—'}
                        </span>
                      </div>
                    </div>
                    <div className="text-[10px] font-mono-tech text-[#00E5FF]/85">
                      {t.home.calculatedByLahiri} ({wizardPreviewAstro.ayanamsa.toFixed(4)}°)
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowOnboarding(false);
                    setActiveTab('home');
                  }}
                  className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold cursor-pointer"
                >
                  {t.wizard.openDashboard}
                </button>
              </div>
            )}

            {!calculatingWizard && !wizardResultReady && wizardStep === 1 && (
              <div className="space-y-5">
                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/75 block mb-2">
                    {t.wizard.yourNameLabel}
                  </label>
                  <input
                    type="text"
                    value={draftProfile.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      const matchedSaved = firebaseUser
                        ? lookupSavedBirthEntryForUid(firebaseUser.uid, nextName)
                        : null;
                      if (matchedSaved) {
                        setDraftProfile({
                          ...draftProfile,
                          name: nextName,
                          dobDay: matchedSaved.dobDay,
                          dobMonth: matchedSaved.dobMonth,
                          dobYear: matchedSaved.dobYear,
                          birthHour: matchedSaved.birthHour,
                          birthMinute: matchedSaved.birthMinute,
                          birthAmPm: matchedSaved.birthAmPm,
                          city: matchedSaved.city,
                          goal: matchedSaved.goal,
                        });
                      } else {
                        setDraftProfile({ ...draftProfile, name: nextName });
                      }
                      setWizardError(null);
                    }}
                    placeholder={t.wizard.yourNamePlaceholder}
                    className="w-full h-12 px-4 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/75 block mb-2">
                    {t.wizard.preferredLangLabel}
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {(
                      [
                        ['English', 'English'],
                        ['Hindi', 'हिन्दी'],
                        ['Hinglish', 'Hinglish'],
                      ] as [LanguageMode, string][]
                    ).map(([l, label]) => (
                      <button
                        key={l}
                        onClick={() => {
                          setDraftProfile({ ...draftProfile, language: l, languageSelected: true });
                          setProfile({ ...profile, language: l, languageSelected: true });
                        }}
                        className={`h-12 rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                          draftProfile.language === l
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#050505]'
                            : 'bg-[#080E21]/90 border-white/15 text-[#F5F2EB]/80'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {!calculatingWizard && !wizardResultReady && wizardStep === 2 && (
              <div className="space-y-4">
                <label className="text-xs font-medium text-[#F5F2EB]/75 block">{t.wizard.dobTitle}</label>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <span className="text-[11px] text-[#F5F2EB]/50 block mb-1">{t.wizard.dayLabel}</span>
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="DD"
                      value={draftProfile.dobDay}
                      onChange={(e) => {
                        setDraftProfile({ ...draftProfile, dobDay: e.target.value.replace(/\D/g, '') });
                        setWizardError(null);
                      }}
                      className="w-full h-12 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-base font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-[#F5F2EB]/50 block mb-1">{t.wizard.monthLabel}</span>
                    <input
                      type="text"
                      maxLength={2}
                      placeholder="MM"
                      value={draftProfile.dobMonth}
                      onChange={(e) => {
                        setDraftProfile({ ...draftProfile, dobMonth: e.target.value.replace(/\D/g, '') });
                        setWizardError(null);
                      }}
                      className="w-full h-12 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-base font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] text-[#F5F2EB]/50 block mb-1">{t.wizard.yearLabel}</span>
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="YYYY"
                      value={draftProfile.dobYear}
                      onChange={(e) => {
                        setDraftProfile({ ...draftProfile, dobYear: e.target.value.replace(/\D/g, '') });
                        setWizardError(null);
                      }}
                      className="w-full h-12 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-base font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>
              </div>
            )}

            {!calculatingWizard && !wizardResultReady && wizardStep === 3 && (
              <div className="space-y-4">
                <label className="text-xs font-medium text-[#F5F2EB]/75 block">{t.wizard.timeTitle}</label>
                <div className="grid grid-cols-3 gap-3">
                  <input
                    type="text"
                    maxLength={2}
                    placeholder="HH"
                    value={draftProfile.birthHour}
                    onChange={(e) => {
                      setDraftProfile({ ...draftProfile, birthHour: e.target.value.replace(/\D/g, '') });
                      setWizardError(null);
                    }}
                    className="h-12 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-base font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                  />
                  <input
                    type="text"
                    maxLength={2}
                    placeholder="MM"
                    value={draftProfile.birthMinute}
                    onChange={(e) => {
                      setDraftProfile({ ...draftProfile, birthMinute: e.target.value.replace(/\D/g, '') });
                      setWizardError(null);
                    }}
                    className="h-12 px-3 rounded-xl bg-[#080E21]/90 border border-white/15 text-base font-mono-tech text-center focus:outline-none focus:border-[#D4AF37]"
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['AM', 'PM'] as const).map((ap) => (
                      <button
                        key={ap}
                        type="button"
                        onClick={() => setDraftProfile({ ...draftProfile, birthAmPm: ap })}
                        className={`h-12 rounded-xl font-mono-tech text-sm font-bold border cursor-pointer ${
                          draftProfile.birthAmPm === ap
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#050505]'
                            : 'bg-[#080E21]/90 border-white/15 text-[#F5F2EB]/75'
                        }`}
                      >
                        {ap}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-[#FFD700]/90 bg-[#D4AF37]/10 border border-[#D4AF37]/25 rounded-xl p-3 leading-relaxed">
                  {t.wizard.timeWarning}
                </p>
              </div>
            )}

            {!calculatingWizard && !wizardResultReady && wizardStep === 4 && (
              <div className="space-y-5">
                <CitySearchPicker
                  selectedCity={draftProfile.city}
                  onSelectCity={(c) => {
                    setDraftProfile({ ...draftProfile, city: c });
                    setWizardError(null);
                  }}
                  language={lang}
                  accent="gold"
                  label={t.wizard.cityLabel}
                />

                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/75 block mb-2">
                    {t.wizard.selectGoalLabel}
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {(['Paisa', 'Career', 'Love', 'Health', 'Study'] as GoalType[]).map((g) => (
                      <button
                        key={g}
                        onClick={() => setDraftProfile({ ...draftProfile, goal: g })}
                        className={`h-11 rounded-xl text-xs font-semibold border cursor-pointer transition-colors px-1 truncate ${
                          draftProfile.goal === g
                            ? 'bg-[#D4AF37] border-[#D4AF37] text-[#050505]'
                            : 'bg-[#080E21]/90 border-white/15 text-[#F5F2EB]/80'
                        }`}
                      >
                        {t.goals[g]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {!calculatingWizard && !wizardResultReady && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/10">
                <button
                  onClick={() => {
                    setWizardError(null);
                    if (wizardStep > 1) {
                      setWizardStep((wizardStep - 1) as 1 | 2 | 3 | 4);
                    } else {
                      setShowOnboarding(false);
                    }
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-white/15 text-xs font-medium text-[#F5F2EB]/75 hover:text-[#F5F2EB] cursor-pointer"
                >
                  {wizardStep === 1 ? t.wizard.cancel : t.wizard.back}
                </button>
                {wizardStep < 4 ? (
                  <button
                    onClick={() => {
                      if (!isStepValid(wizardStep)) {
                        setWizardError(t.wizard.enterRequiredWarning);
                        return;
                      }
                      setWizardError(null);
                      setWizardStep((wizardStep + 1) as 1 | 2 | 3 | 4);
                    }}
                    className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold cursor-pointer"
                  >
                    {t.wizard.nextStep}
                  </button>
                ) : (
                  <button
                    onClick={submitOnboarding}
                    className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold cursor-pointer shadow-[0_0_24px_rgba(212,175,55,0.4)]"
                  >
                    {t.wizard.buildDecode}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ====================================================================
          IN-APP PRIVACY CONFIRMATION MODAL (DELETE MY DATA)
      ==================================================================== */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-[#050A1F]/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-[20px] border border-rose-500/40 bg-[#0B1226]/95 backdrop-blur-xl p-6 space-y-4 shadow-[0_0_50px_rgba(244,63,94,0.2)]">
            <div className="flex items-center gap-3 text-rose-400">
              <ShieldCheck className="w-6 h-6" />
              <h2 className="font-display text-2xl font-bold">{t.wizard.deleteModalTitle}</h2>
            </div>
            <p className="text-sm text-[#F5F2EB]/75 leading-relaxed">{t.wizard.deleteModalDesc}</p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                disabled={deletingData}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/15 text-xs font-semibold text-[#F5F2EB]/80 cursor-pointer"
              >
                {t.wizard.cancel}
              </button>
              <button
                onClick={handleDeleteMyData}
                disabled={deletingData}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-600 cursor-pointer disabled:opacity-60"
              >
                {deletingData ? t.wizard.deleting : t.wizard.yesDelete}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ====================================================================
          PAID PDF PAYWALL, PAYU CHECKOUT & "APNA POORA NAAM LIKHO" MODAL
      ==================================================================== */}
      <PaywallModal
        open={paywallReportType !== null}
        language={lang}
        requestedReport={paywallReportType || 'kundli'}
        onClose={() => setPaywallReportType(null)}
        onChoosePlan={(pid) => {
          setPaywallReportType(null);
          void startWorkerPayuCheckout(pid);
        }}
      />

      {nameModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#050A1F]/85 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveNameAndDownloadPdf}
            className="w-full max-w-md rounded-[20px] border border-[#FFD700]/45 bg-[#0B1226]/95 p-6 space-y-4 shadow-[0_0_60px_rgba(212,175,55,0.24)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#FFD700]">
                  {t.billing.namePopupTitle}
                </h2>
                <p className="text-xs sm:text-sm text-[#F5F2EB]/75 mt-1 leading-relaxed">
                  {t.billing.namePopupDesc}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNameModalOpen(false)}
                aria-label={t.billing.closeBtn}
                className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#F5F2EB]/70 hover:text-[#F5F2EB] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-medium text-[#F5F2EB]/75 block mb-1.5">
                {t.billing.nameInputLabel}
              </label>
              <input
                type="text"
                autoFocus
                value={nameDraft}
                onChange={(e) => {
                  setNameDraft(e.target.value);
                  setNameModalError(null);
                }}
                placeholder={t.billing.nameInputPlaceholder}
                className="w-full h-11 px-3.5 rounded-xl bg-[#080E21]/90 border border-[#FFD700]/35 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#FFD700]"
              />
            </div>

            {nameModalError && (
              <div className="rounded-xl border border-rose-500/45 bg-rose-500/12 px-3.5 py-2 text-xs text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{nameModalError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setNameModalOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/15 text-xs font-semibold text-[#F5F2EB]/75 hover:text-[#F5F2EB] cursor-pointer"
              >
                {t.billing.closeBtn}
              </button>
              <button
                type="submit"
                disabled={savingNameForPdf}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer shadow-[0_0_24px_rgba(255,215,0,0.3)] hover:brightness-110 disabled:opacity-60"
              >
                {savingNameForPdf ? (
                  <span className="w-4 h-4 border-2 border-[#050505] border-t-transparent rounded-full animate-spin" />
                ) : (
                  <FileDown className="w-4 h-4" />
                )}
                <span>{t.billing.saveAndDownloadBtn}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ====================================================================
          "APNA EMAIL LIKHO" POPUP MODAL (WHEN NO EMAIL IS SAVED)
      ==================================================================== */}
      {emailModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#050A1F]/85 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitEmailModal}
            className="w-full max-w-md rounded-[20px] border border-[#FFD700]/45 bg-[#0B1226]/95 p-6 space-y-4 shadow-[0_0_60px_rgba(212,175,55,0.24)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#FFD700]">
                  Apna email likho
                </h2>
                <p className="text-xs sm:text-sm text-[#F5F2EB]/75 mt-1 leading-relaxed">
                  Mera Aaj Ka Decode apne email par paane ke liye apna email darj karein.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#F5F2EB]/70 hover:text-[#F5F2EB] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-medium text-[#F5F2EB]/75 block mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                autoFocus
                value={emailInputDraft}
                onChange={(e) => {
                  setEmailInputDraft(e.target.value);
                  setEmailInputError(null);
                }}
                placeholder="apna@gmail.com"
                className="w-full h-11 px-3.5 rounded-xl bg-[#080E21]/90 border border-[#FFD700]/35 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#FFD700]"
              />
            </div>

            {emailInputError && (
              <div className="rounded-xl border border-rose-500/45 bg-rose-500/12 px-3.5 py-2 text-xs text-rose-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{emailInputError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setEmailModalOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/15 text-xs font-semibold text-[#F5F2EB]/75 hover:text-[#F5F2EB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-6 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer shadow-[0_0_24px_rgba(255,215,0,0.3)] hover:brightness-110"
              >
                <Mail className="w-4 h-4" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ====================================================================
          SHARE FALLBACK POPUP (WHEN navigator.share NOT SUPPORTED)
      ==================================================================== */}
      {shareModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#050A1F]/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShareModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[20px] border border-[#FFD700]/45 bg-[#0B1226]/95 p-6 space-y-4 shadow-[0_0_60px_rgba(212,175,55,0.24)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-[#FFD700] flex items-center gap-2">
                <Share2 className="w-5 h-5" />
                <span>Share karo</span>
              </h2>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                aria-label="Close"
                className="w-9 h-9 rounded-full border border-white/15 flex items-center justify-center text-[#F5F2EB]/70 hover:text-[#F5F2EB] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleShareWhatsappClick}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#25D366] text-[#050505] text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 transition-all cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp par bhejo</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShareCopyClick()}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-[#D4AF37]/45 bg-[#D4AF37]/10 text-[#FFD700] text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#D4AF37]/20 transition-colors cursor-pointer"
              >
                {shareCopiedFlash ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{shareCopiedFlash ? 'Link copy ho gaya' : 'Link Copy karo'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-white/15 text-xs font-semibold text-[#F5F2EB]/75 hover:text-[#F5F2EB] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          FRIENDLY SHARE FAILURE TOAST
      ==================================================================== */}
      {shareErrorMsg && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] px-4 py-3 rounded-2xl border border-rose-500/55 bg-[#07131D]/95 text-rose-200 text-sm sm:text-base font-semibold shadow-[0_0_40px_rgba(244,63,94,0.35)] flex items-center justify-center gap-2.5 backdrop-blur-xl animate-fade-in text-center"
        >
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-400" />
          <span>{shareErrorMsg}</span>
        </div>
      )}

      {/* ====================================================================
          FRIENDLY EMAIL SUCCESS TOAST
      ==================================================================== */}
      {emailSuccessToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] px-4 py-3 rounded-2xl border border-[#25D366]/55 bg-[#07131D]/95 text-[#25D366] text-sm sm:text-base font-semibold shadow-[0_0_40px_rgba(37,211,102,0.4)] flex items-center justify-center gap-2.5 backdrop-blur-xl animate-fade-in text-center"
        >
          <Check className="w-5 h-5 shrink-0 text-[#25D366]" />
          <span>Email app khul gaya hai, Send dabao</span>
        </div>
      )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <NakshatraLiveApp />
    </AppErrorBoundary>
  );
}
