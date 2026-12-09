// Perlindungan CSRF untuk request yang mengubah data: browser selalu
// menyertakan header Origin pada request lintas-origin dan pada fetch
// non-GET, sehingga request tanpa Origin atau dengan Origin berbeda ditolak.
export function isSameOriginRequest(request) {
  const origin = request.headers.get('origin');

  if (!origin) {
    return false;
  }

  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);

    return originUrl.origin === requestUrl.origin;
  } catch {
    return false;
  }
}

// Alamat klien untuk pembatasan percobaan login. Header X-Forwarded-For
// hanya dapat dipercaya jika aplikasi berada di belakang proxy tepercaya
// (misalnya Vercel) yang menimpanya.
export function getClientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');

  if (forwarded) {
    const first = forwarded.split(',')[0].trim();

    if (first) {
      return first;
    }
  }

  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}
