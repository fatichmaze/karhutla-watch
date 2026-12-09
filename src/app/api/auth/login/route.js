import bcrypt from 'bcryptjs';
import pool from '@/lib/db';
import { createSession } from '@/lib/session';
import { getClientIp, isSameOriginRequest } from '@/lib/security';
import { errorResponse, jsonResponse, readJsonObject } from '@/lib/http';
import {
  checkRateLimit,
  registerFailure,
  resetRateLimit,
} from '@/lib/rate-limit';

// Cost factor yang sama dengan scripts/create-petugas.js.
const BCRYPT_COST = 12;

// Pembatasan percobaan GAGAL dalam satu jendela waktu.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES_PER_EMAIL = 10;
const MAX_FAILURES_PER_IP = 30;

const GENERIC_AUTH_ERROR = 'Email atau password salah.';

// Hash palsu dengan cost yang sama, dipakai agar waktu respons untuk email
// yang tidak terdaftar sama dengan email terdaftar (mencegah user enumeration
// lewat selisih waktu).
let dummyHashPromise;

function getDummyHash() {
  dummyHashPromise ??= bcrypt.hash(crypto.randomUUID(), BCRYPT_COST);

  return dummyHashPromise;
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return errorResponse('Asal request tidak diizinkan.', 403);
  }

  try {
    const parsed = await readJsonObject(request);

    if (parsed.error) {
      return parsed.error;
    }

    const body = parsed.body;

    const email =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';

    const password = typeof body.password === 'string' ? body.password : '';

    // bcrypt hanya memakai 72 BYTE pertama; hitung byte, bukan karakter.
    if (
      !email ||
      !password ||
      email.length > 254 ||
      Buffer.byteLength(password, 'utf8') > 72
    ) {
      return errorResponse(GENERIC_AUTH_ERROR, 400);
    }

    const emailKey = `login:email:${email}`;
    const ipKey = `login:ip:${getClientIp(request)}`;

    const emailLimit = checkRateLimit(emailKey, MAX_FAILURES_PER_EMAIL);
    const ipLimit = checkRateLimit(ipKey, MAX_FAILURES_PER_IP);

    if (emailLimit.limited || ipLimit.limited) {
      const retryAfter = Math.max(
        emailLimit.retryAfterSeconds,
        ipLimit.retryAfterSeconds
      );

      return errorResponse(
        'Terlalu banyak percobaan login. Coba lagi nanti.',
        429,
        { 'Retry-After': String(retryAfter) }
      );
    }

    const result = await pool.query(
      `SELECT id, name, email, password_hash, role, is_active
       FROM users
       WHERE lower(email) = $1
       LIMIT 1`,
      [email]
    );

    const user = result.rows[0];

    // Selalu jalankan bcrypt, termasuk saat user tidak ada.
    const passwordValid = await bcrypt.compare(
      password,
      user ? user.password_hash : await getDummyHash()
    );

    if (!user || user.role !== 'petugas' || !passwordValid) {
      registerFailure(emailKey, WINDOW_MS);
      registerFailure(ipKey, WINDOW_MS);

      return errorResponse(GENERIC_AUTH_ERROR, 401);
    }

    // Hanya diungkapkan setelah password terbukti benar.
    if (!user.is_active) {
      return errorResponse(
        'Akun tidak aktif. Hubungi administrator.',
        403
      );
    }

    resetRateLimit(emailKey);

    await createSession(user);

    return jsonResponse({
      success: true,
      message: 'Login berhasil.',
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error('Login error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}
