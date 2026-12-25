import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, Trash2, RefreshCw, Check } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { AppNotification } from '../types.ts';

export function NotificationsPage() {
  const { t, toast } = useApp();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery<{ notifications: AppNotification[] }>({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await authFetch('/api/notifications');
      if (!res.ok) throw new Error('Failed to load notifications');
      return res.json();
    },
  });

  const markRead = useMutation({
    mutationFn: async (id: string) => {
      await authFetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: async () => {
      await authFetch('/api/notifications/read-all', { method: 'POST' });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      toast('All notifications marked read.', 'success');
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      await authFetch(`/api/notifications/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const checkDue = async () => {
    const res = await authFetch('/api/notifications/process', { method: 'POST' });
    const d = await res.json();
    void qc.invalidateQueries({ queryKey: ['notifications'] });
    toast(`Checked due reminders (${d.processed ?? 0} delivered).`, 'success');
  };

  const list = data?.notifications ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-semibold tracking-tight">{t('notif.title')}</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void checkDue()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-xs font-medium"
          >
            <RefreshCw className="w-3.5 h-3.5" />{t('notif.checkNow')}
          </button>
          <button
            type="button"
            onClick={() => markAllRead.mutate()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215] text-xs font-medium"
          >
            <CheckCheck className="w-3.5 h-3.5" />{t('notif.markAllRead')}
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="h-40 rounded-xl bg-stone-200/70 dark:bg-stone-800/70 animate-pulse" />
      ) : list.length === 0 ? (
        <div className="bg-white dark:bg-[#1F1C22] border border-dashed border-stone-300 dark:border-stone-700 rounded-xl p-12 text-center">
          <p className="text-sm text-stone-500">{t('notif.empty')}</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl divide-y divide-stone-100 dark:divide-stone-800">
          {list.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex items-start justify-between gap-4 ${n.isRead ? 'opacity-70' : 'bg-[#F5F3FF]/40 dark:bg-[#A78BFA]/5'}`}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold">{n.title}</p>
                <p className="text-xs text-stone-600 dark:text-stone-400 mt-1">{n.message}</p>
                <p className="text-[11px] font-mono-tabular text-stone-400 mt-1.5">
                  {n.type} · {new Date(n.createdAt).toLocaleString()}
                  {n.emailSent ? ' · Email sent' : ''}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markRead.mutate(n.id)}
                    className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                    title="Mark read"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => remove.mutate(n.id)}
                  className="p-2 rounded-lg text-stone-400 hover:text-red-600"
                  aria-label="Delete"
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
