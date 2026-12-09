import { NextResponse } from 'next/server';

// Semua respons API: tidak boleh di-cache dan tidak boleh di-sniff tipenya.
const BASE_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export const PUBLIC_DISCLAIMER =
  'Prototipe akademik. Bukan sistem peringatan dini resmi dan bukan prediksi kebakaran.';

export function jsonResponse(body, { status = 200, headers } = {}) {
  return NextResponse.json(body, {
    status,
    headers: { ...BASE_HEADERS, ...headers },
  });
}

export function errorResponse(message, status, headers) {
  return jsonResponse({ success: false, message }, { status, headers });
}

// Membaca body JSON yang harus berupa objek.
// Mengembalikan { body } atau { error } (Response siap kirim).
export async function readJsonObject(request) {
  let body;

  try {
    body = await request.json();
  } catch {
    return { error: errorResponse('Format request tidak valid.', 400) };
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: errorResponse('Format request tidak valid.', 400) };
  }

  return { body };
}
