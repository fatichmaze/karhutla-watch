// Pembatas percobaan login berbasis memori proses.
//
// Keterbatasan (sengaja, untuk prototipe): hitungan tersimpan di memori satu
// instance server. Pada deployment dengan banyak instance atau serverless,
// batas berlaku per instance. Untuk produksi sungguhan gunakan penyimpanan
// bersama (misalnya Redis).

const MAX_ENTRIES = 5000;

const buckets = new Map();

function prune(now) {
  if (buckets.size < MAX_ENTRIES) {
    return;
  }

  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) {
      buckets.delete(key);
    }
  }

  // Jika masih penuh (semua entri aktif), buang yang tertua.
  while (buckets.size >= MAX_ENTRIES) {
    buckets.delete(buckets.keys().next().value);
  }
}

// Apakah key sudah mencapai batas kegagalan pada jendela waktu berjalan?
export function checkRateLimit(key, max) {
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || entry.resetAt <= now) {
    return { limited: false, retryAfterSeconds: 0 };
  }

  if (entry.count >= max) {
    return {
      limited: true,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  return { limited: false, retryAfterSeconds: 0 };
}

// Mencatat satu kegagalan. Jendela dimulai pada kegagalan pertama.
export function registerFailure(key, windowMs) {
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || entry.resetAt <= now) {
    prune(now);
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }

  entry.count += 1;
}

export function resetRateLimit(key) {
  buckets.delete(key);
}
