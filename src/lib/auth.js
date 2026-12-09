import pool from '@/lib/db';
import { COOKIE_NAME, verifySession } from '@/lib/session';

// Memvalidasi token session dan memastikan akun MASIH berhak mengakses
// API administratif: terdaftar di database, berperan petugas, dan aktif.
// Pemeriksaan ke database dilakukan pada setiap request, sehingga akun yang
// dihapus atau dinonaktifkan langsung kehilangan akses meski token belum
// kedaluwarsa.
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
      `SELECT id, name, email, role, is_active
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [userId]
    );

    const user = result.rows[0];

    if (!user || user.role !== 'petugas' || user.is_active !== true) {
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

// Membaca cookie session dari request lalu memvalidasinya.
// Mengembalikan data petugas atau null jika tidak terautentikasi.
export async function authenticateRequest(request) {
  const token = request.cookies.get(COOKIE_NAME)?.value;

  return getAuthenticatedUser(token);
}
