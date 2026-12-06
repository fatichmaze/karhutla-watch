import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';

const COOKIE_NAME = 'karhutla_session';

export async function GET(request) {
  const token = request.cookies.get(COOKIE_NAME)?.value;

  try {
    const user = await getAuthenticatedUser(token);

    return NextResponse.json({
      success: true,
      authenticated: Boolean(user),
      user,
    });
  } catch (error) {
    console.error('Session check error:', error);

    return NextResponse.json(
      {
        success: false,
        authenticated: false,
        user: null,
        message: 'Gagal memeriksa session.',
      },
      { status: 500 }
    );
  }
}