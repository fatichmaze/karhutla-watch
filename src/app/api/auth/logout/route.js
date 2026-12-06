import { NextResponse } from 'next/server';
import { deleteSession } from '@/lib/session';
import { isSameOriginRequest } from '@/lib/security';

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { success: false, message: 'Asal request tidak diizinkan.' },
      {
        status: 403,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }

  try {
    await deleteSession();

    return NextResponse.json(
      {
        success: true,
        message: 'Logout berhasil.',
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('Logout error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Gagal melakukan logout.',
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