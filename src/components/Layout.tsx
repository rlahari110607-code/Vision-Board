import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  LayoutGrid,
  Sparkles,
  Target,
  Bell,
  Calendar,
  BarChart3,
  Heart,
  Settings,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
  Globe,
  Inbox,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { LANGUAGE_OPTIONS } from '../i18n/translations.ts';
import type { LanguageCode } from '../types.ts';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { t, profile, language, setLanguage, theme, setTheme, signOutUser } = useApp();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await authFetch('/api/notifications');
      if (!res.ok) return { notifications: [] };
      return res.json();
    },
    refetchInterval: 60_000,
  });

  const unreadCount = (notifData?.notifications ?? []).filter((n: { isRead: boolean }) => !n.isRead).length;

  const navItems = [
    { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard },
    { to: '/boards', label: t('nav.boards'), icon: LayoutGrid },
    { to: '/templates', label: t('nav.templates'), icon: Sparkles },
    { to: '/goals', label: t('nav.goals'), icon: Target },
    { to: '/reminders', label: t('nav.reminders'), icon: Bell },
    { to: '/calendar', label: t('nav.calendar'), icon: Calendar },
    { to: '/analytics', label: t('nav.analytics'), icon: BarChart3 },
    { to: '/motivation', label: t('nav.motivation'), icon: Heart },
    { to: '/notifications', label: t('nav.notifications'), icon: Inbox, badge: unreadCount },
    { to: '/settings', label: t('nav.settings'), icon: Settings },
  ];

  const handleLogout = async () => {
    await signOutUser();
    navigate('/', { replace: true });
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-6 flex items-center justify-between border-b border-stone-200 dark:border-stone-800">
        <NavLink to="/dashboard" className="font-display text-lg font-bold tracking-tight text-[#292524] dark:text-[#F5F2EB]">
          DREAVIQUE
        </NavLink>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#A78BFA]/20 dark:text-[#DDD6FE]'
                    : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800/70 hover:text-[#292524] dark:hover:text-[#F5F2EB]'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {Boolean(item.badge && item.badge > 0) && (
                <span className="font-mono-tabular text-xs font-medium text-[#6D28D9] dark:text-[#C4B5FD]">
                  {item.badge}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-stone-200 dark:border-stone-800">
        <div className="flex items-center gap-3 mb-3 px-2">
          {profile?.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.fullName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover shrink-0 border border-stone-200 dark:border-stone-700"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#EDE9FE] text-[#5B21B6] dark:bg-[#A78BFA]/25 dark:text-[#DDD6FE] flex items-center justify-center text-xs font-semibold shrink-0">
              {(profile?.fullName || 'D').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium truncate text-[#292524] dark:text-[#F5F2EB]">
              {profile?.fullName || 'Dreamer'}
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400 truncate">{profile?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          {t('nav.signOut')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF9F6] dark:bg-[#141215] text-[#292524] dark:text-[#F5F2EB]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 bg-white dark:bg-[#1A171D] border-r border-stone-200 dark:border-stone-800 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div className="fixed inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />
          <aside className="fixed inset-y-0 left-0 w-[264px] bg-white dark:bg-[#1A171D] border-r border-stone-200 dark:border-stone-800 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 sticky top-0 z-30 bg-[#FAF9F6]/95 dark:bg-[#141215]/95 backdrop-blur border-b border-stone-200 dark:border-stone-800 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="lg:hidden font-display font-bold tracking-tight text-sm">DREAVIQUE</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language Switcher */}
            <label className="inline-flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-300">
              <Globe className="w-3.5 h-3.5 text-stone-500 hidden sm:block" />
              <select
                aria-label="Language"
                value={language}
                onChange={(e) => void setLanguage(e.target.value as LanguageCode)}
                className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-700 rounded-lg px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
            </label>

            {/* Light / Dark Mode Switch */}
            <button
              type="button"
              onClick={() => void setTheme(theme === 'light' ? 'dark' : 'light')}
              className="p-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => navigate('/notifications')}
              className="relative p-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              aria-label={t('nav.notifications')}
            >
              <Inbox className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#6D28D9] text-white text-[10px] font-medium flex items-center justify-center font-mono-tabular">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
