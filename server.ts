import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import { and, desc, eq, asc, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  activities,
  boardElements,
  checkIns,
  goals,
  milestones,
  notifications,
  quotes,
  reminders,
  uploads,
  users,
  visionBoards,
  type BoardBackground,
  type ElementStyling,
} from './src/db/schema.ts';
import { getOrCreateUser } from './src/db/users.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { calculateInitialNextRun, processDueReminders, startReminderScheduler } from './src/lib/reminder-scheduler.ts';
import { VISION_TEMPLATES } from './src/lib/templates.ts';

const app = express();
app.use(express.json({ limit: '4mb' }));

// Security headers for iframe compatibility
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB max
  fileFilter: (_req, file, cb) => {
    const allowed = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    if (allowed.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PNG, JPEG, WebP, or GIF images are allowed.'));
    }
  },
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/api/uploads/') || trimmed.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function resolveCurrentUser(req: AuthRequest) {
  const decoded = req.user!;
  return getOrCreateUser(
    decoded.uid,
    decoded.email ?? '',
    typeof decoded.name === 'string' ? decoded.name : undefined,
    typeof decoded.picture === 'string' ? decoded.picture : undefined,
  );
}

async function logActivity(userId: number, activityType: string, description: string) {
  try {
    await db.insert(activities).values({ userId, activityType, description });
  } catch (err) {
    console.error('Activity log error:', err);
  }
}

function handleError(res: Response, err: unknown, fallback = 'Request failed. Please try again.') {
  console.error('API Error:', err);
  res.status(500).json({ error: fallback });
}

// --- Public Health ---
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'dreavique', emailConfigured: Boolean(process.env['SMTP_HOST'] && process.env['SMTP_USER'] && process.env['SMTP_PASS']) });
});

// --- Profile / Me ---
const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  preferredLanguage: z.enum(['en', 'te', 'hi', 'ta']).optional(),
  themePreference: z.enum(['light', 'dark']).optional(),
  emailRemindersEnabled: z.boolean().optional(),
  browserRemindersEnabled: z.boolean().optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  avatarUrl: z.string().trim().max(500).nullable().optional(),
});

app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    res.json({
      user: {
        id: user.id,
        uid: user.uid,
        fullName: user.fullName,
        email: user.email,
        preferredLanguage: user.preferredLanguage,
        avatarUrl: user.avatarUrl,
        themePreference: user.themePreference,
        emailRemindersEnabled: user.emailRemindersEnabled,
        browserRemindersEnabled: user.browserRemindersEnabled,
        timezone: user.timezone,
        createdAt: user.createdAt,
      },
      emailConfigured: Boolean(process.env['SMTP_HOST'] && process.env['SMTP_USER'] && process.env['SMTP_PASS']),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load profile.');
  }
});

app.patch('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const parsed = profileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update data.' });
      return;
    }
    if (parsed.data.avatarUrl !== undefined && !isSafeImageUrl(parsed.data.avatarUrl)) {
      res.status(400).json({ error: 'Avatar URL must use http, https, or a local upload.' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update profile.');
  }
});

// --- Dashboard Summary ---
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const todayStr = new Date().toISOString().slice(0, 10);

    const [userBoards, userGoals, userReminders, userActivities, unreadRows, favoriteQuotes] = await Promise.all([
      db.select().from(visionBoards).where(eq(visionBoards.userId, user.id)).orderBy(desc(visionBoards.updatedAt)).limit(6),
      db.select().from(goals).where(eq(goals.userId, user.id)).orderBy(asc(goals.deadline)),
      db.select().from(reminders).where(and(eq(reminders.userId, user.id), eq(reminders.isActive, true))).orderBy(asc(reminders.nextRunAt)).limit(10),
      db.select().from(activities).where(eq(activities.userId, user.id)).orderBy(desc(activities.createdAt)).limit(8),
      db.select({ id: notifications.id }).from(notifications).where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false))),
      db.select().from(quotes).where(and(eq(quotes.userId, user.id), eq(quotes.isFavorite, true))).orderBy(desc(quotes.createdAt)).limit(5),
    ]);

    // Sync overdue display dynamically
    const normalizedGoals = userGoals.map((g) => ({
      ...g,
      effectiveStatus:
        g.status !== 'completed' && g.status !== 'on_hold' && g.deadline < todayStr ? 'overdue' : g.status,
    }));

    const totalGoals = normalizedGoals.length;
    const completedGoals = normalizedGoals.filter((g) => g.effectiveStatus === 'completed').length;
    const activeGoals = normalizedGoals.filter((g) => g.effectiveStatus === 'in_progress').length;
    const overdueGoals = normalizedGoals.filter((g) => g.effectiveStatus === 'overdue').length;
    const overallProgress =
      totalGoals > 0 ? Math.round(normalizedGoals.reduce((acc, g) => acc + g.progress, 0) / totalGoals) : 0;

    const upcomingDeadlines = normalizedGoals
      .filter((g) => g.effectiveStatus !== 'completed')
      .slice(0, 5);

    const todayReminders = userReminders.filter((r) => {
      const runDate = r.nextRunAt.toISOString().slice(0, 10);
      return runDate === todayStr || r.frequency === 'daily' || r.frequency === 'checkin';
    });

    let primaryBoardPreview = null;
    if (userBoards[0]) {
      const previewElements = await db
        .select()
        .from(boardElements)
        .where(eq(boardElements.boardId, userBoards[0].id))
        .orderBy(asc(boardElements.zIndex));
      primaryBoardPreview = { ...userBoards[0], elements: previewElements };
    }

    res.json({
      stats: {
        totalGoals,
        completedGoals,
        activeGoals,
        overdueGoals,
        totalBoards: userBoards.length,
        overallProgress,
        unreadNotifications: unreadRows.length,
      },
      primaryBoardPreview,
      recentBoards: userBoards,
      upcomingDeadlines,
      todayReminders,
      recentActivities: userActivities,
      favoriteQuotes,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load dashboard.');
  }
});

