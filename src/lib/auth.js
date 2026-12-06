
import pool from '@/lib/db';
import { verifySession } from '@/lib/session';

export async function getAuthenticatedUser(token) {
  const session = await verifySession(token);

  if (!session) {
    return null;
  }

  const userId = Number(session.id);

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return null;
  }

  try {
    const result = await pool.query(
      `SELECT id, name, email, role
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );

    const user = result.rows[0];

    if (!user || user.role !== 'petugas') {
      return null;
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };
  } catch (error) {
    console.error('Authentication database check failed:', error);
    throw error;
  }
}
