import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { registerWithEmail, resetPassword, signInWithEmail, signInWithGoogle } from '../lib/firebase.ts';
import { BOARD_ASSETS } from '../lib/templates.ts';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthPage() {
  const { t, firebaseUser, refreshProfile, toast } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [mode, setMode] = useState<AuthMode>(params.get('mode') === 'register' ? 'register' : 'login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (firebaseUser) {
      navigate('/dashboard', { replace: true });
    }
  }, [firebaseUser, navigate]);

  const formatAuthError = (err: unknown): string => {
    const firebaseErr = err as { code?: string; message?: string };
    const code = firebaseErr?.code || '';
    const rawMessage = firebaseErr?.message || '';
    if (code && rawMessage && !rawMessage.includes(code)) {
      return `${rawMessage} (${code})`;
    }
    return rawMessage || code || 'Authentication failed. Please try again.';
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError('');
    setInfo('');
  };

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await signInWithGoogle();
      await refreshProfile();
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email.trim(), password);
        await refreshProfile();
        navigate('/dashboard', { replace: true });
      } else if (mode === 'register') {
        if (!fullName.trim()) {
          setError('Please enter your full name.');
          setLoading(false);
          return;
        }
        await registerWithEmail(email.trim(), password, fullName.trim());
        await refreshProfile();
        toast('Welcome to DREAVIQUE!', 'success');
        navigate('/dashboard', { replace: true });
      } else {
        await resetPassword(email.trim());
        setInfo(t('auth.resetSent'));
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#FAF9F6] dark:bg-[#141215]">
      {/* Left visual panel */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-[#292524]">
        <img
          src={BOARD_ASSETS.selfLove}
          alt="Journal and lavender tea in calm morning sunlight"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
        <div className="relative z-10 p-12 flex flex-col justify-between text-white">
          <Link to="/" className="font-display text-lg font-bold tracking-tight">
            DREAVIQUE
          </Link>
          <div className="max-w-md">
            <p className="font-serif-editorial text-3xl leading-snug mb-4">
              “A dream written down with a date becomes a goal. A goal broken into steps becomes a plan.”
            </p>
            <p className="text-sm text-white/80">
              Private vision boards, milestone timelines, reminders, and progress analytics.
            </p>
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-[#292524] dark:hover:text-white mb-8"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            DREAVIQUE
          </Link>

          <h1 className="font-display text-2xl font-semibold text-[#292524] dark:text-[#F5F2EB] mb-2">
            {mode === 'login'
              ? t('auth.welcomeBack')
              : mode === 'register'
                ? t('auth.createAccount')
                : t('auth.resetTitle')}
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mb-6">
            Sign in to save your vision boards, goals, and reminders securely.
          </p>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/60 dark:border-red-800 px-4 py-3 text-sm text-red-800 dark:text-red-200">
              {error}
            </div>
          )}
          {info && (
            <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 dark:border-emerald-800 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
              {info}
            </div>
          )}

          {mode !== 'reset' && (
            <>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGoogle()}
                className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm font-medium text-[#292524] dark:text-[#F5F2EB] hover:bg-stone-50 dark:hover:bg-[#292530] transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                {t('auth.googleBtn')}
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
                <span className="h-px flex-1 bg-stone-200 dark:bg-stone-800" />
                <span>or</span>
                <span className="h-px flex-1 bg-stone-200 dark:bg-stone-800" />
              </div>
            </>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1.5">
                  {t('auth.fullName')}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1.5">
                {t('auth.email')}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1.5">
                  {t('auth.password')}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-medium hover:bg-[#5B21B6] transition-colors disabled:opacity-60"
            >
              {loading
                ? t('common.loading')
                : mode === 'login'
                  ? t('auth.signInBtn')
                  : mode === 'register'
                    ? t('auth.registerBtn')
                    : t('auth.sendReset')}
            </button>
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
            {mode === 'login' && (
              <>
                <button type="button" onClick={() => switchMode('register')} className="hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  {t('auth.switchRegister')}
                </button>
                <button type="button" onClick={() => switchMode('reset')} className="hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                  {t('auth.forgotLink')}
                </button>
              </>
            )}
            {mode === 'register' && (
              <button type="button" onClick={() => switchMode('login')} className="hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                {t('auth.switchLogin')}
              </button>
            )}
            {mode === 'reset' && (
              <button type="button" onClick={() => switchMode('login')} className="hover:text-[#6D28D9] dark:hover:text-[#A78BFA]">
                {t('auth.backToLogin')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