// --- Vision Boards ---
const backgroundSchema = z.object({
  type: z.enum(['solid', 'gradient', 'pattern']),
  value: z.string().max(400),
});

const elementSchema = z.object({
  id: z.string().optional(),
  elementType: z.enum(['text', 'image', 'quote', 'sticker', 'goal']),
  content: z.string().max(4000),
  positionX: z.number().min(-500).max(4000),
  positionY: z.number().min(-500).max(4000),
  width: z.number().min(32).max(2000),
  height: z.number().min(28).max(2000),
  rotation: z.number().min(-180).max(180).optional(),
  styling: z.record(z.string(), z.unknown()).optional(),
  zIndex: z.number().int().min(0).max(500).optional(),
});

const createBoardSchema = z.object({
  title: z.string().trim().min(1).max(140),
  description: z.string().trim().max(500).optional(),
  templateId: z.string().trim().max(64).optional(),
  background: backgroundSchema.optional(),
});

app.get('/api/boards', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const boards = await db
      .select()
      .from(visionBoards)
      .where(eq(visionBoards.userId, user.id))
      .orderBy(desc(visionBoards.updatedAt));

    const boardIds = boards.map((b) => b.id);
    const allElements = boardIds.length
      ? await db
          .select()
          .from(boardElements)
          .where(inArray(boardElements.boardId, boardIds))
          .orderBy(asc(boardElements.zIndex))
      : [];

    const byBoard = new Map<string, typeof allElements>();
    for (const el of allElements) {
      const list = byBoard.get(el.boardId) ?? [];
      list.push(el);
      byBoard.set(el.boardId, list);
    }

    res.json({
      boards: boards.map((b) => ({
        ...b,
        elements: byBoard.get(b.id) ?? [],
      })),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load vision boards.');
  }
});

app.post('/api/boards', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const parsed = createBoardSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid board title.' });
      return;
    }

    const template = parsed.data.templateId
      ? VISION_TEMPLATES.find((t) => t.id === parsed.data.templateId)
      : undefined;

    const background: BoardBackground =
      parsed.data.background ?? template?.background ?? { type: 'solid', value: '#FFF9F0' };

    const [created] = await db
      .insert(visionBoards)
      .values({
        userId: user.id,
        title: parsed.data.title,
        description: parsed.data.description ?? '',
        templateId: template?.id ?? 'blank',
        background,
        layoutData: {},
        isPublic: false,
      })
      .returning();

    let createdElements: (typeof boardElements.$inferSelect)[] = [];
    if (template && template.elements.length > 0) {
      createdElements = await db
        .insert(boardElements)
        .values(
          template.elements.map((el) => ({
            boardId: created.id,
            elementType: el.elementType,
            content: el.content,
            positionX: el.positionX,
            positionY: el.positionY,
            width: el.width,
            height: el.height,
            rotation: el.rotation ?? 0,
            styling: el.styling,
            zIndex: el.zIndex,
          })),
        )
        .returning();
    }

    await logActivity(user.id, 'board_created', `Created vision board "${created.title}"`);
    res.status(201).json({ board: { ...created, elements: createdElements } });
  } catch (err) {
    handleError(res, err, 'Failed to create vision board.');
  }
});

app.get('/api/boards/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const boardId = String(req.params.id);
    if (!UUID_REGEX.test(boardId)) {
      res.status(400).json({ error: 'Invalid board ID.' });
      return;
    }
    const [board] = await db
      .select()
      .from(visionBoards)
      .where(and(eq(visionBoards.id, boardId), eq(visionBoards.userId, user.id)))
      .limit(1);

    if (!board) {
      res.status(404).json({ error: 'Vision board not found.' });
      return;
    }

    const elements = await db
      .select()
      .from(boardElements)
      .where(eq(boardElements.boardId, board.id))
      .orderBy(asc(boardElements.zIndex));

    res.json({ board: { ...board, elements } });
  } catch (err) {
    handleError(res, err, 'Failed to load vision board.');
  }
});

