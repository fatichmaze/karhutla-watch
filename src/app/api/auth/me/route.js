import { authenticateRequest } from '@/lib/auth';
import { jsonResponse } from '@/lib/http';

export async function GET(request) {
  try {
    const user = await authenticateRequest(request);

    return jsonResponse({
      success: true,
      authenticated: Boolean(user),
      user,
    });
  } catch (error) {
    console.error('Session check error:', error);

    return jsonResponse(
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
