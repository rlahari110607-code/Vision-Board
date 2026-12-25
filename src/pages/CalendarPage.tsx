import React, { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { CalendarEvent } from '../types.ts';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarPage() {
  const { t } = useApp();
  const [view, setView] = useState<'month' | 'week'>('month');
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const { data } = useQuery<{ events: CalendarEvent[] }>({
    queryKey: ['calendar'],
    queryFn: async () => {
      const res = await authFetch('/api/calendar');
      if (!res.ok) throw new Error('Failed to load calendar');
      return res.json();
    },
  });

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of data?.events ?? []) {
      const list = map.get(ev.date) ?? [];
      list.push(ev);
      map.set(ev.date, list);
    }
    return map;
  }, [data]);

  const toKey = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const todayKey = toKey(new Date());

  const monthCells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [cursor]);

  const weekCells = useMemo(() => {
    const start = new Date(cursor);
    start.setDate(start.getDate() - start.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [cursor]);

  const step = (dir: -1 | 1) => {
    const next = new Date(cursor);
    if (view === 'month') next.setMonth(next.getMonth() + dir);
    else next.setDate(next.getDate() + dir * 7);
    setCursor(next);
  };

  const colorForType = (type: CalendarEvent['type']) => {
    switch (type) {
      case 'completed':
        return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200';
      case 'milestone':
        return 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200';
      case 'reminder':
        return 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200';
      default:
        return 'bg-[#EDE9FE] text-[#4C1D95] dark:bg-[#A78BFA]/25 dark:text-[#EDE9FE]';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{t('cal.title')}</h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
            Goal Deadlines · Milestones · Reminders · Completed Goals
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1F1C22] p-0.5">
            <button
              type="button"
              onClick={() => setView('month')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${view === 'month' ? 'bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215]' : ''}`}
            >
              {t('cal.month')}
            </button>
            <button
              type="button"
              onClick={() => setView('week')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${view === 'week' ? 'bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215]' : ''}`}
            >
              {t('cal.week')}
            </button>
          </div>
          <button type="button" onClick={() => setCursor(new Date())} className="px-3 py-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-xs font-medium">
            {t('cal.today')}
          </button>
          <button type="button" onClick={() => step(-1)} className="p-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1F1C22]" aria-label="Previous">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => step(1)} className="p-2 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1F1C22]" aria-label="Next">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <h2 className="font-display text-lg font-semibold">
        {cursor.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
      </h2>

      <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl overflow-hidden">
        <div className="grid grid-cols-7 border-b border-stone-200 dark:border-stone-800">
          {WEEKDAYS.map((day) => (
            <div key={day} className="px-2 py-2.5 text-xs font-medium text-stone-500 text-center">
              {day}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-stone-100 dark:divide-stone-800/80">
          {(view === 'month' ? monthCells : weekCells).map((date, idx) => {
            if (!date) return <div key={`empty-${idx}`} className="min-h-[96px] bg-stone-50/50 dark:bg-stone-900/20" />;
            const key = toKey(date);
            const evs = eventsByDate.get(key) ?? [];
            const isToday = key === todayKey;

            return (
              <div key={key} className={`${view === 'week' ? 'min-h-[260px]' : 'min-h-[104px]'} p-1.5 sm:p-2`}>
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`font-mono-tabular text-xs font-medium w-6 h-6 rounded-full flex items-center justify-center ${
                      isToday ? 'bg-[#6D28D9] text-white' : 'text-stone-600 dark:text-stone-400'
                    }`}
                  >
                    {date.getDate()}
                  </span>
                </div>
                <div className="space-y-1">
                  {evs.slice(0, view === 'week' ? 8 : 3).map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className={`w-full text-left px-1.5 py-0.5 rounded text-[11px] font-medium truncate ${colorForType(ev.type)}`}
                    >
                      {ev.title}
                    </button>
                  ))}
                  {evs.length > (view === 'week' ? 8 : 3) && (
                    <p className="text-[10px] text-stone-400 px-1">+{evs.length - (view === 'week' ? 8 : 3)} more</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl max-w-sm w-full p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium capitalize text-stone-500">{selectedEvent.type}</span>
              <button type="button" onClick={() => setSelectedEvent(null)} className="p-1 text-stone-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="font-display text-lg font-semibold">{selectedEvent.title}</h3>
            <p className="text-xs font-mono-tabular text-stone-500">{selectedEvent.date} · {selectedEvent.status}</p>
            <p className="text-sm text-stone-600 dark:text-stone-300">{selectedEvent.details}</p>
            {selectedEvent.progress !== undefined && (
              <div className="pt-2">
                <div className="flex justify-between text-xs mb-1">
                  <span>Progress</span>
                  <span className="font-mono-tabular">{selectedEvent.progress}%</span>
                </div>
                <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                  <div className="h-full bg-[#A78BFA]" style={{ width: `${selectedEvent.progress}%` }} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