app.patch('/api/boards/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const boardId = String(req.params.id);
    if (!UUID_REGEX.test(boardId)) {
      res.status(400).json({ error: 'Invalid board ID.' });
      return;
    }
    const patchSchema = z.object({
      title: z.string().trim().min(1).max(140).optional(),
      description: z.string().trim().max(500).optional(),
      background: backgroundSchema.optional(),
      isPublic: z.boolean().optional(),
    });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid board update payload.' });
      return;
    }

    const [updated] = await db
      .update(visionBoards)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(and(eq(visionBoards.id, boardId), eq(visionBoards.userId, user.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Vision board not found.' });
      return;
    }

    res.json({ board: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update vision board.');
  }
});

app.put('/api/boards/:id/elements', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const boardId = String(req.params.id);
    if (!UUID_REGEX.test(boardId)) {
      res.status(400).json({ error: 'Invalid board ID.' });
      return;
    }

    const bodySchema = z.object({
      title: z.string().trim().min(1).max(140).optional(),
      background: backgroundSchema.optional(),
      elements: z.array(elementSchema).max(120),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid board layout data.' });
      return;
    }

    for (const el of parsed.data.elements) {
      if (el.elementType === 'image' && !isSafeImageUrl(el.content)) {
        res.status(400).json({ error: 'Image elements must use valid http, https, or uploaded URLs.' });
        return;
      }
    }

    const [board] = await db
      .select()
      .from(visionBoards)
      .where(and(eq(visionBoards.id, boardId), eq(visionBoards.userId, user.id)))
      .limit(1);

    if (!board) {
      res.status(404).json({ error: 'Vision board not found.' });
      return;
    }

    const savedElements = await db.transaction(async (tx) => {
      await tx.delete(boardElements).where(eq(boardElements.boardId, boardId));

      let inserted: (typeof boardElements.$inferSelect)[] = [];
      if (parsed.data.elements.length > 0) {
        inserted = await tx
          .insert(boardElements)
          .values(
            parsed.data.elements.map((el, index) => ({
              boardId,
              elementType: el.elementType,
              content: el.content,
              positionX: el.positionX,
              positionY: el.positionY,
              width: el.width,
              height: el.height,
              rotation: el.rotation ?? 0,
              styling: (el.styling ?? {}) as ElementStyling,
              zIndex: el.zIndex ?? index + 1,
            })),
          )
          .returning();
      }

      await tx
        .update(visionBoards)
        .set({
          ...(parsed.data.title ? { title: parsed.data.title } : {}),
          ...(parsed.data.background ? { background: parsed.data.background } : {}),
          updatedAt: new Date(),
        })
        .where(eq(visionBoards.id, boardId));

      return inserted;
    });

    res.json({ elements: savedElements, savedAt: new Date().toISOString() });
  } catch (err) {
    handleError(res, err, 'Failed to autosave vision board.');
  }
});

app.post('/api/boards/:id/share', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const boardId = String(req.params.id);
    if (!UUID_REGEX.test(boardId)) {
      res.status(400).json({ error: 'Invalid board ID.' });
      return;
    }

    const shareSchema = z.object({ isPublic: z.boolean() });
    const parsed = shareSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid share setting.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(visionBoards)
      .where(and(eq(visionBoards.id, boardId), eq(visionBoards.userId, user.id)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Vision board not found.' });
      return;
    }

    const shareToken = existing.shareToken ?? crypto.randomBytes(16).toString('hex');
    const [updated] = await db
      .update(visionBoards)
      .set({
        isPublic: parsed.data.isPublic,
        shareToken,
        updatedAt: new Date(),
      })
      .where(eq(visionBoards.id, boardId))
      .returning();

    res.json({
      isPublic: updated.isPublic,
      shareToken: updated.shareToken,
    });
  } catch (err) {
    handleError(res, err, 'Failed to update share settings.');
  }
});

app.delete('/api/boards/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const boardId = String(req.params.id);
    if (!UUID_REGEX.test(boardId)) {
      res.status(400).json({ error: 'Invalid board ID.' });
      return;
    }
    const [deleted] = await db
      .delete(visionBoards)
      .where(and(eq(visionBoards.id, boardId), eq(visionBoards.userId, user.id)))
      .returning();

    if (!deleted) {
      res.status(404).json({ error: 'Vision board not found.' });
      return;
    }

    await logActivity(user.id, 'board_deleted', `Removed vision board "${deleted.title}"`);
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete vision board.');
  }
});

// Public shared board view (zero PII)
app.get('/api/shared/:token', async (req: Request, res: Response) => {
  try {
    const token = String(req.params.token).trim();
    if (!token || token.length < 16 || token.length > 80) {
      res.status(404).json({ error: 'Shared board not found.' });
      return;
    }
    const [board] = await db
      .select({
        id: visionBoards.id,
        title: visionBoards.title,
        description: visionBoards.description,
        background: visionBoards.background,
        isPublic: visionBoards.isPublic,
        updatedAt: visionBoards.updatedAt,
      })
      .from(visionBoards)
      .where(and(eq(visionBoards.shareToken, token), eq(visionBoards.isPublic, true)))
      .limit(1);

    if (!board) {
      res.status(404).json({ error: 'This shared vision board is private or does not exist.' });
      return;
    }

    const elements = await db
      .select()
      .from(boardElements)
      .where(eq(boardElements.boardId, board.id))
      .orderBy(asc(boardElements.zIndex));

    res.json({ board: { ...board, elements } });
  } catch (err) {
    handleError(res, err, 'Failed to load shared board.');
  }
});

