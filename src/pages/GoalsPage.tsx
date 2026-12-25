import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Edit2, CheckCircle2, Circle, X, ChevronDown, ChevronUp, Upload } from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import type { Goal, GoalCategory, GoalPriority, GoalStatus, VisionBoard } from '../types.ts';

const CATEGORIES: GoalCategory[] = ['career', 'health', 'finance', 'education', 'travel', 'personal', 'relationships', 'creativity'];
const PRIORITIES: GoalPriority[] = ['low', 'medium', 'high'];
const STATUSES: GoalStatus[] = ['not_started', 'in_progress', 'completed', 'overdue', 'on_hold'];

function getDaysInfo(deadline: string, status: GoalStatus, t: (k: string) => string) {
  if (status === 'completed') return { label: t('status.completed'), urgent: false };
  const today = new Date();
  const base = new Date(`${today.toISOString().slice(0, 10)}T00:00:00`).getTime();
  const target = new Date(`${deadline}T00:00:00`).getTime();
  const diff = Math.ceil((target - base) / 86_400_000);
  if (diff < 0) return { label: `${Math.abs(diff)} ${t('goals.daysOverdue')}`, urgent: true };
  if (diff === 0) return { label: t('goals.dueToday'), urgent: true };
  return { label: `${diff} ${t('goals.daysLeft')}`, urgent: diff <= 3 };
}

