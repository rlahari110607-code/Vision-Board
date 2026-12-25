import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Bell, Pause, Play, RefreshCw } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { Goal, Reminder } from '../types.ts';

export function RemindersPage() {
  const { t, toast, emailConfigured } = useApp();
  const qc = useQueryClient();

  const [form, setForm] = useState({
    title: '',
    message: '',
    goalId: '',
    reminderDate: new Date().toISOString().slice(0, 10),
    reminderTime: '09:00',
    frequency: 'daily' as Reminder['frequency'],
    notificationType: 'in_app' as Reminder['notificationType'],
  });
  const [showForm, setShowForm] = useState(false);

  const { data: remData, isLoading } = useQuery<{ reminders: Reminder[] }>({
    queryKey: ['reminders'],
    queryFn: async () => {
      const res = await authFetch('/api/reminders');
      if (!res.ok) throw new Error('Failed to load reminders');
      return res.json();
    },
  });

  const { data: goalsData } = useQuery<{ goals: Goal[] }>({
    queryKey: ['goals'],
    queryFn: async () => {
      const res = await authFetch('/api/goals');
      if (!res.ok) return { goals: [] };
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await authFetch('/api/reminders', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          goalId: form.goalId || null,
          reminderDate: form.frequency === 'daily' ? null : form.reminderDate,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create reminder');
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['reminders'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['calendar'] });
      setShowForm(false);
      setForm((p) => ({ ...p, title: '', message: '' }));
      toast(t('common.savedSuccess'), 'success');
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const toggleMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      const res = await authFetch(`/api/reminders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      });
      if (!res.ok) throw new Error('Update failed');
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['reminders'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/reminders/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['reminders'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast('Reminder deleted.', 'info');
    },
  });

  const runCheckNow = async () => {
    try {
      const res = await authFetch('/api/notifications/process', { method: 'POST' });
      const data = await res.json();
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      void qc.invalidateQueries({ queryKey: ['reminders'] });
      toast(`Processed ${data.processed ?? 0} due reminder(s).`, 'success');
    } catch {
      toast('Could not run reminder check.', 'error');
    }
  };

  const requestBrowserPermission = async () => {
    if (!('Notification' in window)) {
      toast('Browser notifications are not supported in this browser.', 'info');
      return;
    }
    const perm = await Notification.requestPermission();
    toast(perm === 'granted' ? 'Browser notifications enabled.' : 'Browser notification permission denied.', perm === 'granted' ? 'success' : 'info');
  };

  const reminders = remData?.reminders ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{t('rem.title')}</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
            Scheduled server-side with automatic deduplication and retry handling.
            {!emailConfigured && ' (Set SMTP_* environment variables to enable email delivery.)'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void requestBrowserPermission()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-xs font-medium"
          >
            <Bell className="w-3.5 h-3.5" />Enable Browser Push
          </button>
          <button
            type="button"
            onClick={() => void runCheckNow()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-xs font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5" />{t('notif.checkNow')}
          </button>
          <button
            type="button"
            onClick={() => setShowForm((s) => !s)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-medium hover:bg-[#5B21B6]"
          >
            <Plus className="w-4 h-4" />{t('rem.newReminder')}
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Title</label>
              <input
                type="text"
                required
                placeholder="Morning goal review"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Linked goal (optional)</label>
              <select
                value={form.goalId}
                onChange={(e) => setForm({ ...form, goalId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm"
              >
                <option value="">None</option>
                {(goalsData?.goals ?? []).map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Message</label>
            <input
              type="text"
              placeholder="Take 15 minutes to update your milestone progress."
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">{t('rem.frequency')}</label>
              <select
                value={form.frequency}
                onChange={(e) => setForm({ ...form, frequency: e.target.value as Reminder['frequency'] })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="once">Custom (Once)</option>
                <option value="deadline">Deadline</option>
                <option value="milestone">Milestone</option>
                <option value="checkin">Progress Check-in</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t('rem.time')}</label>
              <input
                type="time"
                required
                value={form.reminderTime}
                onChange={(e) => setForm({ ...form, reminderTime: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t('rem.date')}</label>
              <input
                type="date"
                value={form.reminderDate}
                disabled={form.frequency === 'daily'}
                onChange={(e) => setForm({ ...form, reminderDate: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">{t('rem.channel')}</label>
              <select
                value={form.notificationType}
                onChange={(e) => setForm({ ...form, notificationType: e.target.value as Reminder['notificationType'] })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm"
              >
                <option value="in_app">In-app</option>
                <option value="browser">Browser push</option>
                <option value="email">Email</option>
                <option value="all">All channels</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-sm">
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={createMutation.isPending} className="px-5 py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-medium">
              {t('common.save')}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2].map((i) => <div key={i} className="h-20 rounded-xl bg-stone-200/70 dark:bg-stone-800/70" />)}
        </div>
      ) : reminders.length === 0 ? (
        <div className="bg-white dark:bg-[#1F1C22] border border-dashed border-stone-300 dark:border-stone-700 rounded-xl p-12 text-center">
          <p className="text-sm text-stone-500 dark:text-stone-400">{t('rem.empty')}</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl divide-y divide-stone-100 dark:divide-stone-800">
          {reminders.map((rem) => (
            <div key={rem.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#292524] dark:text-[#F5F2EB]">{rem.title}</p>
                {rem.message && <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">{rem.message}</p>}
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5 font-mono-tabular">
                  {rem.frequency} · {rem.reminderTime} · {rem.notificationType.replace('_', ' ')} ·{' '}
                  <span className={rem.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-stone-400'}>
                    {rem.isActive ? 'Active' : 'Paused'}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleMutation.mutate({ id: rem.id, isActive: !rem.isActive })}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium"
                >
                  {rem.isActive ? <><Pause className="w-3.5 h-3.5" />Pause</> : <><Play className="w-3.5 h-3.5" />Resume</>}
                </button>
                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(rem.id)}
                  className="p-2 rounded-lg text-stone-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                  aria-label="Delete reminder"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