// --- Image Uploads ---
app.post('/api/uploads', requireAuth, (req: AuthRequest, res: Response) => {
  upload.single('file')(req, res, async (err: unknown) => {
    if (err) {
      const msg = err instanceof Error ? err.message : 'Invalid file upload.';
      res.status(400).json({ error: msg });
      return;
    }
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select an image file to upload.' });
        return;
      }
      const user = await resolveCurrentUser(req);
      const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
      const [saved] = await db
        .insert(uploads)
        .values({
          userId: user.id,
          filename: safeName,
          mimeType: file.mimetype,
          dataBase64: file.buffer.toString('base64'),
          sizeBytes: file.size,
        })
        .returning({ id: uploads.id, filename: uploads.filename, mimeType: uploads.mimeType, sizeBytes: uploads.sizeBytes });

      res.status(201).json({
        upload: saved,
        url: `/api/uploads/${saved.id}`,
      });
    } catch (uploadErr) {
      handleError(res, uploadErr, 'Failed to save uploaded image.');
    }
  });
});

app.get('/api/uploads/:id', async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid upload ID.' });
      return;
    }
    const [file] = await db.select().from(uploads).where(eq(uploads.id, id)).limit(1);
    if (!file) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    const buffer = Buffer.from(file.dataBase64, 'base64');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(buffer);
  } catch (err) {
    handleError(res, err, 'Failed to retrieve image.');
  }
});

// --- Goals & Milestones ---
const goalSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(2000).optional(),
  category: z.enum(['career', 'health', 'finance', 'education', 'travel', 'personal', 'relationships', 'creativity']),
  boardId: z.string().nullable().optional(),
  imageUrl: z.string().trim().max(500).nullable().optional(),
  priority: z.enum(['low', 'medium', 'high']),
  status: z.enum(['not_started', 'in_progress', 'completed', 'overdue', 'on_hold']).optional(),
  progress: z.number().int().min(0).max(100).optional(),
  startDate: z.string().regex(DATE_REGEX),
  deadline: z.string().regex(DATE_REGEX),
  notes: z.string().trim().max(4000).optional(),
});

app.get('/api/goals', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const todayStr = new Date().toISOString().slice(0, 10);
    const userGoals = await db
      .select()
      .from(goals)
      .where(eq(goals.userId, user.id))
      .orderBy(desc(goals.createdAt));

    const goalIds = userGoals.map((g) => g.id);
    const goalMilestones = goalIds.length
      ? await db.select().from(milestones).where(inArray(milestones.goalId, goalIds)).orderBy(asc(milestones.createdAt))
      : [];

    const msMap = new Map<string, typeof goalMilestones>();
    for (const ms of goalMilestones) {
      const arr = msMap.get(ms.goalId) ?? [];
      arr.push(ms);
      msMap.set(ms.goalId, arr);
    }

    res.json({
      goals: userGoals.map((g) => ({
        ...g,
        status:
          g.status !== 'completed' && g.status !== 'on_hold' && g.deadline < todayStr ? 'overdue' : g.status,
        milestones: msMap.get(g.id) ?? [],
      })),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load goals.');
  }
});

app.post('/api/goals', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const parsed = goalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required goal fields with valid dates.' });
      return;
    }
    if (parsed.data.deadline < parsed.data.startDate) {
      res.status(400).json({ error: 'Target deadline must be on or after the start date.' });
      return;
    }
    if (!isSafeImageUrl(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Cover image must be a valid http, https, or uploaded image URL.' });
      return;
    }
    let validBoardId: string | null = null;
    if (parsed.data.boardId && UUID_REGEX.test(parsed.data.boardId)) {
      const [board] = await db
        .select({ id: visionBoards.id })
        .from(visionBoards)
        .where(and(eq(visionBoards.id, parsed.data.boardId), eq(visionBoards.userId, user.id)))
        .limit(1);
      validBoardId = board?.id ?? null;
    }

    const progress = parsed.data.status === 'completed' ? 100 : parsed.data.progress ?? 0;
    const status = progress === 100 ? 'completed' : parsed.data.status ?? (progress > 0 ? 'in_progress' : 'not_started');

    const [created] = await db
      .insert(goals)
      .values({
        userId: user.id,
        boardId: validBoardId,
        title: parsed.data.title,
        description: parsed.data.description ?? '',
        category: parsed.data.category,
        imageUrl: parsed.data.imageUrl || null,
        priority: parsed.data.priority,
        status,
        progress,
        startDate: parsed.data.startDate,
        deadline: parsed.data.deadline,
        notes: parsed.data.notes ?? '',
      })
      .returning();

    await logActivity(user.id, 'goal_created', `Added goal "${created.title}"`);
    res.status(201).json({ goal: { ...created, milestones: [] } });
  } catch (err) {
    handleError(res, err, 'Failed to create goal.');
  }
});

