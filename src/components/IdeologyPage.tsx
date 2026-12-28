import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  BookmarkCheck,
  Check,
  Clock,
  Compass,
  Cpu,
  Database,
  Heart,
  MessageCircle,
  Moon,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  fetchIdeologyArticleFromFirestore,
  loadUserIdeologyInteractions,
  saveUserIdeologyInteraction,
  seed52IdeologyArticlesToFirestore,
  type IdeologySavedRecord,
} from '../firebase';
import {
  buildIdeologyArticle,
  buildPersonalNakshatraConnection,
  countArticleWords,
  FEATURED_TOPICS,
  getAll52IdeologyArticles,
  getFeaturedTopicLatestArticle,
  getIdeologyDocId,
  getIdeologyWeekInfo,
  isArticleNewThisWeek,
  type IdeologyArticle,
  type IdeologyTopic,
} from '../ideologyEngine';
import { TRANSLATIONS } from '../i18n';
import type { LanguageMode, NakshatraInfo, TaraInfo } from '../nakshatraData';
import { PremiumAudioHeroCard } from './PremiumAudioHeroCard';

interface IdeologyPageProps {
  language: LanguageMode;
  now: Date;
  userReady: boolean;
  janmaNakshatra: NakshatraInfo;
  todayTara: TaraInfo;
  firebaseUid: string | null;
  firebaseEmail: string | null;
  onOpenOnboarding: () => void;
}

const LOCAL_INTERACTIONS_KEY = 'nakshatralive_ideology_interactions_v1';

interface LocalInteractionMap {
  [articleId: string]: {
    liked: boolean;
    saved: boolean;
    weekNumber: number;
    topic: string;
    title: string;
  };
}

function readLocalInteractions(scopeKey: string): LocalInteractionMap {
  try {
    const raw = localStorage.getItem(`${LOCAL_INTERACTIONS_KEY}_${scopeKey}`);
    if (raw) return JSON.parse(raw) as LocalInteractionMap;
  } catch {
    // ignore storage errors
  }
  return {};
}

