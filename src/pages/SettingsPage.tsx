import React, { useState, useEffect } from 'react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { LANGUAGE_OPTIONS } from '../i18n/translations.ts';
import type { LanguageCode } from '../types.ts';

export function SettingsPage() {
  const { t, profile, language, setLanguage, theme, setTheme, refreshProfile, toast, emailConfigured } = useApp();
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [emailRemindersEnabled, setEmailRemindersEnabled] = useState(profile?.emailRemindersEnabled ?? true);
  const [browserRemindersEnabled, setBrowserRemindersEnabled] = useState(profile?.browserRemindersEnabled ?? false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setEmailRemindersEnabled(profile.emailRemindersEnabled);
      setBrowserRemindersEnabled(profile.browserRemindersEnabled);
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim() || 'Dreamer',
          preferredLanguage: language,
          themePreference: theme,
          emailRemindersEnabled,
          browserRemindersEnabled,
        }),
      });
      if (!res.ok) throw new Error('Update failed');
      await refreshProfile();
      toast(t('common.savedSuccess'), 'success');
    } catch {
      toast(t('common.errorGeneric'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">{t('settings.title')}</h1>
        <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
          Changes are persisted to your account and restored on every device.
        </p>
      </div>

      <form onSubmit={(e) => void handleSave(e)} className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-6">
        <div className="space-y-4">
          <h2 className="font-display text-base font-semibold">{t('settings.profile')}</h2>
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
              {t('auth.fullName')}
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1">
              {t('auth.email')}
            </label>
            <input
              type="email"
              readOnly
              value={profile?.email || ''}
              className="w-full px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-900/50 text-sm text-stone-500"
            />
          </div>
        </div>

        <div className="pt-5 border-t border-stone-100 dark:border-stone-800 space-y-3">
          <h2 className="font-display text-base font-semibold">{t('settings.language')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LANGUAGE_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => void setLanguage(opt.code as LanguageCode)}
                className={`px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
                  language === opt.code
                    ? 'bg-[#292524] text-white border-[#292524] dark:bg-[#A78BFA] dark:text-[#141215]'
                    : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800'
                }`}
              >
                {opt.nativeLabel}
              </button>
            ))}
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Your personal goals and board content are never automatically translated.
          </p>
        </div>

        <div className="pt-5 border-t border-stone-100 dark:border-stone-800 space-y-3">
          <h2 className="font-display text-base font-semibold">{t('settings.appearance')}</h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void setTheme('light')}
              className={`px-4 py-2 rounded-lg border text-sm font-medium ${
                theme === 'light' ? 'bg-[#292524] text-white border-[#292524]' : 'border-stone-200 dark:border-stone-700'
              }`}
            >
              {t('settings.lightMode')}
            </button>
            <button
              type="button"
              onClick={() => void setTheme('dark')}
              className={`px-4 py-2 rounded-lg border text-sm font-medium ${
                theme === 'dark' ? 'bg-[#A78BFA] text-[#141215] border-[#A78BFA]' : 'border-stone-200 dark:border-stone-700'
              }`}
            >
              {t('settings.darkMode')}
            </button>
          </div>
        </div>

        <div className="pt-5 border-t border-stone-100 dark:border-stone-800 space-y-3">
          <h2 className="font-display text-base font-semibold">{t('settings.notifications')}</h2>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium">Email reminders</p>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {emailConfigured ? 'SMTP email delivery is configured.' : 'Requires SMTP_HOST, SMTP_USER, and SMTP_PASS environment variables.'}
              </p>
            </div>
            <input
              type="checkbox"
              checked={emailRemindersEnabled}
              onChange={(e) => setEmailRemindersEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#6D28D9]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium">Browser notifications</p>
              <p className="text-xs text-stone-500 dark:text-stone-400">Receive desktop alerts when permitted.</p>
            </div>
            <input
              type="checkbox"
              checked={browserRemindersEnabled}
              onChange={(e) => setBrowserRemindersEnabled(e.target.checked)}
              className="w-4 h-4 accent-[#6D28D9]"
            />
          </label>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-medium hover:bg-[#5B21B6] disabled:opacity-60"
          >
            {saving ? t('common.loading') : t('settings.saveChanges')}
          </button>
        </div>
      </form>
    </div>
  );
}