app.patch('/api/goals/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const goalId = String(req.params.id);
    if (!UUID_REGEX.test(goalId)) {
      res.status(400).json({ error: 'Invalid goal ID.' });
      return;
    }
    const parsed = goalSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid goal update data.' });
      return;
    }
    if (parsed.data.imageUrl !== undefined && !isSafeImageUrl(parsed.data.imageUrl)) {
      res.status(400).json({ error: 'Cover image URL is invalid.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(goals)
      .where(and(eq(goals.id, goalId), eq(goals.userId, user.id)))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }

    const nextProgress =
      parsed.data.status === 'completed'
        ? 100
        : parsed.data.progress !== undefined
          ? parsed.data.progress
          : existing.progress;

    const nextStatus =
      nextProgress === 100
        ? 'completed'
        : parsed.data.status ?? existing.status;

    const [updated] = await db
      .update(goals)
      .set({
        ...parsed.data,
        progress: nextProgress,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(goals.id, goalId), eq(goals.userId, user.id)))
      .returning();

    if (existing.status !== 'completed' && updated.status === 'completed') {
      await logActivity(user.id, 'goal_completed', `Completed goal "${updated.title}"`);
      await db
        .insert(notifications)
        .values({
          userId: user.id,
          dedupeKey: `goal-complete:${updated.id}:${new Date().toISOString().slice(0, 10)}`,
          title: 'Goal Achieved',
          message: `Congratulations on completing "${updated.title}"!`,
          type: 'achievement',
        })
        .onConflictDoNothing({ target: notifications.dedupeKey });
    }

    const ms = await db.select().from(milestones).where(eq(milestones.goalId, updated.id)).orderBy(asc(milestones.createdAt));
    res.json({ goal: { ...updated, milestones: ms } });
  } catch (err) {
    handleError(res, err, 'Failed to update goal.');
  }
});

app.delete('/api/goals/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const goalId = String(req.params.id);
    if (!UUID_REGEX.test(goalId)) {
      res.status(400).json({ error: 'Invalid goal ID.' });
      return;
    }
    const [deleted] = await db
      .delete(goals)
      .where(and(eq(goals.id, goalId), eq(goals.userId, user.id)))
      .returning();

    if (!deleted) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }
    await logActivity(user.id, 'goal_deleted', `Deleted goal "${deleted.title}"`);
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete goal.');
  }
});

async function recalcGoalProgressFromMilestones(goalId: string, userId: number) {
  const allMs = await db.select().from(milestones).where(eq(milestones.goalId, goalId));
  if (allMs.length === 0) return;
  const completedCount = allMs.filter((m) => m.isCompleted).length;
  const pct = Math.round((completedCount / allMs.length) * 100);
  const status = pct === 100 ? 'completed' : pct > 0 ? 'in_progress' : 'not_started';
  await db
    .update(goals)
    .set({ progress: pct, status, updatedAt: new Date() })
    .where(and(eq(goals.id, goalId), eq(goals.userId, userId)));
}

app.post('/api/goals/:id/milestones', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const goalId = String(req.params.id);
    if (!UUID_REGEX.test(goalId)) {
      res.status(400).json({ error: 'Invalid goal ID.' });
      return;
    }
    const msSchema = z.object({
      title: z.string().trim().min(1).max(160),
      description: z.string().trim().max(500).optional(),
      deadline: z.string().regex(DATE_REGEX).nullable().optional(),
    });
    const parsed = msSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid milestone title.' });
      return;
    }
    const [goal] = await db
      .select()
      .from(goals)
      .where(and(eq(goals.id, goalId), eq(goals.userId, user.id)))
      .limit(1);
    if (!goal) {
      res.status(404).json({ error: 'Goal not found.' });
      return;
    }
    const [created] = await db
      .insert(milestones)
      .values({
        goalId,
        title: parsed.data.title,
        description: parsed.data.description ?? '',
        deadline: parsed.data.deadline || null,
      })
      .returning();

    await recalcGoalProgressFromMilestones(goalId, user.id);
    res.status(201).json({ milestone: created });
  } catch (err) {
    handleError(res, err, 'Failed to add milestone.');
  }
});

