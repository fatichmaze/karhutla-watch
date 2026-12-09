import {
  ALERT_LEVELS,
  isPositiveInt4,
  parseDateTimeWithOffset,
} from '@/lib/validators';

// Definisi "peringatan aktif" (satu-satunya sumber kebenaran, dipakai di
// semua query): is_active = TRUE, start_at <= sekarang, sekarang < end_at.
export const ACTIVE_ALERT_CONDITION =
  '(a.is_active AND a.start_at <= NOW() AND NOW() < a.end_at)';

// Kolom untuk API administratif.
export const ADMIN_ALERT_COLUMNS = `
  a.id,
  a.title,
  a.message,
  a.region_id,
  r.name AS region_name,
  a.level,
  a.start_at,
  a.end_at,
  a.is_active,
  ${ACTIVE_ALERT_CONDITION} AS is_currently_active,
  a.is_simulation,
  a.created_by,
  u.name AS created_by_name,
  a.created_at,
  a.updated_at`;

// Kolom untuk API publik: tanpa data internal (pembuat, status internal,
// waktu audit). is_simulation sengaja dibuka agar UI dapat melabelinya.
export const PUBLIC_ALERT_COLUMNS = `
  a.id,
  a.title,
  a.message,
  a.level,
  a.region_id,
  r.name AS region_name,
  a.start_at,
  a.end_at,
  a.is_simulation`;

const TIME_FORMAT_HINT =
  'harus berformat ISO 8601 lengkap dengan zona waktu, misalnya 2026-12-09T08:00:00+08:00 atau 2026-12-09T00:00:00Z.';

// Memvalidasi body POST/PATCH peringatan.
//   partial = false (POST)  : title, message, region_id, level, end_at wajib.
//   partial = true  (PATCH) : semua opsional, tetapi minimal satu harus ada.
// Mengembalikan { error } atau { values } yang hanya berisi field yang dikirim,
// dalam bentuk yang sudah dinormalisasi (start_at / end_at berupa Date).
export function parseAlertInput(body, { partial }) {
  const values = {};

  const has = (key) => body[key] !== undefined;

  if (has('title') || !partial) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';

    if (!title || title.length > 200) {
      return { error: 'Judul wajib diisi dan maksimal 200 karakter.' };
    }

    values.title = title;
  }

  if (has('message') || !partial) {
    const message = typeof body.message === 'string' ? body.message.trim() : '';

    if (!message || message.length > 5000) {
      return {
        error: 'Isi peringatan wajib diisi dan maksimal 5000 karakter.',
      };
    }

    values.message = message;
  }

  if (has('region_id') || !partial) {
    if (!isPositiveInt4(body.region_id)) {
      return { error: 'ID wilayah tidak valid.' };
    }

    values.region_id = body.region_id;
  }

  if (has('level') || !partial) {
    if (!ALERT_LEVELS.includes(body.level)) {
      return { error: 'Tingkat peringatan harus Waspada atau Siaga.' };
    }

    values.level = body.level;
  }

  // start_at opsional pada POST (bawaan: sekarang).
  if (has('start_at')) {
    const startAt = parseDateTimeWithOffset(body.start_at);

    if (!startAt) {
      return { error: `Waktu mulai ${TIME_FORMAT_HINT}` };
    }

    values.start_at = startAt;
  }

  if (has('end_at') || !partial) {
    const endAt = parseDateTimeWithOffset(body.end_at);

    if (!endAt) {
      return { error: `Waktu berakhir ${TIME_FORMAT_HINT}` };
    }

    values.end_at = endAt;
  }

  if (has('is_active')) {
    if (typeof body.is_active !== 'boolean') {
      return { error: 'Penanda aktif tidak valid.' };
    }

    values.is_active = body.is_active;
  }

  if (has('is_simulation')) {
    if (typeof body.is_simulation !== 'boolean') {
      return { error: 'Penanda simulasi tidak valid.' };
    }

    values.is_simulation = body.is_simulation;
  }

  if (partial && Object.keys(values).length === 0) {
    return {
      error:
        'Tidak ada perubahan yang diminta. Sertakan salah satu: title, message, region_id, level, start_at, end_at, is_active, is_simulation.',
    };
  }

  return { values };
}
