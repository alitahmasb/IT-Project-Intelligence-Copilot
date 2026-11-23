import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';

export type DbUser = typeof users.$inferSelect;

const ALLOWED_ROLES = new Set([
  'ProjectMember',
  'ProjectManager',
  'DepartmentManager',
  'Executive',
  'SystemAdmin',
]);

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string
): Promise<DbUser> {
  try {
    const safeName = displayName?.trim() || email.split('@')[0] || 'User';
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: safeName,
        role: 'Executive',
        department: 'Enterprise IT',
        organization: 'Headquarters',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: safeName,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Failed to sync user record:', error);
    throw new Error('Unable to synchronize user profile.', { cause: error });
  }
}

export async function updateUserProfile(
  uid: string,
  role: string,
  department: string
): Promise<DbUser | null> {
  if (!ALLOWED_ROLES.has(role)) {
    throw new Error('Unsupported role value.');
  }
  try {
    const [updated] = await db
      .update(users)
      .set({
        role,
        department: department.trim() || 'Enterprise IT',
      })
      .where(eq(users.uid, uid))
      .returning();

    return updated ?? null;
  } catch (error) {
    console.error('Failed to update user profile:', error);
    throw new Error('Unable to update user profile.', { cause: error });
  }
}