app.patch('/api/milestones/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const msId = String(req.params.id);
    if (!UUID_REGEX.test(msId)) {
      res.status(400).json({ error: 'Invalid milestone ID.' });
      return;
    }
    const [existing] = await db
      .select({ ms: milestones, goalUserId: goals.userId, goalTitle: goals.title })
      .from(milestones)
      .innerJoin(goals, eq(milestones.goalId, goals.id))
      .where(eq(milestones.id, msId))
      .limit(1);

    if (!existing || existing.goalUserId !== user.id) {
      res.status(404).json({ error: 'Milestone not found.' });
      return;
    }

    const bodySchema = z.object({
      title: z.string().trim().min(1).max(160).optional(),
      isCompleted: z.boolean().optional(),
      deadline: z.string().regex(DATE_REGEX).nullable().optional(),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid milestone update.' });
      return;
    }

    const [updated] = await db
      .update(milestones)
      .set({
        ...parsed.data,
        ...(parsed.data.isCompleted !== undefined
          ? { completedAt: parsed.data.isCompleted ? new Date() : null }
          : {}),
      })
      .where(eq(milestones.id, msId))
      .returning();

    await recalcGoalProgressFromMilestones(existing.ms.goalId, user.id);
    if (parsed.data.isCompleted && !existing.ms.isCompleted) {
      await logActivity(user.id, 'milestone_completed', `Completed milestone "${updated.title}"`);
    }
    res.json({ milestone: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update milestone.');
  }
});

app.delete('/api/milestones/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const msId = String(req.params.id);
    if (!UUID_REGEX.test(msId)) {
      res.status(400).json({ error: 'Invalid milestone ID.' });
      return;
    }
    const [existing] = await db
      .select({ ms: milestones, goalUserId: goals.userId })
      .from(milestones)
      .innerJoin(goals, eq(milestones.goalId, goals.id))
      .where(eq(milestones.id, msId))
      .limit(1);

    if (!existing || existing.goalUserId !== user.id) {
      res.status(404).json({ error: 'Milestone not found.' });
      return;
    }

    await db.delete(milestones).where(eq(milestones.id, msId));
    await recalcGoalProgressFromMilestones(existing.ms.goalId, user.id);
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete milestone.');
  }
});

// --- Reminders ---
const reminderSchema = z.object({
  goalId: z.string().nullable().optional(),
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().max(500).optional(),
  reminderDate: z.string().regex(DATE_REGEX).nullable().optional(),
  reminderTime: z.string().regex(/^\d{2}:\d{2}$/),
  frequency: z.enum(['once', 'daily', 'weekly', 'deadline', 'milestone', 'checkin']),
  notificationType: z.enum(['in_app', 'browser', 'email', 'all']),
  timezone: z.string().trim().max(64).optional(),
  isActive: z.boolean().optional(),
});

app.get('/api/reminders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const list = await db
      .select()
      .from(reminders)
      .where(eq(reminders.userId, user.id))
      .orderBy(asc(reminders.nextRunAt));
    res.json({ reminders: list });
  } catch (err) {
    handleError(res, err, 'Failed to load reminders.');
  }
});

app.post('/api/reminders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const parsed = reminderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete the reminder title, time, and frequency.' });
      return;
    }
    let validGoalId: string | null = null;
    if (parsed.data.goalId && UUID_REGEX.test(parsed.data.goalId)) {
      const [goal] = await db
        .select({ id: goals.id })
        .from(goals)
        .where(and(eq(goals.id, parsed.data.goalId), eq(goals.userId, user.id)))
        .limit(1);
      validGoalId = goal?.id ?? null;
    }

    const nextRunAt = calculateInitialNextRun(
      parsed.data.reminderDate,
      parsed.data.reminderTime,
      parsed.data.frequency,
    );

    const [created] = await db
      .insert(reminders)
      .values({
        userId: user.id,
        goalId: validGoalId,
        title: parsed.data.title,
        message: parsed.data.message ?? '',
        reminderDate: parsed.data.reminderDate || null,
        reminderTime: parsed.data.reminderTime,
        frequency: parsed.data.frequency,
        notificationType: parsed.data.notificationType,
        timezone: parsed.data.timezone || user.timezone || 'UTC',
        isActive: parsed.data.isActive ?? true,
        nextRunAt,
      })
      .returning();

    await logActivity(user.id, 'reminder_created', `Scheduled reminder "${created.title}"`);
    res.status(201).json({ reminder: created });
  } catch (err) {
    handleError(res, err, 'Failed to create reminder.');
  }
});

app.patch('/api/reminders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const remId = String(req.params.id);
    if (!UUID_REGEX.test(remId)) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    const parsed = reminderSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reminder update.' });
      return;
    }
    const [existing] = await db
      .select()
      .from(reminders)
      .where(and(eq(reminders.id, remId), eq(reminders.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Reminder not found.' });
      return;
    }

    const nextRunAt =
      parsed.data.reminderDate !== undefined || parsed.data.reminderTime !== undefined || parsed.data.frequency !== undefined
        ? calculateInitialNextRun(
            parsed.data.reminderDate ?? existing.reminderDate,
            parsed.data.reminderTime ?? existing.reminderTime,
            parsed.data.frequency ?? existing.frequency,
          )
        : existing.nextRunAt;

    const [updated] = await db
      .update(reminders)
      .set({ ...parsed.data, nextRunAt, retryCount: 0 })
      .where(and(eq(reminders.id, remId), eq(reminders.userId, user.id)))
      .returning();

    res.json({ reminder: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update reminder.');
  }
});

app.delete('/api/reminders/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const remId = String(req.params.id);
    if (!UUID_REGEX.test(remId)) {
      res.status(400).json({ error: 'Invalid reminder ID.' });
      return;
    }
    await db.delete(reminders).where(and(eq(reminders.id, remId), eq(reminders.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete reminder.');
  }
});

// --- Notifications ---
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const list = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(100);
    res.json({ notifications: list });
  } catch (err) {
    handleError(res, err, 'Failed to load notifications.');
  }
});

