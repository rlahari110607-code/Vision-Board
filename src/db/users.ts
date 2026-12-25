import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  fullName?: string,
  avatarUrl?: string,
) {
  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing[0]) {
      const updatedEmail = email || existing[0].email;
      const shouldUpdateAvatar = Boolean(avatarUrl && !existing[0].avatarUrl);
      if (updatedEmail !== existing[0].email || shouldUpdateAvatar) {
        const updated = await db
          .update(users)
          .set({
            email: updatedEmail,
            ...(shouldUpdateAvatar ? { avatarUrl } : {}),
            updatedAt: new Date(),
          })
          .where(eq(users.uid, uid))
          .returning();
        return updated[0];
      }
      return existing[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email: email || `${uid}@dreavique.app`,
        fullName: fullName?.trim() || (email ? email.split('@')[0] : 'Dreamer'),
        avatarUrl: avatarUrl || null,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || `${uid}@dreavique.app`,
          updatedAt: new Date(),
        },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to load user profile. Please try again.', { cause: error });
  }
}
