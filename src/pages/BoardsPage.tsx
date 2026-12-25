import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, ExternalLink, Globe, Lock } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { BoardCanvasPreview } from '../components/BoardPreview.tsx';
import type { VisionBoard } from '../types.ts';

export function BoardsPage() {
  const { t, toast } = useApp();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [newTitle, setNewTitle] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const { data, isLoading } = useQuery<{ boards: VisionBoard[] }>({
    queryKey: ['boards'],
    queryFn: async () => {
      const res = await authFetch('/api/boards');
      if (!res.ok) throw new Error('Failed to load boards');
      return res.json();
    },
  });

  const createMutation = useMutation({
    mutationFn: async (title: string) => {
      const res = await authFetch('/api/boards', {
        method: 'POST',
        body: JSON.stringify({ title }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Could not create board');
      }
      return res.json();
    },
    onSuccess: (payload) => {
      void qc.invalidateQueries({ queryKey: ['boards'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast(t('common.savedSuccess'), 'success');
      navigate(`/studio/${payload.board.id}`);
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/boards/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete board');
      return res.json();
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['boards'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast('Board removed.', 'info');
    },
    onError: () => toast(t('common.errorGeneric'), 'error'),
  });

  const boards = data?.boards ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{t('nav.boards')}</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
            Click any vision board to edit elements, upload photos, export PDF/PNG, or share.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/templates')}
            className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm font-medium hover:bg-stone-50 dark:hover:bg-stone-800"
          >
            {t('nav.templates')}
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-medium hover:bg-[#5B21B6]"
          >
            <Plus className="w-4 h-4" />
            {t('templates.blankCanvas')}
          </button>
        </div>
      </div>

      {showCreate && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newTitle.trim()) return;
            createMutation.mutate(newTitle.trim());
          }}
          className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
        >
          <div className="flex-1">
            <label className="block text-xs font-medium text-stone-600 dark:text-stone-300 mb-1.5">
              Vision board title
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g. 2027 Career & Travel Plan"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="px-4 py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-medium disabled:opacity-60"
            >
              {t('common.create')}
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-sm"
            >
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-xl bg-stone-200/70 dark:bg-stone-800/70" />
          ))}
        </div>
      ) : boards.length === 0 ? (
        <div className="bg-white dark:bg-[#1F1C22] border border-dashed border-stone-300 dark:border-stone-700 rounded-xl p-12 text-center">
          <p className="text-sm text-stone-600 dark:text-stone-400 mb-4">{t('dash.noBoardsYet')}</p>
          <button
            type="button"
            onClick={() => navigate('/templates')}
            className="px-5 py-2.5 rounded-lg bg-[#6D28D9] text-white text-sm font-medium"
          >
            {t('landing.ctaSecondary')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {boards.map((board) => (
            <div
              key={board.id}
              className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-4 flex flex-col gap-3"
            >
              <button type="button" onClick={() => navigate(`/studio/${board.id}`)} className="w-full text-left">
                <BoardCanvasPreview background={board.background} elements={board.elements} />
              </button>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-semibold truncate">{board.title}</h2>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 flex items-center gap-1.5">
                    {board.isPublic ? <Globe className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    <span>{board.isPublic ? 'Shared' : 'Private'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-tabular">{board.elements.length} items</span>
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/studio/${board.id}`)}
                    className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                    aria-label="Open studio"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Delete "${board.title}"?`)) {
                        deleteMutation.mutate(board.id);
                      }
                    }}
                    className="p-1.5 rounded-lg text-stone-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    aria-label="Delete board"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