app.post('/api/notifications/process', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const result = await processDueReminders();
    res.json(result);
  } catch (err) {
    handleError(res, err, 'Failed to process due reminders.');
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const id = String(req.params.id);
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
      .returning();
    res.json({ notification: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update notification.');
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, user.id));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to mark notifications read.');
  }
});

app.delete('/api/notifications/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const id = String(req.params.id);
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid notification ID.' });
      return;
    }
    await db.delete(notifications).where(and(eq(notifications.id, id), eq(notifications.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete notification.');
  }
});

// --- Analytics ---
app.get('/api/analytics', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const todayStr = new Date().toISOString().slice(0, 10);

    const [userGoals, userBoards] = await Promise.all([
      db.select().from(goals).where(eq(goals.userId, user.id)),
      db.select({ id: visionBoards.id }).from(visionBoards).where(eq(visionBoards.userId, user.id)),
    ]);

    const goalIds = userGoals.map((g) => g.id);
    const allMilestones = goalIds.length
      ? await db.select().from(milestones).where(inArray(milestones.goalId, goalIds))
      : [];

    const normalized = userGoals.map((g) => ({
      ...g,
      effectiveStatus:
        g.status !== 'completed' && g.status !== 'on_hold' && g.deadline < todayStr ? 'overdue' : g.status,
    }));

    const total = normalized.length;
    const completed = normalized.filter((g) => g.effectiveStatus === 'completed').length;
    const active = normalized.filter((g) => g.effectiveStatus === 'in_progress').length;
    const pending = normalized.filter((g) => g.effectiveStatus === 'not_started').length;
    const overdue = normalized.filter((g) => g.effectiveStatus === 'overdue').length;
    const onHold = normalized.filter((g) => g.effectiveStatus === 'on_hold').length;
    const achievementPct = total > 0 ? Math.round(normalized.reduce((sum, g) => sum + g.progress, 0) / total) : 0;

    // Category breakdown
    const catMap = new Map<string, { category: string; total: number; completed: number; avgProgress: number; sumProgress: number }>();
    for (const g of normalized) {
      const entry = catMap.get(g.category) ?? { category: g.category, total: 0, completed: 0, avgProgress: 0, sumProgress: 0 };
      entry.total += 1;
      entry.sumProgress += g.progress;
      if (g.effectiveStatus === 'completed') entry.completed += 1;
      catMap.set(g.category, entry);
    }
    const categoryProgress = Array.from(catMap.values()).map((c) => ({
      category: c.category,
      total: c.total,
      completed: c.completed,
      progress: Math.round(c.sumProgress / c.total),
    }));

    // Monthly progress (last 6 months based on goal updated/created dates)
    const now = new Date();
    const monthlyProgress = Array.from({ length: 6 }, (_, idx) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - idx), 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short' });
      const createdInMonth = normalized.filter((g) => g.createdAt.toISOString().slice(0, 7) === key).length;
      const completedInMonth = normalized.filter(
        (g) => g.effectiveStatus === 'completed' && g.updatedAt.toISOString().slice(0, 7) === key,
      ).length;
      return { month: label, created: createdInMonth, completed: completedInMonth };
    });

    // Weekly activity (last 7 days)
    const weeklyProgress = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(now.getTime() - (6 - idx) * 86_400_000);
      const dayKey = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', { weekday: 'short' });
      const updatedCount = normalized.filter((g) => g.updatedAt.toISOString().slice(0, 10) === dayKey).length;
      const msDone = allMilestones.filter((m) => m.completedAt && m.completedAt.toISOString().slice(0, 10) === dayKey).length;
      return { day: label, updates: updatedCount + msDone };
    });

    const completedMilestones = allMilestones.filter((m) => m.isCompleted).length;

    const badges = [
      { id: 'first-board', label: 'Visionary', earned: userBoards.length >= 1, requirement: 'Create your first vision board' },
      { id: 'first-goal', label: 'Goal Setter', earned: total >= 1, requirement: 'Add your first goal' },
      { id: 'five-goals', label: 'Planner', earned: total >= 5, requirement: 'Track 5 goals' },
      { id: 'first-milestone', label: 'Step Taker', earned: completedMilestones >= 1, requirement: 'Complete a milestone' },
      { id: 'first-complete', label: 'Achiever', earned: completed >= 1, requirement: 'Complete a goal' },
      { id: 'three-complete', label: 'Momentum', earned: completed >= 3, requirement: 'Complete 3 goals' },
    ];

    res.json({
      summary: {
        total,
        completed,
        active,
        pending,
        overdue,
        onHold,
        achievementPct,
        completedMilestones,
        totalMilestones: allMilestones.length,
        totalBoards: userBoards.length,
      },
      statusBreakdown: [
        { name: 'Completed', value: completed, color: '#16A34A' },
        { name: 'In Progress', value: active, color: '#A78BFA' },
        { name: 'Not Started', value: pending, color: '#A8A29E' },
        { name: 'Overdue', value: overdue, color: '#DC2626' },
        { name: 'On Hold', value: onHold, color: '#D97706' },
      ].filter((s) => s.value > 0),
      categoryProgress,
      monthlyProgress,
      weeklyProgress,
      badges,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load analytics.');
  }
});

