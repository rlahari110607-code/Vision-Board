import nodemailer from 'nodemailer';
import { and, eq, lte, lt, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { goals, notifications, reminders, users } from '../db/schema.ts';

function computeNextRunAt(frequency: string, current: Date): Date | null {
  const next = new Date(current.getTime());
  switch (frequency) {
    case 'daily':
    case 'checkin':
      next.setUTCDate(next.getUTCDate() + 1);
      return next;
    case 'weekly':
      next.setUTCDate(next.getUTCDate() + 7);
      return next;
    case 'once':
    case 'deadline':
    case 'milestone':
    default:
      return null;
  }
}

export function calculateInitialNextRun(
  reminderDate: string | null | undefined,
  reminderTime: string,
  frequency: string,
): Date {
  const now = new Date();
  const [hoursStr, minutesStr] = (reminderTime || '09:00').split(':');
  const hours = Math.min(23, Math.max(0, Number.parseInt(hoursStr || '9', 10) || 9));
  const minutes = Math.min(59, Math.max(0, Number.parseInt(minutesStr || '0', 10) || 0));

  if (reminderDate && /^\d{4}-\d{2}-\d{2}$/.test(reminderDate)) {
    const candidate = new Date(`${reminderDate}T${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00.000Z`);
    if (!Number.isNaN(candidate.getTime())) {
      return candidate;
    }
  }

  const candidate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hours, minutes, 0, 0));
  if (candidate.getTime() <= now.getTime() && (frequency === 'daily' || frequency === 'checkin')) {
    candidate.setUTCDate(candidate.getUTCDate() + 1);
  } else if (candidate.getTime() <= now.getTime() && frequency === 'weekly') {
    candidate.setUTCDate(candidate.getUTCDate() + 7);
  }
  return candidate;
}

function getEmailTransport() {
  const host = process.env['SMTP_HOST'];
  const user = process.env['SMTP_USER'];
  const pass = process.env['SMTP_PASS'];
  if (!host || !user || !pass) return null;
  const port = Number.parseInt(process.env['SMTP_PORT'] || '587', 10) || 587;
  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
}

export async function processDueReminders(): Promise<{ processed: number; errors: number }> {
  const now = new Date();
  let processed = 0;
  let errors = 0;

  try {
    // 1. Mark overdue goals dynamically
    const todayStr = now.toISOString().slice(0, 10);
    await db
      .update(goals)
      .set({ status: 'overdue', updatedAt: now })
      .where(
        and(
          lt(goals.deadline, todayStr),
          sql`${goals.status} IN ('not_started', 'in_progress')`,
        ),
      );

    // 2. Fetch due active reminders
    const dueReminders = await db
      .select({
        reminder: reminders,
        userEmail: users.email,
        userName: users.fullName,
        emailRemindersEnabled: users.emailRemindersEnabled,
      })
      .from(reminders)
      .innerJoin(users, eq(reminders.userId, users.id))
      .where(
        and(
          eq(reminders.isActive, true),
          lte(reminders.nextRunAt, now),
          lt(reminders.retryCount, 3),
        ),
      )
      .limit(50);

    const mailer = getEmailTransport();
    const mailFrom = process.env['SMTP_FROM'] || process.env['SMTP_USER'] || 'no-reply@dreavique.app';

    for (const row of dueReminders) {
      const rem = row.reminder;
      const runSlot = rem.nextRunAt.toISOString().slice(0, 16);
      const dedupeKey = `rem:${rem.id}:${runSlot}`;

      try {
        let emailSent = false;
        const wantsEmail = rem.notificationType === 'email' || rem.notificationType === 'all';
        if (wantsEmail && row.emailRemindersEnabled && mailer && row.userEmail) {
          await mailer.sendMail({
            from: mailFrom,
            to: row.userEmail,
            subject: `DREAVIQUE Reminder: ${rem.title}`,
            text: `${rem.message || 'Take one intentional step toward your goal today.'}\n\nFrequency: ${rem.frequency}\nOpen DREAVIQUE to update your progress.`,
          });
          emailSent = true;
        }

        await db
          .insert(notifications)
          .values({
            userId: rem.userId,
            reminderId: rem.id,
            dedupeKey,
            title: rem.title,
            message: rem.message || 'Time for your scheduled goal check-in.',
            type: rem.frequency === 'deadline' ? 'deadline' : rem.frequency === 'milestone' ? 'milestone' : 'reminder',
            isRead: false,
            emailSent,
          })
          .onConflictDoNothing({ target: notifications.dedupeKey });

        const nextRun = computeNextRunAt(rem.frequency, rem.nextRunAt);
        if (nextRun && nextRun.getTime() <= now.getTime()) {
          // Advance past current time for missed recurring runs
          while (nextRun.getTime() <= now.getTime()) {
            const stepped = computeNextRunAt(rem.frequency, nextRun);
            if (!stepped) break;
            nextRun.setTime(stepped.getTime());
          }
        }

        await db
          .update(reminders)
          .set({
            lastRunAt: now,
            nextRunAt: nextRun ?? rem.nextRunAt,
            isActive: nextRun !== null,
            retryCount: 0,
            lastError: null,
          })
          .where(eq(reminders.id, rem.id));

        processed += 1;
      } catch (err) {
        errors += 1;
        console.error('Failed to process reminder:', rem.id, err);
        const backoffMinutes = Math.pow(2, rem.retryCount) * 5;
        const retryAt = new Date(now.getTime() + backoffMinutes * 60_000);
        await db
          .update(reminders)
          .set({
            retryCount: rem.retryCount + 1,
            lastError: 'Delivery failed; scheduled retry.',
            nextRunAt: retryAt,
          })
          .where(eq(reminders.id, rem.id));
      }
    }
  } catch (err) {
    console.error('Reminder scheduler cycle error:', err);
  }

  return { processed, errors };
}

let schedulerTimer: NodeJS.Timeout | null = null;
let initialTimer: NodeJS.Timeout | null = null;

export function startReminderScheduler() {
  if (schedulerTimer || initialTimer) return;
  // Delay initial run so DB connects lazily after server startup
  initialTimer = setTimeout(() => {
    void processDueReminders();
    schedulerTimer = setInterval(() => {
      void processDueReminders();
    }, 60_000);
  }, 20_000);
}