function writeLocalInteractions(scopeKey: string, map: LocalInteractionMap): void {
  try {
    localStorage.setItem(`${LOCAL_INTERACTIONS_KEY}_${scopeKey}`, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function IdeologyPage({
  language,
  now,
  userReady,
  janmaNakshatra,
  todayTara,
  firebaseUid,
  firebaseEmail,
  onOpenOnboarding,
}: IdeologyPageProps) {
  const t = TRANSLATIONS[language];
  const weekInfo = useMemo(() => getIdeologyWeekInfo(now), [now]);
  const scopeKey = firebaseUid || 'guest';

  const [subMode, setSubMode] = useState<'reader' | 'saved' | 'queue'>('reader');
  const [selectedWeek, setSelectedWeek] = useState<number>(weekInfo.weekNumber);
  const [firestoreArticle, setFirestoreArticle] = useState<IdeologyArticle | null>(null);
  const [loadingArticle, setLoadingArticle] = useState<boolean>(false);
  const [interactions, setInteractions] = useState<LocalInteractionMap>(() =>
    readLocalInteractions(scopeKey)
  );
  const [copiedArticleToast, setCopiedArticleToast] = useState<boolean>(false);
  const [alertStatusMsg, setAlertStatusMsg] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () =>
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported'
  );
  const [syncingQueue, setSyncingQueue] = useState<boolean>(false);
  const [queueSyncMsg, setQueueSyncMsg] = useState<string | null>(null);

  const readerRef = useRef<HTMLDivElement | null>(null);
  const isAdminUser = firebaseEmail?.toLowerCase() === 'lensifyglass@gmail.com';

  // Keep local state synchronized when account or guest scope changes
  useEffect(() => {
    setInteractions(readLocalInteractions(scopeKey));
    if (!firebaseUid) return;

    let cancelled = false;
    loadUserIdeologyInteractions(firebaseUid)
      .then((records: IdeologySavedRecord[]) => {
        if (cancelled) return;
        if (records.length === 0) return;
        setInteractions((prev) => {
          const merged: LocalInteractionMap = { ...prev };
          for (const rec of records) {
            merged[rec.articleId] = {
              liked: Boolean(rec.liked),
              saved: Boolean(rec.saved),
              weekNumber: rec.weekNumber,
              topic: rec.topic,
              title: rec.title,
            };
          }
          writeLocalInteractions(scopeKey, merged);
          return merged;
        });
      })
      .catch(() => {
        // local state preserved gracefully
      });

    return () => {
      cancelled = true;
    };
  }, [firebaseUid, scopeKey]);

  // Auto-update active week when Monday 7:00 AM IST rolls over
  useEffect(() => {
    setSelectedWeek((prev) => (prev < 1 || prev > 52 ? weekInfo.weekNumber : prev));
  }, [weekInfo.weekNumber]);

  // Fetch active week's article from Firestore `ideology_articles` (if available) with local formula fallback
  useEffect(() => {
    if (selectedWeek < 1 || selectedWeek > 52 || selectedWeek > weekInfo.weekNumber) {
      setFirestoreArticle(null);
      setLoadingArticle(false);
      return;
    }

    const docId = getIdeologyDocId(selectedWeek, language);
    if (!firebaseUid) {
      setFirestoreArticle(null);
      return;
    }

    let cancelled = false;
    setLoadingArticle(true);
    fetchIdeologyArticleFromFirestore(docId)
      .then((docArticle) => {
        if (cancelled) return;
        setFirestoreArticle(docArticle);
        setLoadingArticle(false);
      })
      .catch(() => {
        if (cancelled) return;
        setFirestoreArticle(null);
        setLoadingArticle(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedWeek, language, firebaseUid, weekInfo.weekNumber]);

  // Resolved article: if selectedWeek is unreleased (> current week) or invalid -> null ("Coming Soon")
  const activeArticle: IdeologyArticle | null = useMemo(() => {
    if (selectedWeek < 1 || selectedWeek > 52) return null;
    if (selectedWeek > weekInfo.weekNumber) return null;
    if (firestoreArticle && firestoreArticle.language === language) {
      return firestoreArticle;
    }
    return buildIdeologyArticle(selectedWeek, language, now);
  }, [selectedWeek, weekInfo.weekNumber, firestoreArticle, language, now]);

  // 3 Featured Topic Cards in exact order:
  // 1) Moon is RAM, 2) 27 Nakshatra - Your Life Firmware, 3) Why We Never Scare You
  const featuredCards = useMemo(() => {
    const meta: Record<
      IdeologyTopic,
      {
        title: string;
        desc: string;
        Icon: React.ComponentType<{ className?: string }>;
      }
    > = {
      'Moon is RAM': {
        title: t.ideology.topicMoonTitle,
        desc: t.ideology.topicMoonDesc,
        Icon: Cpu,
      },
      '27 Nakshatra - Your Life Firmware': {
        title: t.ideology.topicFirmwareTitle,
        desc: t.ideology.topicFirmwareDesc,
        Icon: Compass,
      },
      'Why We Never Scare You': {
        title: t.ideology.topicScareTitle,
        desc: t.ideology.topicScareDesc,
        Icon: ShieldCheck,
      },
    };

    return FEATURED_TOPICS.map((topic) => {
      const latestForTopic = getFeaturedTopicLatestArticle(topic, language, now);
      const isNewThisWeek = isArticleNewThisWeek(latestForTopic.publishDate, now);
      return {
        topic,
        ...meta[topic],
        article: latestForTopic,
        isNewThisWeek,
      };
    });
  }, [language, now, t.ideology]);

  const all52ForLang = useMemo(
    () => getAll52IdeologyArticles(language, now),
    [language, now]
  );

  const savedArticlesList = useMemo(() => {
    const savedIds = Object.entries(interactions)
      .filter(([, val]) => val.saved)
      .map(([id, val]) => ({ id, weekNumber: val.weekNumber }));
    const results: IdeologyArticle[] = [];
    for (const item of savedIds) {
      const art = buildIdeologyArticle(item.weekNumber, language, now);
      if (art) results.push(art);
    }
    return results.sort((a, b) => a.weekNumber - b.weekNumber);
  }, [interactions, language, now]);

  const handleOpenTopicCard = (weekNum: number) => {
    setSelectedWeek(weekNum);
    setSubMode('reader');
    window.setTimeout(() => {
      readerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const toggleLikeOrSave = async (
    article: IdeologyArticle,
    field: 'liked' | 'saved'
  ) => {
    const prev = interactions[article.id] || {
      liked: false,
      saved: false,
      weekNumber: article.weekNumber,
      topic: article.topic,
      title: article.title,
    };
    const nextEntry = {
      ...prev,
      weekNumber: article.weekNumber,
      topic: article.topic,
      title: article.title,
      [field]: !prev[field],
    };

    const nextMap: LocalInteractionMap = {
      ...interactions,
      [article.id]: nextEntry,
    };
    setInteractions(nextMap);
    writeLocalInteractions(scopeKey, nextMap);

    if (firebaseUid) {
      try {
        await saveUserIdeologyInteraction(firebaseUid, {
          articleId: article.id,
          weekNumber: article.weekNumber,
          topic: article.topic,
          title: article.title,
          liked: nextEntry.liked,
          saved: nextEntry.saved,
        });
      } catch {
        // Local storage already preserved cleanly
      }
    }
  };

  const handleShareArticle = async (article: IdeologyArticle) => {
    const url = 'https://nakshatralive.com';
    const text = `${article.title} — ${article.topic}\n\n${article.preview}\n\nNakshatraLive Ideology: We guide, we never scare.\n${url}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: article.title, text, url });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
    setCopiedArticleToast(true);
    window.setTimeout(() => setCopiedArticleToast(false), 2200);
  };

  const handleEnableMondayAlert = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      const currentArt = buildIdeologyArticle(weekInfo.weekNumber, language, now);
      if (currentArt) {
        new Notification('NakshatraLive', {
          body: `New Ideology Article: ${currentArt.title} - Padhna mat bhoolna`,
        });
      }
      setAlertStatusMsg(t.ideology.alertEnabledBadge);
    } else {
      setAlertStatusMsg(t.ideology.alertBlockedMsg);
    }
  };

  const handleSyncAll52ToFirestore = async () => {
    if (!firebaseUid || !isAdminUser || syncingQueue) return;
    setSyncingQueue(true);
    setQueueSyncMsg(null);
    try {
      const allDocs = [
        ...getAll52IdeologyArticles('English', now),
        ...getAll52IdeologyArticles('Hindi', now),
        ...getAll52IdeologyArticles('Hinglish', now),
      ];
      await seed52IdeologyArticlesToFirestore(allDocs);
      setQueueSyncMsg(t.ideology.queueSyncedMsg);
    } catch {
      setQueueSyncMsg(null);
    } finally {
      setSyncingQueue(false);
    }
  };

  const activeInteraction = activeArticle
    ? interactions[activeArticle.id] || { liked: false, saved: false }
    : { liked: false, saved: false };

  return (
    <section className="space-y-8 pb-6">
      <div className="space-y-4">
        <div className="text-center space-y-1">
          <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#FFD700] leading-tight drop-shadow-[0_2px_18px_rgba(255,215,0,0.3)]">
            जानें आपका नक्षत्र क्या है
          </h1>
          <p className="text-sm sm:text-base font-medium text-[#F5F2EB]/85">
            सुनें, समझें और अपने नक्षत्र से जुड़ें
          </p>
        </div>
        <div className="w-full rounded-[28px] border-4 border-[#D4AF37] bg-[#050A1F] shadow-[0_0_40px_rgba(212,175,55,0.35)]">
          <PremiumAudioHeroCard />
        </div>
      </div>

      {/* Featured article cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
        {featuredCards.map(({ topic, title, desc, Icon, article, isNewThisWeek }) => {
          const isCurrentlyOpen =
            subMode === 'reader' &&
            activeArticle?.topic === topic &&
            activeArticle?.weekNumber === article.weekNumber;

          return (
            <article
              key={topic}
              className="relative rounded-[20px] bg-[#0B1226]/95 border-2 border-[#D4AF37]/60 p-6 text-[#F5F2EB] flex flex-col justify-between shadow-[0_14px_38px_rgba(212,175,55,0.12)] transition-transform duration-200 hover:-translate-y-1"
            >
              {/* Auto-Rotating Top-Right Gold-Red Glossy Badge */}
              {isNewThisWeek && (
                <span style={{ fontSize: '10px' }} className="absolute -top-3 right-4 inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#D4AF37] text-white font-extrabold tracking-wider uppercase border border-[#FFD700] shadow-[0_6px_16px_rgba(220,38,38,0.45)] whitespace-nowrap">
                  {t.ideology.newThisWeekBadge}
                </span>
              )}

              <div className="space-y-3.5 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/65 text-[#FFD700] flex items-center justify-center shrink-0">
                    <Icon className="w-6 h-6" />
                  </div>
                  <span style={{ fontSize: '11px' }} className="font-mono-tech text-[#F5F2EB]/60">
                    {t.ideology.weekLabelPrefix} {article.weekNumber} · {article.readTime}
                  </span>
                </div>

                <h2 className="font-display text-2xl font-bold text-[#FFD700] leading-snug">
                  {title}
                </h2>

                <p className="text-sm text-[#F5F2EB]/75 leading-relaxed line-clamp-2">
                  {desc}
                </p>
              </div>

              <div className="pt-5 mt-4 border-t border-[#D4AF37]/25 flex items-center justify-between gap-3">
                <span style={{ fontSize: '11px' }} className="font-mono-tech text-[#F5F2EB]/60">
                  {article.publishDate}
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenTopicCard(article.weekNumber)}
                  className={`min-h-[44px] px-6 py-2.5 rounded-xl text-sm font-bold transition-all cursor-pointer whitespace-nowrap shadow-[0_6px_18px_rgba(212,175,55,0.3)] ${
                    isCurrentlyOpen
                      ? 'bg-[#0A1230] text-[#FFD700] border border-[#D4AF37]'
                      : 'bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] hover:brightness-105'
                  }`}
                >
                  {isCurrentlyOpen ? t.ideology.readingBtn : t.ideology.readBtn}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Mode Switcher Bar + Monday 7 AM Alert Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0B1226]/90 border border-[#D4AF37]/30 backdrop-blur-xl">
          {(
            [
              ['reader', t.ideology.tabThisWeek],
              ['saved', `${t.ideology.tabSaved} (${savedArticlesList.length})`],
              ['queue', t.ideology.tabArchive],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubMode(id)}
              className={`min-h-[40px] px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                subMode === id
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505]'
                  : 'text-[#F5F2EB]/75 hover:text-[#FFD700]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleEnableMondayAlert}
            className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#D4AF37]/45 bg-[#0B1226]/90 text-xs font-semibold text-[#FFD700] hover:bg-[#D4AF37]/15 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>
              {notifPermission === 'granted'
                ? t.ideology.alertEnabledBadge
                : t.ideology.enableAlertBtn}
            </span>
          </button>

          {isAdminUser && (
            <button
              type="button"
              onClick={handleSyncAll52ToFirestore}
              disabled={syncingQueue}
              className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#00E5FF]/45 bg-[#00E5FF]/10 text-xs font-semibold text-[#00E5FF] hover:bg-[#00E5FF]/20 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              <Database className="w-3.5 h-3.5" />
              <span>
                {syncingQueue ? t.ideology.syncingQueueBtn : t.ideology.syncQueueBtn}
              </span>
            </button>
          )}
        </div>
      </div>

      {(alertStatusMsg || queueSyncMsg) && (
        <div className="rounded-xl border border-[#00E5FF]/35 bg-[#0B1226]/90 px-4 py-2.5 text-xs text-[#00E5FF] flex items-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{queueSyncMsg || alertStatusMsg}</span>
        </div>
      )}

      {/* ====================================================================
          SUB-VIEW 1: WEEKLY ARTICLE READER (OR "COMING SOON" EMPTY FALLBACK)
      ==================================================================== */}
      {subMode === 'reader' && (
        <div ref={readerRef}>
          {loadingArticle ? (
            <div className="rounded-[20px] bg-[#0B1226]/95 border-2 border-[#D4AF37]/60 p-10 text-center space-y-3 shadow-[0_14px_40px_rgba(212,175,55,0.18)]">
              <div className="w-10 h-10 mx-auto rounded-full border-2 border-[#D4AF37]/30 border-t-[#D4AF37] animate-spin" />
              <p className="text-sm font-semibold text-[#F5F2EB]">{t.misc.calculating}</p>
            </div>
          ) : !activeArticle ? (
            <div className="rounded-[20px] bg-[#0B1226]/95 border-2 border-[#D4AF37]/60 p-8 sm:p-10 text-center space-y-4 shadow-[0_14px_40px_rgba(212,175,55,0.2)]">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37] text-[#FFD700] flex items-center justify-center">
                <Clock className="w-6 h-6" />
              </div>
              <h2 className="font-display text-3xl font-bold text-[#FFD700]">
                {t.ideology.comingSoonTitle}
              </h2>
              <p className="text-sm text-[#F5F2EB]/75 max-w-md mx-auto leading-relaxed">
                {t.ideology.comingSoonDesc}
              </p>
              <button
                type="button"
                onClick={() => setSelectedWeek(weekInfo.weekNumber)}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold cursor-pointer"
              >
                {t.ideology.checkCurrentWeekBtn}
              </button>
            </div>
          ) : (
            <article className="relative rounded-[20px] bg-[#0B1226]/95 border-2 border-[#D4AF37]/60 p-6 sm:p-9 text-[#F5F2EB] space-y-6 shadow-[0_16px_48px_rgba(212,175,55,0.18)]">
              {/* Top-Right Badge if published within current Monday-Sunday IST week */}
              {isArticleNewThisWeek(activeArticle.publishDate, now) && (
                <span style={{ fontSize: '10px' }} className="absolute -top-3 right-5 inline-flex items-center px-3 py-1 rounded-full bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#D4AF37] text-white font-extrabold tracking-wider uppercase border border-[#FFD700] shadow-[0_6px_16px_rgba(220,38,38,0.45)]">
                  {t.ideology.newThisWeekBadge}
                </span>
              )}

              {/* Article Metadata Header (Unboxed Clean Typography) */}
              <div className="space-y-3 border-b border-[#D4AF37]/30 pb-5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#F5F2EB]/70 font-medium">
                  <span className="font-bold text-[#FFD700]">{activeArticle.topic}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tech">
                    {t.ideology.weekLabelPrefix} {activeArticle.weekNumber}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tech">
                    {t.ideology.publishedLabel}: {activeArticle.publishDate}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeArticle.readTime}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tech">
                    {countArticleWords(activeArticle.content)} {t.ideology.wordsLabel}
                  </span>
                </div>

                <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#FFD700] leading-tight">
                  {activeArticle.title}
                </h2>
              </div>

              {/* Original 600–800 Word Pure-Language Article Body */}
              <div style={{ fontSize: '15.5px' }} className="space-y-4 leading-[1.8] text-[#F5F2EB]/90 max-w-3xl">
                {activeArticle.content.split('\n\n').map((para, pIdx, arr) => {
                  const isClosingSignOff = pIdx === arr.length - 1;
                  if (isClosingSignOff) {
                    return (
                      <p
                        key={pIdx}
                        className="pt-2 font-display text-xl sm:text-2xl font-bold text-[#FFD700]"
                      >
                        {para}
                      </p>
                    );
                  }
                  return <p key={pIdx}>{para}</p>;
                })}
              </div>

              {/* Personalized Janma Nakshatra Connection Line */}
              <div className="rounded-2xl border border-[#D4AF37]/60 bg-[#D4AF37]/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#D4AF37] text-[#050505] flex items-center justify-center shrink-0 mt-0.5">
                    <Moon className="w-4 h-4 fill-current" />
                  </div>
                  <p className="text-sm font-semibold text-[#F5F2EB] leading-relaxed">
                    {userReady
                      ? buildPersonalNakshatraConnection(
                          janmaNakshatra,
                          todayTara,
                          activeArticle.topic,
                          language
                        )
                      : t.ideology.connectionMissingBirth}
                  </p>
                </div>

                {!userReady && (
                  <button
                    type="button"
                    onClick={onOpenOnboarding}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-xs font-bold shrink-0 cursor-pointer"
                  >
                    {t.ideology.connectionCtaBtn}
                  </button>
                )}
              </div>

              {/* Working Action Bar: Like / Save / Share Link / WhatsApp */}
              <div className="pt-4 border-t border-[#D4AF37]/25 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => void toggleLikeOrSave(activeArticle, 'liked')}
                    className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                      activeInteraction.liked
                        ? 'bg-rose-500/15 border-rose-500 text-rose-200'
                        : 'bg-[#050A1F] border-[#D4AF37]/40 text-[#F5F2EB] hover:border-[#D4AF37]'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${
                        activeInteraction.liked ? 'fill-rose-600 text-rose-600' : ''
                      }`}
                    />
                    <span>
                      {activeInteraction.liked ? t.ideology.likedBtn : t.ideology.likeBtn}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void toggleLikeOrSave(activeArticle, 'saved')}
                    className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                      activeInteraction.saved
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#FFD700]'
                        : 'bg-[#050A1F] border-[#D4AF37]/40 text-[#F5F2EB] hover:border-[#D4AF37]'
                    }`}
                  >
                    {activeInteraction.saved ? (
                      <BookmarkCheck className="w-4 h-4 text-[#B7880E]" />
                    ) : (
                      <Bookmark className="w-4 h-4" />
                    )}
                    <span>
                      {activeInteraction.saved ? t.ideology.savedBtn : t.ideology.saveBtn}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShareArticle(activeArticle)}
                    className="min-h-[44px] px-4 py-2 rounded-xl border border-[#D4AF37]/40 bg-[#050A1F] text-[#F5F2EB] hover:border-[#D4AF37] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    {copiedArticleToast ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Share2 className="w-4 h-4" />
                    )}
                    <span>
                      {copiedArticleToast ? t.ideology.copiedLinkToast : t.ideology.shareBtn}
                    </span>
                  </button>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `${activeArticle.title}\n\n${activeArticle.preview}\n\nNakshatraLive Ideology: We guide, we never scare.\nhttps://nakshatralive.com`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#25D366] text-[#050505] text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:brightness-105"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>{t.ideology.shareWhatsappBtn}</span>
                  </a>
                </div>

                {selectedWeek !== weekInfo.weekNumber && (
                  <button
                    type="button"
                    onClick={() => setSelectedWeek(weekInfo.weekNumber)}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D4AF37] bg-[#D4AF37]/10 text-xs font-bold text-[#FFD700] cursor-pointer"
                  >
                    {t.ideology.closeReaderBtn}
                  </button>
                )}
              </div>
            </article>
          )}
        </div>
      )}

      {/* ====================================================================
          SUB-VIEW 2: PER-USER SAVED ARTICLES
      ==================================================================== */}
      {subMode === 'saved' && (
        <div className="space-y-4">
          {savedArticlesList.length === 0 ? (
            <div className="rounded-[20px] bg-[#0B1226]/95 border-2 border-[#D4AF37]/60 p-8 text-center space-y-3 shadow-[0_12px_32px_rgba(212,175,55,0.16)]">
              <Bookmark className="w-8 h-8 mx-auto text-[#FFD700]" />
              <h2 className="font-display text-2xl font-bold text-[#FFD700]">
                {t.ideology.savedEmptyTitle}
              </h2>
              <p className="text-sm text-[#F5F2EB]/75 max-w-md mx-auto">
                {t.ideology.savedEmptyDesc}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedWeek(weekInfo.weekNumber);
                  setSubMode('reader');
                }}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold cursor-pointer"
              >
                {t.ideology.checkCurrentWeekBtn}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {savedArticlesList.map((art) => (
                <article
                  key={art.id}
                  className="rounded-[20px] bg-[#0B1226]/95 border-2 border-[#D4AF37]/60 p-5 text-[#F5F2EB] flex flex-col justify-between gap-4 shadow-[0_10px_28px_rgba(212,175,55,0.16)]"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#F5F2EB]/60">
                      <span className="font-bold text-[#FFD700]">{art.topic}</span>
                      <span className="font-mono-tech">
                        {t.ideology.weekLabelPrefix} {art.weekNumber}
                      </span>
                    </div>
                    <h3 className="font-display text-xl font-bold text-[#FFD700]">{art.title}</h3>
                    <p className="text-sm text-[#F5F2EB]/75 line-clamp-2">{art.preview}</p>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#D4AF37]/25">
                    <button
                      type="button"
                      onClick={() => void toggleLikeOrSave(art, 'saved')}
                      className="text-xs font-semibold text-rose-300 hover:underline cursor-pointer"
                    >
                      {t.ideology.savedBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenTopicCard(art.weekNumber)}
                      className="min-h-[40px] px-5 py-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-xs font-bold cursor-pointer"
                    >
                      {t.ideology.readBtn}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          SUB-VIEW 3: 52-WEEK PRE-LOADED QUEUE
      ==================================================================== */}
      {subMode === 'queue' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {all52ForLang.map((art) => {
            const released = art.weekNumber <= weekInfo.weekNumber;
            const isCurrent = isArticleNewThisWeek(art.publishDate, now);
            return (
              <article
                key={art.id}
                className="relative rounded-[20px] bg-[#0B1226]/95 border-2 border-[#D4AF37]/60 p-5 text-[#F5F2EB] flex flex-col justify-between gap-3 shadow-[0_10px_28px_rgba(212,175,55,0.14)]"
              >
                {isCurrent && (
                  <span style={{ fontSize: '9px' }} className="absolute -top-2.5 right-3.5 px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#B91C1C] via-[#DC2626] to-[#D4AF37] text-white font-extrabold uppercase tracking-wider border border-[#FFD700]">
                    {t.ideology.newThisWeekBadge}
                  </span>
                )}
                <div className="space-y-1.5">
                  <div style={{ fontSize: '11px' }} className="flex items-center justify-between font-mono-tech text-[#F5F2EB]/60">
                    <span className="font-bold text-[#FFD700]">{art.topic}</span>
                    <span>
                      {t.ideology.weekLabelPrefix} {art.weekNumber}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#FFD700] leading-snug">
                    {released ? art.title : `${t.ideology.weekLabelPrefix} ${art.weekNumber}: ${t.ideology.comingSoonTitle}`}
                  </h3>
                  <p className="text-xs text-[#F5F2EB]/75 line-clamp-2">
                    {released ? art.preview : `${t.ideology.publishedLabel}: ${art.publishDate}`}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#D4AF37]/25">
                  <span style={{ fontSize: '11px' }} className="font-mono-tech text-[#F5F2EB]/60">
                    {art.publishDate}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenTopicCard(art.weekNumber)}
                    className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      released
                        ? 'bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505]'
                        : 'bg-[#050A1F] border border-[#D4AF37]/30 text-[#F5F2EB]/70'
                    }`}
                  >
                    {released ? t.ideology.readBtn : t.ideology.comingSoonTitle}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
