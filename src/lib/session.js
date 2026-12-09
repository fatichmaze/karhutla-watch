import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

export const COOKIE_NAME = 'karhutla_session';
const SESSION_DURATION = 8 * 60 * 60;

const secret = process.env.SESSION_SECRET;

if (!secret || new TextEncoder().encode(secret).length < 32) {
  throw new Error(
    'SESSION_SECRET tidak tersedia atau panjangnya kurang dari 32 byte.'
  );
}

const secretKey = new TextEncoder().encode(secret);

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: SESSION_DURATION,
};

export async function createSession(user) {
  const token = await new SignJWT({
    name: user.name,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(secretKey);

  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, token, cookieOptions);
}

export async function verifySession(token) {
  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, secretKey, {
      algorithms: ['HS256'],
    });

    if (
      !payload.sub ||
      typeof payload.name !== 'string' ||
      payload.role !== 'petugas'
    ) {
      return null;
    }

    const id = Number(payload.sub);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return null;
    }

    return {
      id,
      name: payload.name,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export async function deleteSession() {
  const cookieStore = await cookies();

  cookieStore.set(COOKIE_NAME, '', {
    ...cookieOptions,
    maxAge: 0,
  });
}