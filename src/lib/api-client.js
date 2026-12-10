// Pembantu fetch untuk komponen client. Semua error dilempar sebagai Error
// berpesan bahasa Indonesia agar bisa langsung ditampilkan.

export async function fetchJson(url) {
  let response;
  try {
    response = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
  } catch {
    throw new Error('Tidak dapat terhubung ke server.');
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    // body bukan JSON
  }

  if (!response.ok || !body || body.success === false) {
    const error = new Error(body?.message || 'Terjadi kesalahan saat mengambil data.');
    error.status = response.status;
    throw error;
  }

  return body;
}

// Mengambil seluruh halaman daftar (limit maks 100 per request) sampai habis atau maxItems.
export async function fetchAllPages(baseUrl, { maxItems = 500 } = {}) {
  const items = [];
  const sep = baseUrl.includes('?') ? '&' : '?';
  let offset = 0;

  while (items.length < maxItems) {
    const body = await fetchJson(`${baseUrl}${sep}limit=100&offset=${offset}`);
    items.push(...body.data);
    offset += body.data.length;
    if (body.data.length < 100 || (body.total != null && offset >= body.total)) break;
  }

  return items;
}
