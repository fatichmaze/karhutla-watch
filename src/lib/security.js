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