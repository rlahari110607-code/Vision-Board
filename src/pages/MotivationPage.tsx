import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Heart, Plus, Trash2, ArrowUpRight } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { DAILY_AFFIRMATIONS, DAILY_QUOTES } from '../i18n/translations.ts';
import type { CheckIn, SavedQuote } from '../types.ts';

export function MotivationPage() {
  const { t, toast } = useApp();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const today = new Date();
  const dailyQuote = DAILY_QUOTES[today.getDate() % DAILY_QUOTES.length];
  const dailyAffirmation = DAILY_AFFIRMATIONS[today.getDate() % DAILY_AFFIRMATIONS.length];

  const [quoteText, setQuoteText] = useState('');
  const [author, setAuthor] = useState('');
  const [mood, setMood] = useState<'focused' | 'inspired' | 'calm' | 'determined' | 'grateful' | 'tired'>('focused');
  const [note, setNote] = useState('');

  const { data: quotesData } = useQuery<{ quotes: SavedQuote[] }>({
    queryKey: ['quotes'],
    queryFn: async () => {
      const res = await authFetch('/api/quotes');
      if (!res.ok) return { quotes: [] };
      return res.json();
    },
  });

  const { data: checkInsData } = useQuery<{ checkIns: CheckIn[] }>({
    queryKey: ['check-ins'],
    queryFn: async () => {
      const res = await authFetch('/api/check-ins');
      if (!res.ok) return { checkIns: [] };
      return res.json();
    },
  });

  const addQuote = useMutation({
    mutationFn: async () => {
      const res = await authFetch('/api/quotes', {
        method: 'POST',
        body: JSON.stringify({ quoteText, author: author || 'Personal Note', isFavorite: true }),
      });
      if (!res.ok) throw new Error('Failed to save quote');
    },
    onSuccess: () => {
      setQuoteText('');
      setAuthor('');
      void qc.invalidateQueries({ queryKey: ['quotes'] });
      toast('Quote saved.', 'success');
    },
  });

  const toggleFav = useMutation({
    mutationFn: async ({ id, isFavorite }: { id: string; isFavorite: boolean }) => {
      await authFetch(`/api/quotes/${id}`, { method: 'PATCH', body: JSON.stringify({ isFavorite }) });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['quotes'] }),
  });

  const deleteQuote = useMutation({
    mutationFn: async (id: string) => {
      await authFetch(`/api/quotes/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['quotes'] }),
  });

  const addCheckIn = useMutation({
    mutationFn: async () => {
      const res = await authFetch('/api/check-ins', {
        method: 'POST',
        body: JSON.stringify({ mood, note }),
      });
      if (!res.ok) throw new Error('Check-in failed');
    },
    onSuccess: () => {
      setNote('');
      void qc.invalidateQueries({ queryKey: ['check-ins'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast('Daily check-in logged.', 'success');
    },
  });

  const savedQuotes = quotesData?.quotes ?? [];
  const checkIns = checkInsData?.checkIns ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight">{t('mot.title')}</h1>
        <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
          Daily perspective, affirmations, personal quotes, and goal check-ins.
        </p>
      </div>

      {/* Daily Quote & Affirmation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#FFF9F0] dark:bg-[#1B181E] border border-stone-200 dark:border-stone-800 rounded-xl p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-3">{t('mot.dailyQuote')}</p>
            <p className="font-serif-editorial text-2xl leading-snug text-[#292524] dark:text-[#F5F2EB]">
              “{dailyQuote.text}”
            </p>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-3">— {dailyQuote.author}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/studio?quote=${encodeURIComponent(dailyQuote.text)}`)}
            className="mt-6 self-start inline-flex items-center gap-1.5 text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA] hover:underline"
          >
            {t('mot.addToBoard')}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-8 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-3">{t('mot.dailyAffirmation')}</p>
            <p className="font-serif-editorial text-2xl italic leading-snug text-[#292524] dark:text-[#F5F2EB]">
              “{dailyAffirmation}”
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate(`/studio?quote=${encodeURIComponent(dailyAffirmation)}`)}
            className="mt-6 self-start inline-flex items-center gap-1.5 text-xs font-medium text-[#6D28D9] dark:text-[#A78BFA] hover:underline"
          >
            {t('mot.addToBoard')}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Daily Check-In & Personal Quotes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold">{t('mot.checkIn')}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addCheckIn.mutate();
            }}
            className="space-y-3"
          >
            <div className="flex flex-wrap gap-1.5">
              {(['focused', 'inspired', 'calm', 'determined', 'grateful', 'tired'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMood(m)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium capitalize border ${
                    mood === m ? 'bg-[#292524] text-white border-[#292524] dark:bg-[#A78BFA] dark:text-[#141215]' : 'border-stone-200 dark:border-stone-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              required
              placeholder="What one small step moves your dream forward today?"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
            />
            <button type="submit" disabled={addCheckIn.isPending} className="w-full py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-medium">
              Log Check-In
            </button>
          </form>

          {checkIns.length > 0 && (
            <div className="pt-4 border-t border-stone-100 dark:border-stone-800 space-y-2 max-h-48 overflow-y-auto">
              {checkIns.slice(0, 5).map((ci) => (
                <div key={ci.id} className="text-xs">
                  <span className="font-mono-tabular text-stone-400">{ci.checkInDate} · {ci.mood}</span>
                  <p className="text-stone-700 dark:text-stone-300 mt-0.5">{ci.note}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-semibold">{t('mot.addQuote')}</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quoteText.trim()) return;
              addQuote.mutate();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              required
              placeholder="Write a personal note or favorite quote..."
              value={quoteText}
              onChange={(e) => setQuoteText(e.target.value)}
              className="flex-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
            />
            <input
              type="text"
              placeholder="Author"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="sm:w-32 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
            />
            <button type="submit" className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-lg bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215] text-sm font-medium">
              <Plus className="w-4 h-4" />Save
            </button>
          </form>

          <div className="divide-y divide-stone-100 dark:divide-stone-800">
            {savedQuotes.length === 0 ? (
              <p className="text-sm text-stone-500 py-8 text-center">Save quotes that inspire you to add them directly to your vision boards.</p>
            ) : (
              savedQuotes.map((q) => (
                <div key={q.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="font-serif-editorial text-lg leading-snug">“{q.quoteText}”</p>
                    <p className="text-xs text-stone-500 mt-0.5">— {q.author}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => navigate(`/studio?quote=${encodeURIComponent(q.quoteText)}`)}
                      className="px-2 py-1 text-[11px] font-medium rounded border border-stone-200 dark:border-stone-700 hover:border-[#A78BFA]"
                    >
                      {t('mot.addToBoard')}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFav.mutate({ id: q.id, isFavorite: !q.isFavorite })}
                      className="p-1.5 rounded hover:bg-stone-100 dark:hover:bg-stone-800"
                      aria-label="Favorite"
                    >
                      <Heart className={`w-4 h-4 ${q.isFavorite ? 'text-rose-500 fill-rose-500' : 'text-stone-400'}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteQuote.mutate(q.id)}
                      className="p-1.5 rounded text-stone-400 hover:text-red-600"
                      aria-label="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