export function GoalsPage() {
  const { t, toast } = useApp();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'deadline' | 'created' | 'priority'>('deadline');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [milestoneInputs, setMilestoneInputs] = useState<Record<string, { title: string; deadline: string }>>({});

  // Form state
  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultDeadline = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'personal' as GoalCategory,
    priority: 'medium' as GoalPriority,
    status: 'not_started' as GoalStatus,
    progress: 0,
    startDate: todayStr,
    deadline: defaultDeadline,
    boardId: '',
    imageUrl: '',
    notes: '',
  });

  useEffect(() => {
    if (params.get('new') === '1') {
      setEditing(null);
      setModalOpen(true);
      params.delete('new');
      setParams(params, { replace: true });
    }
  }, [params, setParams]);

  const { data: goalsData, isLoading } = useQuery<{ goals: Goal[] }>({
    queryKey: ['goals'],
    queryFn: async () => {
      const res = await authFetch('/api/goals');
      if (!res.ok) throw new Error('Failed to load goals');
      return res.json();
    },
  });

  const { data: boardsData } = useQuery<{ boards: VisionBoard[] }>({
    queryKey: ['boards'],
    queryFn: async () => {
      const res = await authFetch('/api/boards');
      if (!res.ok) return { boards: [] };
      return res.json();
    },
  });

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['goals'] });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
    void qc.invalidateQueries({ queryKey: ['analytics'] });
    void qc.invalidateQueries({ queryKey: ['calendar'] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        boardId: form.boardId || null,
        imageUrl: form.imageUrl.trim() || null,
      };
      const url = editing ? `/api/goals/${editing.id}` : '/api/goals';
      const method = editing ? 'PATCH' : 'POST';
      const res = await authFetch(url, { method, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save goal');
      return data;
    },
    onSuccess: () => {
      invalidateAll();
      setModalOpen(false);
      setEditing(null);
      toast(t('common.savedSuccess'), 'success');
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/goals/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
    },
    onSuccess: () => {
      invalidateAll();
      toast('Goal deleted.', 'info');
    },
    onError: () => toast(t('common.errorGeneric'), 'error'),
  });

  const addMilestoneMutation = useMutation({
    mutationFn: async ({ goalId, title, deadline }: { goalId: string; title: string; deadline?: string }) => {
      const res = await authFetch(`/api/goals/${goalId}/milestones`, {
        method: 'POST',
        body: JSON.stringify({ title, deadline: deadline || null }),
      });
      if (!res.ok) throw new Error('Failed to add milestone');
      return res.json();
    },
    onSuccess: (_d, vars) => {
      invalidateAll();
      setMilestoneInputs((p) => ({ ...p, [vars.goalId]: { title: '', deadline: '' } }));
    },
    onError: () => toast(t('common.errorGeneric'), 'error'),
  });

  const toggleMilestoneMutation = useMutation({
    mutationFn: async ({ id, isCompleted }: { id: string; isCompleted: boolean }) => {
      const res = await authFetch(`/api/milestones/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isCompleted }),
      });
      if (!res.ok) throw new Error('Failed to update milestone');
    },
    onSuccess: () => invalidateAll(),
  });

  const deleteMilestoneMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await authFetch(`/api/milestones/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete milestone');
    },
    onSuccess: () => invalidateAll(),
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      title: '',
      description: '',
      category: 'personal',
      priority: 'medium',
      status: 'not_started',
      progress: 0,
      startDate: todayStr,
      deadline: defaultDeadline,
      boardId: '',
      imageUrl: '',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditing(g);
    setForm({
      title: g.title,
      description: g.description,
      category: g.category,
      priority: g.priority,
      status: g.status,
      progress: g.progress,
      startDate: g.startDate,
      deadline: g.deadline,
      boardId: g.boardId || '',
      imageUrl: g.imageUrl || '',
      notes: g.notes || '',
    });
    setModalOpen(true);
  };

  const handleCoverUpload = async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = await authFetch('/api/uploads', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      setForm((prev) => ({ ...prev, imageUrl: data.url }));
      toast('Cover image uploaded.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Upload failed', 'error');
    }
  };

  const filtered = useMemo(() => {
    const list = goalsData?.goals ?? [];
    const pRank: Record<string, number> = { high: 3, medium: 2, low: 1 };
    return list
      .filter((g) => (categoryFilter === 'all' ? true : g.category === categoryFilter))
      .filter((g) => (statusFilter === 'all' ? true : g.status === statusFilter))
      .filter((g) => (priorityFilter === 'all' ? true : g.priority === priorityFilter))
      .sort((a, b) => {
        if (sortBy === 'priority') return (pRank[b.priority] ?? 0) - (pRank[a.priority] ?? 0);
        if (sortBy === 'created') return b.createdAt.localeCompare(a.createdAt);
        return a.deadline.localeCompare(b.deadline);
      });
  }, [goalsData, categoryFilter, statusFilter, priorityFilter, sortBy]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">{t('goals.title')}</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
            Organize goals by category, track deadlines, and break big dreams into milestones.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-medium hover:bg-[#5B21B6]"
        >
          <Plus className="w-4 h-4" />
          {t('goals.newGoal')}
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-3 flex flex-wrap items-center gap-3">
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent text-xs">
          <option value="all">{t('goals.category')}: {t('common.all')}</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent text-xs">
          <option value="all">{t('goals.status')}: {t('common.all')}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
        </select>
        <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent text-xs">
          <option value="all">{t('goals.priority')}: {t('common.all')}</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
        </select>
        <select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'deadline' | 'created' | 'priority')} className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-transparent text-xs ml-auto">
          <option value="deadline">Sort: Deadline</option>
          <option value="priority">Sort: Priority</option>
          <option value="created">Sort: Newest</option>
        </select>
      </div>

      {/* Goals List */}
      {isLoading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((i) => <div key={i} className="h-28 rounded-xl bg-stone-200/70 dark:bg-stone-800/70" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#1F1C22] border border-dashed border-stone-300 dark:border-stone-700 rounded-xl p-12 text-center">
          <p className="text-sm text-stone-500 dark:text-stone-400 mb-4">{t('goals.empty')}</p>
          <button type="button" onClick={openNew} className="px-4 py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-medium">
            {t('goals.newGoal')}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((goal) => {
            const expanded = expandedId === goal.id;
            const days = getDaysInfo(goal.deadline, goal.status, t);
            const msDraft = milestoneInputs[goal.id] ?? { title: '', deadline: '' };

            return (
              <div
                key={goal.id}
                className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  {goal.imageUrl && (
                    <img
                      src={goal.imageUrl}
                      alt={goal.title}
                      referrerPolicy="no-referrer"
                      className="w-full sm:w-24 h-24 sm:h-20 rounded-lg object-cover shrink-0 border border-stone-200 dark:border-stone-800"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mb-1">
                      <span>{t(`cat.${goal.category}`)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{t(`priority.${goal.priority}`)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={goal.status === 'overdue' ? 'text-red-600 dark:text-red-400 font-medium' : goal.status === 'completed' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : ''}>
                        {t(`status.${goal.status}`)}
                      </span>
                    </div>
                    <h2 className="font-display text-base font-semibold text-[#292524] dark:text-[#F5F2EB]">
                      {goal.title}
                    </h2>
                    {goal.description && (
                      <p className="text-xs text-stone-600 dark:text-stone-400 mt-1 line-clamp-2">{goal.description}</p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      <div className="flex-1 min-w-[140px] max-w-xs h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                        <div className="h-full bg-[#A78BFA] transition-all" style={{ width: `${goal.progress}%` }} />
                      </div>
                      <span className="font-mono-tabular text-xs font-medium">{goal.progress}%</span>
                      <span className={`font-mono-tabular text-xs ${days.urgent ? 'text-red-600 dark:text-red-400' : 'text-stone-500 dark:text-stone-400'}`}>
                        {goal.deadline} ({days.label})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : goal.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium"
                    >
                      {goal.milestones.length} {t('goals.milestones')}
                      {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                    <button type="button" onClick={() => openEdit(goal)} className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800" aria-label={t('common.edit')}>
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t('goals.confirmDelete'))) {
                          deleteMutation.mutate(goal.id);
                        }
                      }}
                      className="p-2 rounded-lg text-stone-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                      aria-label={t('common.delete')}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Expandable Milestones Timeline */}
                {expanded && (
                  <div className="mt-5 pt-4 border-t border-stone-100 dark:border-stone-800 space-y-3">
                    {goal.notes && (
                      <p className="text-xs text-stone-600 dark:text-stone-400 italic">Notes: {goal.notes}</p>
                    )}

                    <ul className="space-y-2">
                      {goal.milestones.map((ms) => (
                        <li key={ms.id} className="flex items-center justify-between gap-3 py-1.5">
                          <button
                            type="button"
                            onClick={() => toggleMilestoneMutation.mutate({ id: ms.id, isCompleted: !ms.isCompleted })}
                            className="flex items-center gap-2.5 text-left min-w-0"
                          >
                            {ms.isCompleted ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <Circle className="w-4 h-4 text-stone-400 shrink-0" />
                            )}
                            <span className={`text-sm truncate ${ms.isCompleted ? 'line-through text-stone-400' : ''}`}>
                              {ms.title}
                            </span>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            {ms.deadline && <span className="font-mono-tabular text-xs text-stone-500">{ms.deadline}</span>}
                            <button
                              type="button"
                              onClick={() => deleteMilestoneMutation.mutate(ms.id)}
                              className="p-1 text-stone-400 hover:text-red-600"
                              aria-label="Remove milestone"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!msDraft.title.trim()) return;
                        addMilestoneMutation.mutate({
                          goalId: goal.id,
                          title: msDraft.title.trim(),
                          deadline: msDraft.deadline || undefined,
                        });
                      }}
                      className="flex flex-col sm:flex-row gap-2 pt-2"
                    >
                      <input
                        type="text"
                        placeholder={t('goals.addMilestone')}
                        value={msDraft.title}
                        onChange={(e) => setMilestoneInputs((p) => ({ ...p, [goal.id]: { ...msDraft, title: e.target.value } }))}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-xs"
                      />
                      <input
                        type="date"
                        value={msDraft.deadline}
                        onChange={(e) => setMilestoneInputs((p) => ({ ...p, [goal.id]: { ...msDraft, deadline: e.target.value } }))}
                        className="px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-xs"
                      />
                      <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-[#292524] text-white dark:bg-[#A78BFA] dark:text-[#141215] text-xs font-medium">
                        Add
                      </button>
                    </form>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate();
            }}
            className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl max-w-lg w-full p-6 space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">
                {editing ? t('goals.editGoal') : t('goals.newGoal')}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-stone-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">{t('goals.goalTitle')}</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">{t('goals.description')}</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">{t('goals.category')}</label>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as GoalCategory })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm">
                  {CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{t('goals.priority')}</label>
                <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as GoalPriority })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm">
                  {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">{t('goals.startDate')}</label>
                <input type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{t('goals.deadline')}</label>
                <input type="date" required value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">{t('goals.status')}</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as GoalStatus })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm">
                  {STATUSES.filter((s) => s !== 'overdue').map((s) => <option key={s} value={s}>{t(`status.${s}`)}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">{t('goals.progress')} ({form.progress}%)</label>
                <input type="range" min={0} max={100} value={form.progress} onChange={(e) => setForm({ ...form, progress: Number(e.target.value) })} className="w-full accent-[#6D28D9] mt-2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">{t('goals.board')}</label>
              <select value={form.boardId} onChange={(e) => setForm({ ...form, boardId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-sm">
                <option value="">None</option>
                {(boardsData?.boards ?? []).map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Cover image URL or upload</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="https://..."
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-xs"
                />
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium cursor-pointer hover:bg-stone-50 dark:hover:bg-stone-800">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleCoverUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">{t('goals.notes')}</label>
              <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm" />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-stone-300 dark:border-stone-700 text-sm">
                {t('common.cancel')}
              </button>
              <button type="submit" disabled={saveMutation.isPending} className="px-5 py-2 rounded-lg bg-[#6D28D9] text-white text-sm font-medium disabled:opacity-60">
                {t('common.save')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
