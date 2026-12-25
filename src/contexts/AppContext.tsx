import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, logOut } from '../lib/firebase.ts';
import { translate } from '../i18n/translations.ts';
import type { LanguageCode, UserProfile } from '../types.ts';

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface AppContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  authLoading: boolean;
  emailConfigured: boolean;
  language: LanguageCode;
  theme: 'light' | 'dark';
  setLanguage: (lang: LanguageCode) => Promise<void>;
  setTheme: (theme: 'light' | 'dark') => Promise<void>;
  refreshProfile: () => Promise<void>;
  signOutUser: () => Promise<void>;
  t: (key: string) => string;
  toast: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [emailConfigured, setEmailConfigured] = useState(false);
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem('dreavique_lang');
    return saved === 'te' || saved === 'hi' || saved === 'ta' ? saved : 'en';
  });
  const [theme, setThemeState] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('dreavique_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  // Sync theme to document root
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('dreavique_theme', theme);
  }, [theme]);

  // Sync language attribute to document root
  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem('dreavique_lang', language);
  }, [language]);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const res = await authFetch('/api/me');
      if (!res.ok) return;
      const data = await res.json();
      if (data.user) {
        setProfile(data.user);
        setEmailConfigured(Boolean(data.emailConfigured));
        const lang = data.user.preferredLanguage as LanguageCode;
        if (lang === 'en' || lang === 'te' || lang === 'hi' || lang === 'ta') {
          setLanguageState(lang);
        }
        if (data.user.themePreference === 'dark' || data.user.themePreference === 'light') {
          setThemeState(data.user.themePreference);
        }
      }
    } catch (err) {
      console.error('Failed to sync profile:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await refreshProfile();
      } else {
        setProfile(null);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, [refreshProfile]);

  const setLanguage = useCallback(async (lang: LanguageCode) => {
    setLanguageState(lang);
    if (auth.currentUser) {
      try {
        const res = await authFetch('/api/me', {
          method: 'PATCH',
          body: JSON.stringify({ preferredLanguage: lang }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.user) setProfile(data.user);
        }
      } catch (err) {
        console.error('Language preference sync failed:', err);
      }
    }
  }, []);

  const setTheme = useCallback(async (nextTheme: 'light' | 'dark') => {
    setThemeState(nextTheme);
    if (auth.currentUser) {
      try {
        const res = await authFetch('/api/me', {
          method: 'PATCH',
          body: JSON.stringify({ themePreference: nextTheme }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.user) setProfile(data.user);
        }
      } catch (err) {
        console.error('Theme preference sync failed:', err);
      }
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await logOut();
    setProfile(null);
  }, []);

  const t = useCallback((key: string) => translate(language, key), [language]);

  return (
    <AppContext.Provider
      value={{
        firebaseUser,
        profile,
        authLoading,
        emailConfigured,
        language,
        theme,
        setLanguage,
        setTheme,
        refreshProfile,
        signOutUser,
        t,
        toast,
      }}
    >
      {children}
      {/* Toast container */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm no-print pointer-events-none">
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto rounded-lg px-4 py-3 text-sm font-medium shadow-lg border transition-all ${
              item.tone === 'error'
                ? 'bg-red-50 text-red-900 border-red-200 dark:bg-red-950 dark:text-red-100 dark:border-red-800'
                : item.tone === 'success'
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-100 dark:border-emerald-800'
                  : 'bg-white text-[#292524] border-stone-200 dark:bg-[#232028] dark:text-[#F5F2EB] dark:border-stone-700'
            }`}
          >
            {item.message}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
