import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, ArrowRight, Calendar, Bell, CheckCircle2, Clock } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { DAILY_QUOTES } from '../i18n/translations.ts';
import { BoardCanvasPreview } from '../components/BoardPreview.tsx';
import type { Activity, Goal, Reminder, VisionBoard } from '../types.ts';

interface DashboardResponse {
  stats: {
    totalGoals: number;
    completedGoals: number;
    activeGoals: number;
    overdueGoals: number;
    totalBoards: number;
    overallProgress: number;
    unreadNotifications: number;
  };
  primaryBoardPreview: VisionBoard | null;
  upcomingDeadlines: (Goal & { effectiveStatus: string })[];
  todayReminders: Reminder[];
  recentActivities: Activity[];
}

export function DashboardPage() {
  const { t, profile } = useApp();
  const navigate = useNavigate();

  const { data, isLoading, isError, refetch } = useQuery<DashboardResponse>({
    queryKey: ['dashboard'],
    queryFn: async () => {
      const res = await authFetch('/api/dashboard');
      if (!res.ok) throw new Error('Failed to load dashboard');
      return res.json();
    },
  });

  const today = new Date();
  const formattedDate = today.toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const quoteOfDay = DAILY_QUOTES[today.getDate() % DAILY_QUOTES.length];

  const daysRemaining = (deadline: string) => {
    const diff = Math.ceil((new Date(`${deadline}T00:00:00`).getTime() - new Date(today.toISOString().slice(0, 10) + 'T00:00:00').getTime()) / 86_400_000);
    if (diff < 0) return `${Math.abs(diff)} ${t('goals.daysOverdue')}`;
    if (diff === 0) return t('goals.dueToday');
    return `${diff} ${t('goals.daysLeft')}`;
  };

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-20 rounded-xl bg-stone-200/70 dark:bg-stone-800/70" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-stone-200/70 dark:bg-stone-800/70" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-80 rounded-xl bg-stone-200/70 dark:bg-stone-800/70" />
          <div className="lg:col-span-5 h-80 rounded-xl bg-stone-200/70 dark:bg-stone-800/70" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-8 text-center">
        <p className="text-sm text-stone-600 dark:text-stone-400 mb-4">{t('common.errorGeneric')}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="px-4 py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-medium"
        >
          Retry
        </button>
      </div>
    );
  }

  const { stats, primaryBoardPreview, upcomingDeadlines, todayReminders, recentActivities } = data;

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-stone-500 dark:text-stone-400 mb-1">{formattedDate}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#292524] dark:text-[#F5F2EB]">
            {t('dash.welcome')}, {profile?.fullName?.split(' ')[0] || 'Dreamer'}
          </h1>
          <p className="mt-1.5 text-sm font-serif-editorial italic text-stone-600 dark:text-stone-400 max-w-xl">
            “{quoteOfDay.text}” — {quoteOfDay.author}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/goals?new=1')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-medium hover:bg-[#5B21B6] transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {t('dash.quickAddGoal')}
          </button>
          <button
            type="button"
            onClick={() => navigate('/templates')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm font-medium hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors whitespace-nowrap"
          >
            {t('nav.createBoard')}
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-5">
          <p className="text-xs text-stone-500 dark:text-stone-400 mb-2">{t('dash.totalGoals')}</p>
          <p className="font-mono-tabular text-3xl font-medium text-[#292524] dark:text-[#F5F2EB]">{stats.totalGoals}</p>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">{stats.activeGoals} {t('dash.activeGoals').toLowerCase()}</p>
        </div>

        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-5">
          <p className="text-xs text-stone-500 dark:text-stone-400 mb-2">{t('dash.completedGoals')}</p>
          <p className="font-mono-tabular text-3xl font-medium text-emerald-700 dark:text-emerald-400">{stats.completedGoals}</p>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">{stats.totalBoards} {t('nav.boards').toLowerCase()}</p>
        </div>

        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-5">
          <p className="text-xs text-stone-500 dark:text-stone-400 mb-2">{t('dash.overallProgress')}</p>
          <p className="font-mono-tabular text-3xl font-medium text-[#6D28D9] dark:text-[#A78BFA]">{stats.overallProgress}%</p>
          <div className="mt-2 h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
            <div
              className="h-full bg-[#A78BFA] rounded-full transition-all"
              style={{ width: `${stats.overallProgress}%` }}
            />
          </div>
        </div>

        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-5">
          <p className="text-xs text-stone-500 dark:text-stone-400 mb-2">{t('dash.overdueGoals')}</p>
          <p className={`font-mono-tabular text-3xl font-medium ${stats.overdueGoals > 0 ? 'text-red-600 dark:text-red-400' : 'text-[#292524] dark:text-[#F5F2EB]'}`}>
            {stats.overdueGoals}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
            {stats.unreadNotifications} unread
          </p>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Vision Board Preview */}
        <div className="lg:col-span-7 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold">{t('dash.boardPreview')}</h2>
              {primaryBoardPreview && (
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{primaryBoardPreview.title}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate(primaryBoardPreview ? `/studio/${primaryBoardPreview.id}` : '/templates')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA] hover:underline whitespace-nowrap"
            >
              {primaryBoardPreview ? t('dash.openStudio') : t('templates.applyTemplate')}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {primaryBoardPreview ? (
            <button
              type="button"
              onClick={() => navigate(`/studio/${primaryBoardPreview.id}`)}
              className="w-full text-left group"
            >
              <BoardCanvasPreview
                background={primaryBoardPreview.background}
                elements={primaryBoardPreview.elements}
                className="group-hover:border-[#A78BFA] transition-colors"
              />
            </button>
          ) : (
            <div className="flex-1 min-h-[240px] rounded-lg border border-dashed border-stone-300 dark:border-stone-700 bg-[#FFF9F0] dark:bg-[#1B181E] flex flex-col items-center justify-center p-8 text-center">
              <p className="text-sm text-stone-600 dark:text-stone-400 mb-4 max-w-sm">
                {t('dash.noBoardsYet')}
              </p>
              <button
                type="button"
                onClick={() => navigate('/templates')}
                className="px-4 py-2 rounded-lg bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215] text-sm font-medium"
              >
                {t('landing.ctaSecondary')}
              </button>
            </div>
          )}
        </div>

        {/* Upcoming Deadlines */}
        <div className="lg:col-span-5 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#6D28D9] dark:text-[#A78BFA]" />
              {t('dash.upcomingDeadlines')}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/goals')}
              className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA] hover:underline"
            >
              {t('common.all')}
            </button>
          </div>

          {upcomingDeadlines.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400 py-8 text-center">{t('dash.noDeadlines')}</p>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {upcomingDeadlines.map((goal) => (
                <button
                  key={goal.id}
                  type="button"
                  onClick={() => navigate('/goals')}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left hover:opacity-80 transition-opacity"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate text-[#292524] dark:text-[#F5F2EB]">{goal.title}</p>
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                      {t(`cat.${goal.category}`)} · {goal.deadline}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono-tabular text-xs font-medium text-[#292524] dark:text-[#F5F2EB]">
                      {goal.progress}%
                    </p>
                    <p className={`text-[11px] ${goal.effectiveStatus === 'overdue' ? 'text-red-600 dark:text-red-400 font-medium' : 'text-stone-500 dark:text-stone-400'}`}>
                      {daysRemaining(goal.deadline)}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Today's Reminders & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#6D28D9] dark:text-[#A78BFA]" />
              {t('dash.todaysReminders')}
            </h2>
            <button
              type="button"
              onClick={() => navigate('/reminders')}
              className="text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA] hover:underline"
            >
              Manage
            </button>
          </div>
          {todayReminders.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400 py-6 text-center">{t('dash.noReminders')}</p>
          ) : (
            <ul className="divide-y divide-stone-100 dark:divide-stone-800">
              {todayReminders.map((rem) => (
                <li key={rem.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{rem.title}</p>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {rem.frequency} · {rem.notificationType.replace('_', ' ')}
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs text-stone-600 dark:text-stone-300 flex items-center gap-1 shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                    {rem.reminderTime}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold flex items-center gap-2 mb-4">
            <CheckCircle2 className="w-4 h-4 text-[#6D28D9] dark:text-[#A78BFA]" />
            {t('dash.recentActivities')}
          </h2>
          {recentActivities.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400 py-6 text-center">
              Your recent milestones, boards, and goal updates will appear here.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100 dark:divide-stone-800">
              {recentActivities.map((act) => (
                <li key={act.id} className="py-2.5 flex items-center justify-between gap-3">
                  <p className="text-sm text-stone-700 dark:text-stone-300 truncate">{act.description}</p>
                  <span className="text-xs text-stone-400 shrink-0 font-mono-tabular">
                    {new Date(act.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
