// Konstanta domain dan fungsi validasi yang dipakai bersama oleh seluruh API.

// Batas nilai INTEGER PostgreSQL. ID di atas batas ini tidak mungkin ada,
// dan jika dikirim ke query akan memicu error 22003 (menjadi HTTP 500).
export const INT4_MAX = 2147483647;

export const INCIDENT_STATUSES = [
  'Dilaporkan',
  'Diverifikasi',
  'Dalam Penanganan',
  'Selesai',
  'Ditolak',
];

// Hanya status ini yang boleh dipublikasikan ke publik.
export const PUBLISHABLE_STATUSES = [
  'Diverifikasi',
  'Dalam Penanganan',
  'Selesai',
];

export const SEVERITIES = ['Rendah', 'Sedang', 'Tinggi'];

export const ALERT_LEVELS = ['Waspada', 'Siaga'];

// Kotak pembatas kasar Sulawesi Selatan (dengan margin). Hanya untuk
// menangkap salah ketik koordinat, misalnya lupa tanda minus pada lintang
// selatan. Batas wilayah yang presisi ditentukan oleh region_id.
export const SULSEL_BOUNDS = {
  minLatitude: -8.0,
  maxLatitude: -1.5,
  minLongitude: 116.5,
  maxLongitude: 123.5,
};

export function isWithinSulselBounds(latitude, longitude) {
  return (
    latitude >= SULSEL_BOUNDS.minLatitude &&
    latitude <= SULSEL_BOUNDS.maxLatitude &&
    longitude >= SULSEL_BOUNDS.minLongitude &&
    longitude <= SULSEL_BOUNDS.maxLongitude
  );
}

// Untuk nilai JSON (angka) yang harus berupa ID INTEGER PostgreSQL.
export function isPositiveInt4(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= INT4_MAX;
}

// Untuk ID yang datang sebagai teks (path atau query string).
// valid   : berbentuk bilangan bulat positif tanpa nol di depan.
// inRange : muat dalam INTEGER PostgreSQL, sehingga aman dikirim ke query.
export function parseIdText(text) {
  if (typeof text !== 'string' || !/^[1-9]\d*$/.test(text)) {
    return { valid: false, inRange: false };
  }

  const value = Number(text);

  if (!Number.isSafeInteger(value) || value > INT4_MAX) {
    return { valid: true, inRange: false };
  }

  return { valid: true, inRange: true, value };
}

export function isValidDate(value) {
  if (typeof value !== 'string') {
    return false;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

// Tanggal hari ini (YYYY-MM-DD) menurut WITA, zona waktu Sulawesi Selatan.
export function todayInMakassar() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

// Mengurai waktu ISO 8601 yang WAJIB menyertakan zona waktu (Z atau +08:00).
// Waktu tanpa zona ditolak agar tidak ditafsirkan berbeda oleh server dan DB.
// Mengembalikan objek Date, atau null jika tidak valid.
export function parseDateTimeWithOffset(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const pattern =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

  if (!pattern.test(value)) {
    return null;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

// 'true' / 'false' pada query string. Selain itu mengembalikan null.
export function parseBooleanParam(text) {
  if (text === 'true') {
    return true;
  }

  if (text === 'false') {
    return false;
  }

  return null;
}

// Pagination: limit (1..maxLimit) dan offset (>= 0).
// Mengembalikan { limit, offset } atau { error } berisi pesan untuk klien.
export function parsePagination(
  searchParams,
  { defaultLimit = 50, maxLimit = 100 } = {}
) {
  const limitParam = searchParams.get('limit');
  const offsetParam = searchParams.get('offset');

  let limit = defaultLimit;
  let offset = 0;

  if (limitParam !== null) {
    if (!/^[1-9]\d*$/.test(limitParam)) {
      return { error: 'Limit tidak valid.' };
    }

    limit = Number(limitParam);

    if (!Number.isSafeInteger(limit) || limit > maxLimit) {
      return { error: `Limit maksimal ${maxLimit}.` };
    }
  }

  if (offsetParam !== null) {
    if (!/^(0|[1-9]\d*)$/.test(offsetParam)) {
      return { error: 'Offset tidak valid.' };
    }

    offset = Number(offsetParam);

    if (!Number.isSafeInteger(offset)) {
      return { error: 'Offset tidak valid.' };
    }
  }

  return { limit, offset };
}

// Meloloskan karakter khusus LIKE agar pencarian bersifat literal.
export function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}
