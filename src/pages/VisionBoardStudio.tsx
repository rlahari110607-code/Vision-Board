import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import {
  Type,
  Quote,
  Target,
  Upload,
  Link2,
  Sticker,
  Palette,
  Undo2,
  Redo2,
  Copy,
  Trash2,
  ZoomIn,
  ZoomOut,
  Eye,
  Pencil,
  Download,
  FileDown,
  Printer,
  Share2,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Check,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext.tsx';
import { authFetch } from '../lib/firebase.ts';
import { BOARD_BACKGROUNDS } from '../lib/templates.ts';
import { getBackgroundStyle, StickerIcon } from '../components/BoardPreview.tsx';
import type { BoardBackground, BoardElement, VisionBoard } from '../types.ts';

const CANVAS_W = 1000;
const CANVAS_H = 560;
const STICKERS = ['star', 'heart', 'sun', 'compass', 'award', 'sparkles'];
const FONTS = ['Poppins', 'DM Sans', 'Cormorant Garamond', 'JetBrains Mono'];
const COLOR_SWATCHES = ['#292524', '#FFFFFF', '#6D28D9', '#A78BFA', '#EDE9FE', '#FFF9F0', '#FFCBA4', '#FFF1E6', '#0F766E', '#ECFDF5', '#0284C7', '#E0F2FE'];

export function VisionBoardStudio() {
  const { boardId } = useParams<{ boardId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t, toast } = useApp();

  const canvasRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [board, setBoard] = useState<VisionBoard | null>(null);
  const [title, setTitle] = useState('Untitled Vision Board');
  const [background, setBackground] = useState<BoardBackground>({ type: 'solid', value: '#FFF9F0' });
  const [elements, setElements] = useState<BoardElement[]>([]);
  const [past, setPast] = useState<BoardElement[][]>([]);
  const [future, setFuture] = useState<BoardElement[][]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(0.88);
  const [previewMode, setPreviewMode] = useState(false);
  const [activeToolPanel, setActiveToolPanel] = useState<'none' | 'bg' | 'stickers' | 'imageUrl'>('none');
  const [imageUrlInput, setImageUrlInput] = useState('');

  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('saved');
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [sharePublic, setSharePublic] = useState(false);
  const [shareToken, setShareToken] = useState<string | null>(null);

  // Drag / resize state
  const interactionRef = useRef<{
    kind: 'drag' | 'resize';
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  // Load board (or create first board if visiting /studio with no id)
  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        let targetId = boardId;
        if (!targetId) {
          const listRes = await authFetch('/api/boards');
          const listData = await listRes.json();
          if (listData.boards?.[0]) {
            targetId = listData.boards[0].id;
            navigate(`/studio/${targetId}`, { replace: true });
            return;
          } else {
            const createRes = await authFetch('/api/boards', {
              method: 'POST',
              body: JSON.stringify({ title: 'My Dream Life 2027', templateId: 'dream-life' }),
            });
            const created = await createRes.json();
            navigate(`/studio/${created.board.id}`, { replace: true });
            return;
          }
        }
        const res = await authFetch(`/api/boards/${targetId}`);
        if (!res.ok) throw new Error('Board not found');
        const data = await res.json();
        if (!active) return;
        const b: VisionBoard = data.board;
        setBoard(b);
        setTitle(b.title);
        setBackground(b.background || { type: 'solid', value: '#FFF9F0' });
        setElements(b.elements || []);
        setSharePublic(b.isPublic);
        setShareToken(b.shareToken);
        setDirty(false);
        setSaveState('saved');

        // Optional quote insertion from Motivation Center
        const incomingQuote = searchParams.get('quote');
        if (incomingQuote) {
          const newEl: BoardElement = {
            id: `el-${Date.now()}`,
            elementType: 'quote',
            content: incomingQuote,
            positionX: 120,
            positionY: 160,
            width: 340,
            height: 140,
            rotation: 0,
            zIndex: (b.elements?.length || 0) + 2,
            styling: {
              fontFamily: 'Cormorant Garamond',
              fontSize: 22,
              color: '#292524',
              backgroundColor: '#FFFFFF',
              borderRadius: 12,
              borderColor: '#E7E5E4',
              borderWidth: 1,
              textAlign: 'center',
              shadow: true,
            },
          };
          setElements((prev) => [...prev, newEl]);
          setSelectedId(newEl.id);
          setDirty(true);
          searchParams.delete('quote');
          setSearchParams(searchParams, { replace: true });
        }
      } catch (err) {
        console.error(err);
        toast('Could not open vision board.', 'error');
        navigate('/boards', { replace: true });
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [boardId, navigate, toast, searchParams, setSearchParams]);

  // Adjust default zoom on narrow screens
  useEffect(() => {
    const updateZoom = () => {
      const avail = window.innerWidth - 64;
      if (avail < 900) {
        setZoom(Math.max(0.32, Math.min(0.85, avail / CANVAS_W)));
      }
    };
    updateZoom();
    window.addEventListener('resize', updateZoom);
    return () => window.removeEventListener('resize', updateZoom);
  }, []);

  // Autosave debounced
  const saveNow = useCallback(async () => {
    if (!board?.id) return;
    setSaveState('saving');
    try {
      const res = await authFetch(`/api/boards/${board.id}/elements`, {
        method: 'PUT',
        body: JSON.stringify({
          title: title.trim() || 'Untitled Vision Board',
          background,
          elements: elements.map((el, i) => ({
            elementType: el.elementType,
            content: el.content,
            positionX: Math.round(el.positionX),
            positionY: Math.round(el.positionY),
            width: Math.round(el.width),
            height: Math.round(el.height),
            rotation: el.rotation ?? 0,
            styling: el.styling ?? {},
            zIndex: el.zIndex ?? i + 1,
          })),
        }),
      });
      if (!res.ok) throw new Error('Autosave failed');
      setSaveState('saved');
      setDirty(false);
    } catch {
      setSaveState('error');
    }
  }, [board?.id, title, background, elements]);

  useEffect(() => {
    if (!dirty || !board?.id) return;
    const timer = setTimeout(() => {
      void saveNow();
    }, 900);
    return () => clearTimeout(timer);
  }, [dirty, board?.id, saveNow]);

  const commitElements = (next: BoardElement[]) => {
    setPast((prev) => [...prev.slice(-24), elements]);
    setFuture([]);
    setElements(next);
    setDirty(true);
  };

  const undo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setFuture((f) => [elements, ...f.slice(0, 24)]);
    setPast((p) => p.slice(0, -1));
    setElements(prev);
    setDirty(true);
  };

  const redo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setPast((p) => [...p.slice(-24), elements]);
    setFuture((f) => f.slice(1));
    setElements(next);
    setDirty(true);
  };

  const addElement = (el: Omit<BoardElement, 'id' | 'zIndex'>) => {
    const newEl: BoardElement = {
      ...el,
      id: `el-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      zIndex: elements.reduce((m, e) => Math.max(m, e.zIndex), 0) + 1,
    };
    commitElements([...elements, newEl]);
    setSelectedId(newEl.id);
    setActiveToolPanel('none');
  };

  const updateSelected = (patch: Partial<BoardElement>) => {
    if (!selectedId) return;
    const next = elements.map((el) => (el.id === selectedId ? { ...el, ...patch } : el));
    setElements(next);
    setDirty(true);
  };

  const updateSelectedStyle = (stylePatch: Partial<BoardElement['styling']>) => {
    if (!selectedId) return;
    const next = elements.map((el) =>
      el.id === selectedId ? { ...el, styling: { ...(el.styling || {}), ...stylePatch } } : el,
    );
    setElements(next);
    setDirty(true);
  };

  const duplicateSelected = () => {
    const target = elements.find((e) => e.id === selectedId);
    if (!target) return;
    const copy: BoardElement = {
      ...target,
      id: `el-${Date.now()}`,
      positionX: Math.min(CANVAS_W - 100, target.positionX + 24),
      positionY: Math.min(CANVAS_H - 80, target.positionY + 24),
      zIndex: elements.reduce((m, e) => Math.max(m, e.zIndex), 0) + 1,
    };
    commitElements([...elements, copy]);
    setSelectedId(copy.id);
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    commitElements(elements.filter((e) => e.id !== selectedId));
    setSelectedId(null);
  };

  const handleUploadFile = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      toast('Image must be 2 MB or smaller.', 'error');
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await authFetch('/api/uploads', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      addElement({
        elementType: 'image',
        content: data.url,
        positionX: 80,
        positionY: 80,
        width: 280,
        height: 200,
        rotation: 0,
        styling: { borderRadius: 12, shadow: true, caption: '' },
      });
      toast('Image added to board.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent, el: BoardElement, kind: 'drag' | 'resize') => {
    if (previewMode) return;
    e.stopPropagation();
    setSelectedId(el.id);
    setPast((prev) => [...prev.slice(-24), elements]);
    setFuture([]);
    interactionRef.current = {
      kind,
      id: el.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: el.positionX,
      origY: el.positionY,
      origW: el.width,
      origH: el.height,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const active = interactionRef.current;
    if (!active) return;
    const dx = (e.clientX - active.startX) / zoom;
    const dy = (e.clientY - active.startY) / zoom;

    setElements((prev) =>
      prev.map((el) => {
        if (el.id !== active.id) return el;
        if (active.kind === 'drag') {
          return {
            ...el,
            positionX: Math.max(-40, Math.min(CANVAS_W - 40, active.origX + dx)),
            positionY: Math.max(-20, Math.min(CANVAS_H - 30, active.origY + dy)),
          };
        }
        return {
          ...el,
          width: Math.max(60, Math.min(CANVAS_W, active.origW + dx)),
          height: Math.max(44, Math.min(CANVAS_H, active.origH + dy)),
        };
      }),
    );
  };

  const handlePointerUp = () => {
    if (interactionRef.current) {
      interactionRef.current = null;
      setDirty(true);
    }
  };

  const exportBoardPng = async () => {
    if (!canvasRef.current) return;
    const prevSel = selectedId;
    setSelectedId(null);
    await new Promise((r) => setTimeout(r, 80));
    try {
      const dataUrl = await toPng(canvasRef.current, { pixelRatio: 2, cacheBust: true });
      const link = document.createElement('a');
      link.download = `${(title || 'dreavique-board').toLowerCase().replace(/\s+/g, '-')}.png`;
      link.href = dataUrl;
      link.click();
      toast('PNG downloaded.', 'success');
    } catch {
      toast('Export failed. External images may block canvas download.', 'error');
    } finally {
      setSelectedId(prevSel);
    }
  };

  const exportBoardPdf = async () => {
    if (!canvasRef.current) return;
    const prevSel = selectedId;
    setSelectedId(null);
    await new Promise((r) => setTimeout(r, 80));
    try {
      const dataUrl = await toPng(canvasRef.current, { pixelRatio: 2, cacheBust: true });
      const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [CANVAS_W, CANVAS_H] });
      pdf.addImage(dataUrl, 'PNG', 0, 0, CANVAS_W, CANVAS_H);
      pdf.save(`${(title || 'dreavique-board').toLowerCase().replace(/\s+/g, '-')}.pdf`);
      toast('PDF downloaded.', 'success');
    } catch {
      toast('PDF export failed.', 'error');
    } finally {
      setSelectedId(prevSel);
    }
  };

  const toggleShare = async (nextPublic: boolean) => {
    if (!board?.id) return;
    try {
      const res = await authFetch(`/api/boards/${board.id}/share`, {
        method: 'POST',
        body: JSON.stringify({ isPublic: nextPublic }),
      });
      if (!res.ok) throw new Error('Share update failed');
      const data = await res.json();
      setSharePublic(data.isPublic);
      setShareToken(data.shareToken);
      toast(data.isPublic ? 'Shareable link enabled.' : 'Board is now private.', 'success');
    } catch {
      toast('Could not update sharing settings.', 'error');
    }
  };

  const selectedEl = elements.find((e) => e.id === selectedId) ?? null;

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#6D28D9]" />
      </div>
    );
  }

  const shareUrl = shareToken ? `${window.location.origin}/shared/${shareToken}` : '';

  return (
    <div className="space-y-4">
      {/* Studio Header Bar */}
      <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/boards')}
            className="p-2 rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800 shrink-0"
            aria-label="Back to boards"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDirty(true);
            }}
            aria-label="Board title"
            className="font-display font-semibold text-sm sm:text-base bg-transparent border-b border-transparent focus:border-[#A78BFA] focus:outline-none px-1 py-0.5 min-w-[140px] max-w-[260px]"
          />
          <span className="hidden sm:inline-flex items-center gap-1 text-xs text-stone-500 dark:text-stone-400 shrink-0">
            {saveState === 'saving' && <><Loader2 className="w-3.5 h-3.5 animate-spin" />{t('studio.saving')}</>}
            {saveState === 'saved' && <><Check className="w-3.5 h-3.5 text-emerald-600" />{t('studio.saved')}</>}
            {saveState === 'error' && <><AlertCircle className="w-3.5 h-3.5 text-red-600" />{t('studio.saveError')}</>}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={undo} disabled={past.length === 0} className="p-2 rounded-lg border border-stone-200 dark:border-stone-700 disabled:opacity-40" title={t('studio.undo')}>
            <Undo2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={redo} disabled={future.length === 0} className="p-2 rounded-lg border border-stone-200 dark:border-stone-700 disabled:opacity-40" title={t('studio.redo')}>
            <Redo2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.35, +(z - 0.1).toFixed(2)))} className="p-2 rounded-lg border border-stone-200 dark:border-stone-700" title="Zoom out">
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="font-mono-tabular text-xs w-11 text-center">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(2)))} className="p-2 rounded-lg border border-stone-200 dark:border-stone-700" title="Zoom in">
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPreviewMode((p) => !p);
              setSelectedId(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border ${
              previewMode ? 'bg-[#292524] text-white border-[#292524] dark:bg-[#A78BFA] dark:text-[#141215]' : 'border-stone-200 dark:border-stone-700'
            }`}
          >
            {previewMode ? <Pencil className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            {previewMode ? t('studio.editMode') : t('studio.preview')}
          </button>
          <button type="button" onClick={() => void exportBoardPng()} className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium" title={t('studio.exportPng')}>
            <Download className="w-3.5 h-3.5" />PNG
          </button>
          <button type="button" onClick={() => void exportBoardPdf()} className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium" title={t('studio.exportPdf')}>
            <FileDown className="w-3.5 h-3.5" />PDF
          </button>
          <button type="button" onClick={() => window.print()} className="p-2 rounded-lg border border-stone-200 dark:border-stone-700" title={t('studio.print')}>
            <Printer className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#6D28D9] text-white text-xs font-medium hover:bg-[#5B21B6]"
          >
            <Share2 className="w-3.5 h-3.5" />
            {t('studio.share')}
          </button>
        </div>
      </div>

      {/* Add Elements Toolbar */}
      {!previewMode && (
        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-2.5 flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() =>
              addElement({
                elementType: 'text',
                content: 'Your Vision Headline',
                positionX: 80,
                positionY: 80,
                width: 300,
                height: 60,
                styling: { fontFamily: 'Poppins', fontSize: 28, fontWeight: '600', color: '#292524', backgroundColor: 'transparent' },
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <Type className="w-3.5 h-3.5" />{t('studio.addText')}
          </button>
          <button
            type="button"
            onClick={() =>
              addElement({
                elementType: 'quote',
                content: 'Small steps every day create extraordinary momentum.',
                positionX: 140,
                positionY: 160,
                width: 320,
                height: 130,
                styling: { fontFamily: 'Cormorant Garamond', fontSize: 22, color: '#292524', backgroundColor: '#FFFFFF', borderRadius: 12, borderColor: '#E7E5E4', borderWidth: 1, textAlign: 'center', shadow: true },
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <Quote className="w-3.5 h-3.5" />{t('studio.addQuote')}
          </button>
          <button
            type="button"
            onClick={() =>
              addElement({
                elementType: 'goal',
                content: 'Complete my top priority goal with weekly check-ins',
                positionX: 120,
                positionY: 220,
                width: 280,
                height: 115,
                styling: { fontFamily: 'DM Sans', fontSize: 15, color: '#292524', backgroundColor: '#EDE9FE', borderRadius: 12, borderColor: '#A78BFA', borderWidth: 1 },
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <Target className="w-3.5 h-3.5" />{t('studio.addGoal')}
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <Upload className="w-3.5 h-3.5" />{uploading ? 'Uploading...' : t('studio.uploadImage')}
          </button>

          <button
            type="button"
            onClick={() => setActiveToolPanel((p) => (p === 'imageUrl' ? 'none' : 'imageUrl'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <Link2 className="w-3.5 h-3.5" />{t('studio.imageUrl')}
          </button>

          <button
            type="button"
            onClick={() => setActiveToolPanel((p) => (p === 'stickers' ? 'none' : 'stickers'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <Sticker className="w-3.5 h-3.5" />{t('studio.stickers')}
          </button>

          <button
            type="button"
            onClick={() => setActiveToolPanel((p) => (p === 'bg' ? 'none' : 'bg'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            <Palette className="w-3.5 h-3.5" />{t('studio.backgrounds')}
          </button>
        </div>
      )}

      {/* Pop-down mini tool panel */}
      {!previewMode && activeToolPanel === 'bg' && (
        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-4 flex flex-wrap gap-2 no-print">
          {BOARD_BACKGROUNDS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setBackground(preset.background);
                setDirty(true);
              }}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium hover:border-[#A78BFA]"
            >
              <span className="w-5 h-5 rounded border border-stone-300" style={getBackgroundStyle(preset.background)} />
              {preset.label}
            </button>
          ))}
        </div>
      )}

      {!previewMode && activeToolPanel === 'stickers' && (
        <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-4 flex flex-wrap gap-3 no-print">
          {STICKERS.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() =>
                addElement({
                  elementType: 'sticker',
                  content: name,
                  positionX: 440,
                  positionY: 220,
                  width: 80,
                  height: 80,
                  styling: { color: '#A78BFA' },
                })
              }
              className="w-12 h-12 rounded-lg border border-stone-200 dark:border-stone-700 p-2.5 hover:border-[#A78BFA] flex items-center justify-center"
              aria-label={`Add ${name} sticker`}
            >
              <StickerIcon name={name} color="#A78BFA" />
            </button>
          ))}
        </div>
      )}

      {!previewMode && activeToolPanel === 'imageUrl' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const url = imageUrlInput.trim();
            if (!url.startsWith('http://') && !url.startsWith('https://')) {
              toast('Please enter a valid https:// or http:// image URL.', 'error');
              return;
            }
            addElement({
              elementType: 'image',
              content: url,
              positionX: 120,
              positionY: 90,
              width: 280,
              height: 200,
              styling: { borderRadius: 12, shadow: true },
            });
            setImageUrlInput('');
          }}
          className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-3 flex gap-2 no-print"
        >
          <input
            type="url"
            required
            placeholder="https://example.com/dream-image.jpg"
            value={imageUrlInput}
            onChange={(e) => setImageUrlInput(e.target.value)}
            className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-sm"
          />
          <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#6D28D9] text-white text-xs font-medium">
            Add Image
          </button>
        </form>
      )}

      {/* Workspace Area */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div
          className={`${previewMode ? 'xl:col-span-12' : 'xl:col-span-9'} bg-stone-200/60 dark:bg-[#0E0D10] border border-stone-200 dark:border-stone-800 rounded-xl p-4 overflow-auto flex justify-center min-h-[420px]`}
          onClick={() => setSelectedId(null)}
        >
          <div style={{ width: CANVAS_W * zoom, height: CANVAS_H * zoom, position: 'relative', flexShrink: 0 }}>
            <div
              ref={canvasRef}
              className="relative overflow-hidden shadow-lg origin-top-left"
              style={{
                width: CANVAS_W,
                height: CANVAS_H,
                transform: `scale(${zoom})`,
                ...getBackgroundStyle(background),
              }}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            >
              {elements.map((el) => {
                const isSel = selectedId === el.id && !previewMode;
                const s = el.styling || {};
                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => handlePointerDown(e, el, 'drag')}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!previewMode) setSelectedId(el.id);
                    }}
                    className={`absolute select-none touch-none ${previewMode ? '' : 'cursor-move'} ${
                      isSel ? 'ring-2 ring-[#6D28D9] ring-offset-1' : ''
                    }`}
                    style={{
                      left: el.positionX,
                      top: el.positionY,
                      width: el.width,
                      height: el.height,
                      zIndex: el.zIndex,
                      transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                      borderRadius: s.borderRadius ?? 0,
                      backgroundColor: el.elementType === 'image' || el.elementType === 'sticker' ? 'transparent' : s.backgroundColor || 'transparent',
                      border: s.borderWidth ? `${s.borderWidth}px solid ${s.borderColor || '#E7E5E4'}` : undefined,
                      boxShadow: s.shadow ? '0 10px 28px rgba(41,37,36,0.12)' : undefined,
                      opacity: s.opacity ?? 1,
                    }}
                  >
                    {el.elementType === 'image' ? (
                      <div className="w-full h-full overflow-hidden flex flex-col" style={{ borderRadius: s.borderRadius ?? 0 }}>
                        <img
                          src={el.content}
                          alt={s.caption || 'Vision photo'}
                          draggable={false}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover pointer-events-none"
                        />
                        {s.caption && (
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 py-2 text-xs text-white font-medium">
                            {s.caption}
                          </div>
                        )}
                      </div>
                    ) : el.elementType === 'sticker' ? (
                      <div className="w-full h-full p-2">
                        <StickerIcon name={el.content} color={s.color} />
                      </div>
                    ) : (
                      <div
                        className="w-full h-full flex items-center justify-center p-4 overflow-hidden break-words whitespace-pre-wrap"
                        style={{
                          fontFamily:
                            s.fontFamily === 'Cormorant Garamond'
                              ? 'var(--font-serif)'
                              : s.fontFamily === 'JetBrains Mono'
                                ? 'var(--font-mono)'
                                : s.fontFamily === 'Poppins'
                                  ? 'var(--font-display)'
                                  : 'var(--font-body)',
                          fontSize: s.fontSize ?? 18,
                          fontWeight: s.fontWeight ?? (el.elementType === 'text' ? '600' : '400'),
                          color: s.color || '#292524',
                          textAlign: s.textAlign || 'left',
                          fontStyle: el.elementType === 'quote' ? 'italic' : 'normal',
                          lineHeight: 1.35,
                        }}
                      >
                        <span className="w-full">{el.content}</span>
                      </div>
                    )}

                    {/* Resize Handle */}
                    {isSel && (
                      <div
                        onPointerDown={(e) => handlePointerDown(e, el, 'resize')}
                        className="absolute -bottom-1.5 -right-1.5 w-4 h-4 rounded-full bg-[#6D28D9] border-2 border-white cursor-nwse-resize touch-none"
                        aria-label="Resize element"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Inspector Sidebar */}
        {!previewMode && (
          <div className="xl:col-span-3 bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl p-4 space-y-4 no-print">
            {!selectedEl ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                Select any element on the canvas to edit text, colors, typography, rotation, size, or layer order. Drag to reposition and pull the corner dot to resize.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
                  <span className="text-xs font-semibold capitalize">{selectedEl.elementType} element</span>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => updateSelected({ zIndex: selectedEl.zIndex + 1 })} className="p-1.5 rounded hover:bg-stone-100 dark:hover:bg-stone-800" title="Bring forward">
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => updateSelected({ zIndex: Math.max(0, selectedEl.zIndex - 1) })} className="p-1.5 rounded hover:bg-stone-100 dark:hover:bg-stone-800" title="Send backward">
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={duplicateSelected} className="p-1.5 rounded hover:bg-stone-100 dark:hover:bg-stone-800" title={t('studio.duplicate')}>
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={deleteSelected} className="p-1.5 rounded text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40" title={t('studio.delete')}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {selectedEl.elementType !== 'image' && selectedEl.elementType !== 'sticker' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-stone-500 mb-1">Content</label>
                      <textarea
                        rows={3}
                        value={selectedEl.content}
                        onChange={(e) => updateSelected({ content: e.target.value })}
                        className="w-full px-2.5 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-xs focus:outline-none focus:ring-2 focus:ring-[#A78BFA]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-medium text-stone-500 mb-1">Font</label>
                        <select
                          value={selectedEl.styling?.fontFamily || 'DM Sans'}
                          onChange={(e) => updateSelectedStyle({ fontFamily: e.target.value })}
                          className="w-full px-2 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1C22] text-xs"
                        >
                          {FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-stone-500 mb-1">Size</label>
                        <input
                          type="number"
                          min={10}
                          max={72}
                          value={selectedEl.styling?.fontSize || 18}
                          onChange={(e) => updateSelectedStyle({ fontSize: Number(e.target.value) })}
                          className="w-full px-2 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-xs font-mono-tabular"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-500 mb-1">Text Color</label>
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_SWATCHES.map((c) => (
                          <button
                            key={`t-${c}`}
                            type="button"
                            onClick={() => updateSelectedStyle({ color: c })}
                            className={`w-6 h-6 rounded border ${selectedEl.styling?.color === c ? 'ring-2 ring-[#6D28D9]' : 'border-stone-300'}`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-stone-500 mb-1">Card Background</label>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateSelectedStyle({ backgroundColor: 'transparent' })}
                          className="px-2 py-1 text-[10px] rounded border border-stone-300"
                        >
                          Clear
                        </button>
                        {COLOR_SWATCHES.map((c) => (
                          <button
                            key={`b-${c}`}
                            type="button"
                            onClick={() => updateSelectedStyle({ backgroundColor: c })}
                            className={`w-6 h-6 rounded border ${selectedEl.styling?.backgroundColor === c ? 'ring-2 ring-[#6D28D9]' : 'border-stone-300'}`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {selectedEl.elementType === 'image' && (
                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-1">Caption</label>
                    <input
                      type="text"
                      value={selectedEl.styling?.caption || ''}
                      onChange={(e) => updateSelectedStyle({ caption: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-transparent text-xs"
                    />
                  </div>
                )}

                {selectedEl.elementType === 'sticker' && (
                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-1">Color</label>
                    <div className="flex flex-wrap gap-1.5">
                      {COLOR_SWATCHES.map((c) => (
                        <button
                          key={`s-${c}`}
                          type="button"
                          onClick={() => updateSelectedStyle({ color: c })}
                          className="w-6 h-6 rounded border border-stone-300"
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-1">Rotate ({Math.round(selectedEl.rotation || 0)}°)</label>
                    <input
                      type="range"
                      min={-30}
                      max={30}
                      value={selectedEl.rotation || 0}
                      onChange={(e) => updateSelected({ rotation: Number(e.target.value) })}
                      className="w-full accent-[#6D28D9]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-500 mb-1">Corners ({selectedEl.styling?.borderRadius || 0}px)</label>
                    <input
                      type="range"
                      min={0}
                      max={32}
                      value={selectedEl.styling?.borderRadius || 0}
                      onChange={(e) => updateSelectedStyle({ borderRadius: Number(e.target.value) })}
                      className="w-full accent-[#6D28D9]"
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Share Modal */}
      {shareOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 no-print">
          <div className="bg-white dark:bg-[#1F1C22] border border-stone-200 dark:border-stone-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Share Vision Board</h2>
              <button type="button" onClick={() => setShareOpen(false)} className="p-1 text-stone-500 hover:text-[#292524]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <p className="text-sm font-medium">Public read-only link</p>
                <p className="text-xs text-stone-500 dark:text-stone-400">Anyone with the link can view this board.</p>
              </div>
              <input
                type="checkbox"
                checked={sharePublic}
                onChange={(e) => void toggleShare(e.target.checked)}
                className="w-4 h-4 accent-[#6D28D9]"
              />
            </label>
            {sharePublic && shareUrl && (
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 px-3 py-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs font-mono-tabular"
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(shareUrl);
                    toast('Link copied to clipboard.', 'success');
                  }}
                  className="px-3 py-2 rounded-lg bg-[#6D28D9] text-white text-xs font-medium"
                >
                  Copy
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
