import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { ArrowRight, KeyRound, Mail, Moon, Sparkles } from 'lucide-react';
import { auth, FIREBASE_PROJECT_ID, googleProvider } from '../firebase';
import { TRANSLATIONS } from '../i18n';
import type { LanguageMode } from '../nakshatraData';

interface AuthGateProps {
  initialError?: string | null;
  language?: LanguageMode;
}

export function AuthGate({ initialError, language = 'English' }: AuthGateProps) {
  const t = TRANSLATIONS[language].auth;
  const [mode, setMode] = useState<'options' | 'email-signin' | 'email-signup' | 'forgot'>('options');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError ?? null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user') return t.errPopupClosed;
    if (code === 'auth/operation-not-allowed') return `${t.errOpNotAllowed} (${FIREBASE_PROJECT_ID})`;
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return t.errInvalidCred;
    }
    if (code === 'auth/email-already-in-use') return t.errEmailInUse;
    if (code === 'auth/weak-password') return t.errWeakPass;
    if (code === 'auth/invalid-email') return t.errInvalidEmail;
    return err instanceof Error ? err.message : t.errGeneric;
  };

  const handleGoogleSignIn = async () => {
    if (!auth) {
      setErrorMsg(t.errGeneric);
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth) {
      setErrorMsg(t.errGeneric);
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      if (mode === 'forgot') {
        await sendPasswordResetEmail(auth, email.trim());
        setInfoMsg(t.resetSentInfo);
        setMode('email-signin');
      } else if (mode === 'email-signup') {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) });
        }
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-transparent text-[#F5F2EB] flex items-center justify-center p-4 sm:p-6 relative z-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Celestial Brand Showcase */}
        <div className="lg:col-span-6 text-center lg:text-left space-y-5">
          <div className="inline-flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-[radial-gradient(circle_at_35%_35%,#FFD700,#D4AF37_65%,#7A5C12)] shadow-[0_0_24px_rgba(255,215,0,0.6)] flex items-center justify-center">
              <Moon className="w-5 h-5 text-[#050505] fill-[#050505]" />
            </span>
            <span className="font-display text-3xl font-bold tracking-wide text-[#FFD700]">
              NakshatraLive
            </span>
          </div>

          <div className="relative mx-auto lg:mx-0 w-44 h-44 sm:w-52 sm:h-52 rounded-full overflow-hidden border border-[#FFD700]/50 shadow-[0_0_70px_rgba(255,215,0,0.42)]">
            <img
              src="/src/assets/images/golden_lunar_surface_1797062786992.jpg"
              alt="NakshatraLive Golden Moon"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover scale-105 animate-slow-counter-orbit"
            />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(255,215,0,0.22),transparent_60%,rgba(5,5,5,0.55)_100%)]" />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono-tech text-[#00E5FF]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t.tagline}</span>
            </div>
            <h1 className="font-display text-4xl sm:text-5xl font-bold leading-tight text-[#F5F2EB]">
              {t.heroTitlePrefix}{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#D4AF37] via-[#FFD700] to-[#FFF2B2]">
                {t.heroTitleAccent}
              </span>
            </h1>
            <p className="text-sm sm:text-base text-[#F5F2EB]/70 max-w-md mx-auto lg:mx-0 leading-relaxed">
              {t.heroDesc}
            </p>
          </div>
        </div>

        {/* Right Luxury Glassmorphism Auth Card */}
        <div className="lg:col-span-6 rounded-[20px] border border-[#D4AF37]/35 bg-[#0B1226]/85 backdrop-blur-xl p-6 sm:p-8 shadow-[0_0_60px_rgba(212,175,55,0.14)] space-y-5">
          <div>
            <span className="font-mono-tech text-xs text-[#00E5FF]">{t.secureAccess}</span>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#FFD700] mt-1">
              {mode === 'options' && t.chooseAccount}
              {mode === 'email-signin' && t.emailSignInTitle}
              {mode === 'email-signup' && t.createAccountTitle}
              {mode === 'forgot' && t.resetPasswordTitle}
            </h2>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-3.5 text-xs text-amber-200 leading-relaxed">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl border border-[#00E5FF]/35 bg-[#00E5FF]/10 p-3.5 text-xs text-[#00E5FF] leading-relaxed">
              {infoMsg}
            </div>
          )}

          {mode === 'options' ? (
            <div className="space-y-3.5">
              {/* 1. Continue with Google */}
              <button
                onClick={handleGoogleSignIn}
                disabled={busy}
                className="w-full min-h-[52px] px-5 py-3.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm sm:text-base font-bold flex items-center justify-between hover:brightness-110 transition-all cursor-pointer disabled:opacity-60 shadow-[0_0_28px_rgba(212,175,55,0.3)]"
              >
                <span className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#050505] text-[#FFD700] font-bold text-xs flex items-center justify-center">
                    G
                  </span>
                  <span>{t.continueGoogle}</span>
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {/* 2. Continue with Email */}
              <button
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setMode('email-signin');
                }}
                disabled={busy}
                className="w-full min-h-[52px] px-5 py-3.5 rounded-xl border border-[#D4AF37]/40 bg-[#080E21]/90 text-[#F5F2EB] text-sm sm:text-base font-semibold flex items-center justify-between hover:border-[#FFD700] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3">
                  <Mail className="w-5 h-5 text-[#FFD700]" />
                  <span>{t.continueEmail}</span>
                </span>
                <ArrowRight className="w-4 h-4 text-[#FFD700]" />
              </button>

              <p className="text-xs text-[#F5F2EB]/55 leading-relaxed pt-1">{t.syncNote}</p>
            </div>
          ) : (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {mode === 'email-signup' && (
                <div>
                  <label className="text-xs font-medium text-[#F5F2EB]/75 block mb-1.5">
                    {t.yourName}
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t.namePlaceholder}
                    className="w-full h-12 px-4 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-[#F5F2EB]/75 block mb-1.5">
                  {t.emailAddress}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full h-12 px-4 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-medium text-[#F5F2EB]/75">{t.password}</label>
                    {mode === 'email-signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMsg(null);
                          setInfoMsg(null);
                          setMode('forgot');
                        }}
                        className="text-xs text-[#00E5FF] hover:underline cursor-pointer"
                      >
                        {t.forgotPassword}
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    className="w-full h-12 px-4 rounded-xl bg-[#080E21]/90 border border-white/15 text-sm text-[#F5F2EB] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-[#050505] text-sm font-bold flex items-center justify-center gap-2 hover:brightness-110 transition-all cursor-pointer disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                <span>
                  {busy
                    ? t.pleaseWait
                    : mode === 'forgot'
                    ? t.sendResetLink
                    : mode === 'email-signup'
                    ? t.createAccountBtn
                    : t.signInBtn}
                </span>
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-[#F5F2EB]/70">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setMode('options');
                  }}
                  className="hover:text-[#FFD700] cursor-pointer"
                >
                  {t.backToOptions}
                </button>
                {mode === 'email-signin' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setMode('email-signup');
                    }}
                    className="text-[#FFD700] font-semibold hover:underline cursor-pointer"
                  >
                    {t.newUserPrompt}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setMode('email-signin');
                    }}
                    className="text-[#FFD700] font-semibold hover:underline cursor-pointer"
                  >
                    {t.existingUserPrompt}
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