// --- Calendar ---
app.get('/api/calendar', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const [userGoals, userReminders] = await Promise.all([
      db.select().from(goals).where(eq(goals.userId, user.id)),
      db.select().from(reminders).where(eq(reminders.userId, user.id)),
    ]);

    const goalIds = userGoals.map((g) => g.id);
    const allMilestones = goalIds.length
      ? await db.select().from(milestones).where(inArray(milestones.goalId, goalIds))
      : [];

    const goalMap = new Map(userGoals.map((g) => [g.id, g]));

    const events = [
      ...userGoals.map((g) => ({
        id: `goal-${g.id}`,
        date: g.deadline,
        type: g.status === 'completed' ? 'completed' : 'goal',
        title: g.title,
        details: g.description || g.category,
        status: g.status,
        progress: g.progress,
        priority: g.priority,
        entityId: g.id,
      })),
      ...allMilestones
        .filter((m) => m.deadline)
        .map((m) => ({
          id: `ms-${m.id}`,
          date: m.deadline as string,
          type: m.isCompleted ? 'completed' : 'milestone',
          title: m.title,
          details: goalMap.get(m.goalId)?.title || 'Milestone',
          status: m.isCompleted ? 'completed' : 'pending',
          entityId: m.id,
        })),
      ...userReminders
        .filter((r) => r.isActive)
        .map((r) => ({
          id: `rem-${r.id}`,
          date: r.reminderDate || r.nextRunAt.toISOString().slice(0, 10),
          type: 'reminder',
          title: r.title,
          details: `${r.reminderTime} · ${r.frequency}`,
          status: r.isActive ? 'active' : 'paused',
          entityId: r.id,
        })),
    ];

    res.json({ events });
  } catch (err) {
    handleError(res, err, 'Failed to load calendar events.');
  }
});

// --- Quotes & Check-ins ---
const quoteSchema = z.object({
  quoteText: z.string().trim().min(1).max(600),
  author: z.string().trim().max(120).optional(),
  isFavorite: z.boolean().optional(),
  isAffirmation: z.boolean().optional(),
});

app.get('/api/quotes', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const list = await db.select().from(quotes).where(eq(quotes.userId, user.id)).orderBy(desc(quotes.createdAt));
    res.json({ quotes: list });
  } catch (err) {
    handleError(res, err, 'Failed to load quotes.');
  }
});

app.post('/api/quotes', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const parsed = quoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid quote or affirmation.' });
      return;
    }
    const [created] = await db
      .insert(quotes)
      .values({
        userId: user.id,
        quoteText: parsed.data.quoteText,
        author: parsed.data.author || 'Personal Note',
        isFavorite: parsed.data.isFavorite ?? false,
        isAffirmation: parsed.data.isAffirmation ?? false,
      })
      .returning();
    res.status(201).json({ quote: created });
  } catch (err) {
    handleError(res, err, 'Failed to save quote.');
  }
});

app.patch('/api/quotes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const id = String(req.params.id);
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid quote ID.' });
      return;
    }
    const parsed = quoteSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid quote update.' });
      return;
    }
    const [updated] = await db
      .update(quotes)
      .set(parsed.data)
      .where(and(eq(quotes.id, id), eq(quotes.userId, user.id)))
      .returning();
    res.json({ quote: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update quote.');
  }
});

app.delete('/api/quotes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const id = String(req.params.id);
    if (!UUID_REGEX.test(id)) {
      res.status(400).json({ error: 'Invalid quote ID.' });
      return;
    }
    await db.delete(quotes).where(and(eq(quotes.id, id), eq(quotes.userId, user.id)));
    res.json({ ok: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete quote.');
  }
});

app.get('/api/check-ins', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const list = await db
      .select()
      .from(checkIns)
      .where(eq(checkIns.userId, user.id))
      .orderBy(desc(checkIns.createdAt))
      .limit(30);
    res.json({ checkIns: list });
  } catch (err) {
    handleError(res, err, 'Failed to load check-ins.');
  }
});

app.post('/api/check-ins', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveCurrentUser(req);
    const schema = z.object({
      mood: z.enum(['focused', 'inspired', 'calm', 'determined', 'grateful', 'tired']),
      note: z.string().trim().max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete your check-in.' });
      return;
    }
    const todayStr = new Date().toISOString().slice(0, 10);
    const [created] = await db
      .insert(checkIns)
      .values({
        userId: user.id,
        mood: parsed.data.mood,
        note: parsed.data.note,
        checkInDate: todayStr,
      })
      .returning();
    await logActivity(user.id, 'daily_checkin', `Logged daily goal check-in (${parsed.data.mood})`);
    res.status(201).json({ checkIn: created });
  } catch (err) {
    handleError(res, err, 'Failed to save check-in.');
  }
});

// --- Server Boot & Vite Middleware ---
async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT']) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`DREAVIQUE server running on http://0.0.0.0:${port}`);
    startReminderScheduler();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
