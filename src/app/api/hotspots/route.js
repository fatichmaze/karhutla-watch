import pool from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { errorResponse, jsonResponse } from '@/lib/http';
import {
  isValidDate,
  parseIdText,
  parsePagination,
} from '@/lib/validators';

// Hotspot bersifat IMPORT-ONLY (data satelit). Sengaja hanya ada handler GET:
// POST, PUT, PATCH, dan DELETE otomatis dijawab 405 oleh Next.js. Data masuk
// lewat scripts/import-firms.js, bukan lewat API.

function parseConfidenceBound(param, label) {
  if (!/^(0|[1-9]\d*)$/.test(param)) {
    return { error: `Confidence ${label} tidak valid.` };
  }

  const value = Number(param);

  if (value > 100) {
    return { error: `Confidence ${label} harus 0–100.` };
  }

  return { value };
}

// GET: Mengambil daftar hotspot dengan filter dan pagination.
// Filter tanggal memakai hari kalender WITA (Asia/Makassar), bukan zona waktu
// sesi database, sehingga hasilnya sama di server mana pun.
export async function GET(request) {
  try {
    const user = await authenticateRequest(request);

    if (!user) {
      return errorResponse('Autentikasi diperlukan.', 401);
    }

    const searchParams = request.nextUrl.searchParams;

    const regionIdParam = searchParams.get('region_id');
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');
    const confidenceMinParam = searchParams.get('confidence_min');
    const confidenceMaxParam = searchParams.get('confidence_max');
    const sourceParam = searchParams.get('source');

    let regionId = null;
    let confidenceMin = null;
    let confidenceMax = null;

    if (regionIdParam !== null) {
      const parsedId = parseIdText(regionIdParam);

      if (!parsedId.valid || !parsedId.inRange) {
        return errorResponse('Filter ID wilayah tidak valid.', 400);
      }

      regionId = parsedId.value;
    }

    if (startDate !== null && !isValidDate(startDate)) {
      return errorResponse('Tanggal mulai tidak valid.', 400);
    }

    if (endDate !== null && !isValidDate(endDate)) {
      return errorResponse('Tanggal akhir tidak valid.', 400);
    }

    if (startDate && endDate && startDate > endDate) {
      return errorResponse(
        'Tanggal mulai tidak boleh melebihi tanggal akhir.',
        400
      );
    }

    if (confidenceMinParam !== null) {
      const parsed = parseConfidenceBound(confidenceMinParam, 'minimum');

      if (parsed.error) {
        return errorResponse(parsed.error, 400);
      }

      confidenceMin = parsed.value;
    }

    if (confidenceMaxParam !== null) {
      const parsed = parseConfidenceBound(confidenceMaxParam, 'maksimum');

      if (parsed.error) {
        return errorResponse(parsed.error, 400);
      }

      confidenceMax = parsed.value;
    }

    if (
      confidenceMin !== null &&
      confidenceMax !== null &&
      confidenceMin > confidenceMax
    ) {
      return errorResponse(
        'Confidence minimum tidak boleh melebihi maksimum.',
        400
      );
    }

    const source = typeof sourceParam === 'string' ? sourceParam.trim() : '';

    if (sourceParam !== null && (!source || source.length > 100)) {
      return errorResponse(
        'Filter source wajib diisi dan maksimal 100 karakter.',
        400
      );
    }

    const pagination = parsePagination(searchParams);

    if (pagination.error) {
      return errorResponse(pagination.error, 400);
    }

    const { limit, offset } = pagination;

    const conditions = [];
    const values = [];

    if (regionId !== null) {
      values.push(regionId);
      conditions.push(`h.region_id = $${values.length}`);
    }

    if (startDate) {
      values.push(startDate);
      conditions.push(
        `h.detected_at >= (($${values.length}::date)::timestamp AT TIME ZONE 'Asia/Makassar')`
      );
    }

    if (endDate) {
      values.push(endDate);
      conditions.push(
        `h.detected_at < ((($${values.length}::date) + 1)::timestamp AT TIME ZONE 'Asia/Makassar')`
      );
    }

    if (confidenceMin !== null) {
      values.push(confidenceMin);
      conditions.push(`h.confidence >= $${values.length}`);
    }

    if (confidenceMax !== null) {
      values.push(confidenceMax);
      conditions.push(`h.confidence <= $${values.length}`);
    }

    if (source) {
      values.push(source);
      conditions.push(`h.source = $${values.length}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*)::integer AS total
       FROM hotspots h
       ${whereClause}`,
      values
    );

    const total = countResult.rows[0].total;

    const dataValues = [...values, limit, offset];

    const result = await pool.query(
      `SELECT
         h.id,
         h.latitude,
         h.longitude,
         h.detected_at,
         h.confidence,
         h.source,
         h.region_id,
         r.name AS region_name,
         h.created_at
       FROM hotspots h
       JOIN regions r ON r.id = h.region_id
       ${whereClause}
       ORDER BY h.detected_at DESC, h.id DESC
       LIMIT $${dataValues.length - 1}
       OFFSET $${dataValues.length}`,
      dataValues
    );

    return jsonResponse({
      success: true,
      message: 'Daftar hotspot berhasil diambil.',
      total,
      pagination: {
        limit,
        offset,
        returned: result.rowCount,
      },
      data: result.rows,
    });
  } catch (error) {
    console.error('Get hotspots error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}
