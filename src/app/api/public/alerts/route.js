import pool from '@/lib/db';
import { errorResponse, jsonResponse, PUBLIC_DISCLAIMER } from '@/lib/http';
import { ACTIVE_ALERT_CONDITION, PUBLIC_ALERT_COLUMNS } from '@/lib/alerts';
import { ALERT_LEVELS, parseIdText } from '@/lib/validators';

// GET (publik, tanpa autentikasi): Peringatan yang SEDANG AKTIF.
//
// Aktif = is_active = true, start_at <= sekarang, sekarang < end_at.
// Wilayah yang tidak muncul di sini dianggap berstatus "Normal"
// (status Normal tidak disimpan di database).
//
// Query: region_id, level. Urutan: Siaga lebih dulu, lalu yang berakhir
// paling cepat.
export async function GET(request) {
  try {
    const searchParams = request.nextUrl.searchParams;

    const regionIdParam = searchParams.get('region_id');
    const level = searchParams.get('level');

    let regionId = null;

    if (regionIdParam !== null) {
      const parsedId = parseIdText(regionIdParam);

      if (!parsedId.valid || !parsedId.inRange) {
        return errorResponse('Filter ID wilayah tidak valid.', 400);
      }

      regionId = parsedId.value;
    }

    if (level !== null && !ALERT_LEVELS.includes(level)) {
      return errorResponse('Filter level tidak valid.', 400);
    }

    const conditions = [ACTIVE_ALERT_CONDITION];
    const values = [];

    if (regionId !== null) {
      values.push(regionId);
      conditions.push(`a.region_id = $${values.length}`);
    }

    if (level !== null) {
      values.push(level);
      conditions.push(`a.level = $${values.length}`);
    }

    const result = await pool.query(
      `SELECT ${PUBLIC_ALERT_COLUMNS}
       FROM alerts a
       JOIN regions r ON r.id = a.region_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY (a.level = 'Siaga') DESC, a.end_at ASC, a.id ASC`,
      values
    );

    return jsonResponse({
      success: true,
      message: 'Daftar peringatan aktif berhasil diambil.',
      disclaimer: PUBLIC_DISCLAIMER,
      total: result.rowCount,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get public alerts error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}
