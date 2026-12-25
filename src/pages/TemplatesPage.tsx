import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { VISION_TEMPLATES } from '../lib/templates.ts';
import { BoardCanvasPreview } from '../components/BoardPreview.tsx';
import type { BoardElement } from '../types.ts';

export function TemplatesPage() {
  const { t, toast } = useApp();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [filter, setFilter] = useState('all');

  const applyMutation = useMutation({
    mutationFn: async ({ templateId, title }: { templateId: string; title: string }) => {
      const res = await authFetch('/api/boards', {
        method: 'POST',
        body: JSON.stringify({ templateId, title }),
      });
      if (!res.ok) throw new Error('Failed to create board from template');
      return res.json();
    },
    onSuccess: (payload) => {
      void qc.invalidateQueries({ queryKey: ['boards'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast(t('common.savedSuccess'), 'success');
      navigate(`/studio/${payload.board.id}`);
    },
    onError: () => toast(t('common.errorGeneric'), 'error'),
  });

  const categories = ['all', 'lifestyle', 'career', 'education', 'finance', 'travel', 'health', 'personal'];
  const visible = filter === 'all' ? VISION_TEMPLATES : VISION_TEMPLATES.filter((tpl) => tpl.category === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{t('templates.title')}</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">{t('templates.subtitle')}</p>
        </div>
        <button
          type="button"
          disabled={applyMutation.isPending}
          onClick={() => applyMutation.mutate({ templateId: 'blank', title: 'Untitled Vision Board' })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215] text-sm font-medium hover:opacity-90 disabled:opacity-60"
        >
          <Plus className="w-4 h-4" />
          {t('templates.blankCanvas')}
        </button>
      </div>

      {/* Interactive Filter Segmented Control */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              filter === cat
                ? 'bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215]'
                : 'bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800'
            }`}
          >
            {cat === 'all' ? t('common.all') : cat.charAt(0).toUpperCase() + cat.slice(1)}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visible.map((tpl) => {
          const previewElements: BoardElement[] = tpl.elements.map((el, i) => ({
            ...el,
            id: `${tpl.id}-${i}`,
          }));
          return (
            <div
              key={tpl.id}
              className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-4 flex flex-col gap-4"
            >
              <BoardCanvasPreview background={tpl.background} elements={previewElements} />
              <div className="flex-1">
                <h2 className="font-display text-sm font-semibold mb-1">{t(tpl.titleKey)}</h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">{t(tpl.descriptionKey)}</p>
              </div>
              <button
                type="button"
                disabled={applyMutation.isPending}
                onClick={() => applyMutation.mutate({ templateId: tpl.id, title: t(tpl.titleKey) })}
                className="w-full py-2 rounded-lg bg-[#6D28D9] text-white text-xs font-medium hover:bg-[#5B21B6] transition-colors disabled:opacity-60"
              >
                {t('templates.applyTemplate')}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
