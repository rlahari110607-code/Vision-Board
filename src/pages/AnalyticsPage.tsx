import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';
import { Award } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';

interface AnalyticsPayload {
  summary: {
    total: number;
    completed: number;
    active: number;
    pending: number;
    overdue: number;
    onHold: number;
    achievementPct: number;
    completedMilestones: number;
    totalMilestones: number;
    totalBoards: number;
  };
  statusBreakdown: { name: string; value: number; color: string }[];
  categoryProgress: { category: string; total: number; completed: number; progress: number }[];
  monthlyProgress: { month: string; created: number; completed: number }[];
  weeklyProgress: { day: string; updates: number }[];
  badges: { id: string; label: string; earned: boolean; requirement: string }[];
}

export function AnalyticsPage() {
  const { t } = useApp();

  const { data, isLoading } = useQuery<AnalyticsPayload>({
    queryKey: ['analytics'],
    queryFn: async () => {
      const res = await authFetch('/api/analytics');
      if (!res.ok) throw new Error('Failed to load analytics');
      return res.json();
    },
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => <div key={i} className="h-24 rounded-xl bg-stone-200/70 dark:bg-stone-800/70" />)}
        </div>
        <div className="h-72 rounded-xl bg-stone-200/70 dark:bg-stone-800/70" />
      </div>
    );
  }

  const { summary, statusBreakdown, categoryProgress, monthlyProgress, weeklyProgress, badges } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">{t('ana.title')}</h1>
        <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
          Calculated directly from your saved goals, milestones, and vision boards.
        </p>
      </div>

      {/* Stat Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {[
          { label: t('dash.totalGoals'), val: summary.total, cls: '' },
          { label: t('dash.completedGoals'), val: summary.completed, cls: 'text-emerald-700 dark:text-emerald-400' },
          { label: t('dash.activeGoals'), val: summary.active, cls: 'text-[#6D28D9] dark:text-[#A78BFA]' },
          { label: t('dash.overdueGoals'), val: summary.overdue, cls: summary.overdue > 0 ? 'text-red-600 dark:text-red-400' : '' },
          { label: t('dash.overallProgress'), val: `${summary.achievementPct}%`, cls: 'text-[#6D28D9] dark:text-[#A78BFA]' },
        ].map((item) => (
          <div key={item.label} className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-5">
            <p className="text-xs text-stone-500 dark:text-stone-400 mb-1.5">{item.label}</p>
            <p className={`font-mono-tabular text-2xl font-medium ${item.cls}`}>{item.val}</p>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold mb-4">{t('ana.monthlyTrend')}</h2>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyProgress}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="created" name="Created" fill="#A78BFA" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold mb-4">Status Distribution</h2>
          {statusBreakdown.length === 0 ? (
            <p className="text-sm text-stone-500 text-center py-20">Add goals to see your status chart.</p>
          ) : (
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusBreakdown} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>
                    {statusBreakdown.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Category & Weekly Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold mb-4">{t('ana.categoryBreakdown')}</h2>
          {categoryProgress.length === 0 ? (
            <p className="text-sm text-stone-500 py-8 text-center">No categorized goals yet.</p>
          ) : (
            <div className="space-y-4">
              {categoryProgress.map((cat) => (
                <div key={cat.category}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium">{t(`cat.${cat.category}`)}</span>
                    <span className="font-mono-tabular text-stone-500">
                      {cat.completed}/{cat.total} · {cat.progress}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                    <div className="h-full bg-[#A78BFA] rounded-full" style={{ width: `${cat.progress}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6">
          <h2 className="font-display text-base font-semibold mb-4">{t('ana.weeklyTrend')}</h2>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={weeklyProgress}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" />
                <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Line type="monotone" dataKey="updates" name="Goal & Milestone Updates" stroke="#6D28D9" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Achievement Badges */}
      <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6">
        <h2 className="font-display text-base font-semibold mb-4">{t('ana.badges')}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className={`rounded-xl border p-4 text-center transition-opacity ${
                badge.earned
                  ? 'border-[#A78BFA] bg-[#F5F3FF] dark:bg-[#A78BFA]/15'
                  : 'border-stone-200 dark:border-stone-800 opacity-50'
              }`}
            >
              <Award className={`w-6 h-6 mx-auto mb-2 ${badge.earned ? 'text-[#6D28D9] dark:text-[#C4B5FD]' : 'text-stone-400'}`} />
              <p className="text-xs font-semibold">{badge.label}</p>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">{badge.requirement}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
