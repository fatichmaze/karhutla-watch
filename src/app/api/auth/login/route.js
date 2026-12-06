import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import pool from '@/lib/db';
import { createSession } from '@/lib/session';
import { isSameOriginRequest } from '@/lib/security';

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { success: false, message: 'Asal request tidak diizinkan.' },
      { status: 403 }
    );
  }

  try {
    let body;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: 'Format request tidak valid.' },
        { status: 400 }
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { success: false, message: 'Format request tidak valid.' },
        { status: 400 }
      );
    }

    const email =
      typeof body.email === 'string'
        ? body.email.trim().toLowerCase()
        : '';

    const password =
      typeof body.password === 'string'
        ? body.password
        : '';

    if (
      !email ||
      !password ||
      email.length > 254 ||
      password.length > 72
    ) {
      return NextResponse.json(
        { success: false, message: 'Email atau password salah.' },
        { status: 400 }
      );
    }

    const result = await pool.query(
      `SELECT id, name, email, password_hash, role
       FROM users
       WHERE lower(email) = $1
       LIMIT 1`,
      [email]
    );

    const user = result.rows[0];

    if (!user || user.role !== 'petugas') {
      return NextResponse.json(
        { success: false, message: 'Email atau password salah.' },
        { status: 401 }
      );
    }

    const passwordValid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordValid) {
      return NextResponse.json(
        { success: false, message: 'Email atau password salah.' },
        { status: 401 }
      );
    }

    await createSession(user);

    return NextResponse.json(
      {
        success: true,
        message: 'Login berhasil.',
        user: {
          id: user.id,
          name: user.name,
          role: user.role,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('Login error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Terjadi kesalahan pada server.',
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
