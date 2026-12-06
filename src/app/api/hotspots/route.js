import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthenticatedUser } from '@/lib/auth';

const COOKIE_NAME = 'karhutla_session';

function responseError(message, status) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    {
      status,
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}

function isValidDate(value) {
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

// GET: Mengambil daftar hotspot dengan filter dan pagination.
export async function GET(request) {
  const token = request.cookies.get(COOKIE_NAME)?.value;

  try {
    const user = await getAuthenticatedUser(token);

    if (!user) {
      return responseError('Autentikasi diperlukan.', 401);
    }

    const searchParams = request.nextUrl.searchParams;

    const regionIdParam = searchParams.get('region_id');
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');
    const confidenceMinParam = searchParams.get('confidence_min');
    const confidenceMaxParam = searchParams.get('confidence_max');
    const sourceParam = searchParams.get('source');
    const limitParam = searchParams.get('limit');
    const offsetParam = searchParams.get('offset');

    let regionId = null;
    let confidenceMin = null;
    let confidenceMax = null;

    if (regionIdParam !== null) {
      if (!/^[1-9]\d*$/.test(regionIdParam)) {
        return responseError('Filter ID wilayah tidak valid.', 400);
      }

      regionId = Number(regionIdParam);

      if (!Number.isSafeInteger(regionId)) {
        return responseError('Filter ID wilayah tidak valid.', 400);
      }
    }

    if (startDate !== null && !isValidDate(startDate)) {
      return responseError('Tanggal mulai tidak valid.', 400);
    }

    if (endDate !== null && !isValidDate(endDate)) {
      return responseError('Tanggal akhir tidak valid.', 400);
    }

    if (startDate && endDate && startDate > endDate) {
      return responseError(
        'Tanggal mulai tidak boleh melebihi tanggal akhir.',
        400
      );
    }

    if (confidenceMinParam !== null) {
      if (!/^(0|[1-9]\d*)$/.test(confidenceMinParam)) {
        return responseError('Confidence minimum tidak valid.', 400);
      }

      confidenceMin = Number(confidenceMinParam);

      if (confidenceMin > 100) {
        return responseError('Confidence minimum harus 0–100.', 400);
      }
    }

    if (confidenceMaxParam !== null) {
      if (!/^(0|[1-9]\d*)$/.test(confidenceMaxParam)) {
        return responseError('Confidence maksimum tidak valid.', 400);
      }

      confidenceMax = Number(confidenceMaxParam);

      if (confidenceMax > 100) {
        return responseError('Confidence maksimum harus 0–100.', 400);
      }
    }

    if (
      confidenceMin !== null &&
      confidenceMax !== null &&
      confidenceMin > confidenceMax
    ) {
      return responseError(
        'Confidence minimum tidak boleh melebihi maksimum.',
        400
      );
    }

    const source =
      typeof sourceParam === 'string' ? sourceParam.trim() : '';

    if (sourceParam !== null && (!source || source.length > 100)) {
      return responseError(
        'Filter source wajib diisi dan maksimal 100 karakter.',
        400
      );
    }

    let limit = 50;
    let offset = 0;

    if (limitParam !== null) {
      if (!/^[1-9]\d*$/.test(limitParam)) {
        return responseError('Limit tidak valid.', 400);
      }

      limit = Number(limitParam);

      if (!Number.isSafeInteger(limit) || limit > 100) {
        return responseError('Limit maksimal 100.', 400);
      }
    }

    if (offsetParam !== null) {
      if (!/^(0|[1-9]\d*)$/.test(offsetParam)) {
        return responseError('Offset tidak valid.', 400);
      }

      offset = Number(offsetParam);

      if (!Number.isSafeInteger(offset)) {
        return responseError('Offset tidak valid.', 400);
      }
    }

    const conditions = [];
    const values = [];

    if (regionId !== null) {
      values.push(regionId);
      conditions.push(`h.region_id = $${values.length}`);
    }

    if (startDate) {
      values.push(startDate);
      conditions.push(`h.detected_at >= $${values.length}::date`);
    }

    if (endDate) {
      values.push(endDate);
      conditions.push(
        `h.detected_at < ($${values.length}::date + INTERVAL '1 day')`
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
      conditions.length > 0
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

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

    return NextResponse.json(
      {
        success: true,
        message: 'Daftar hotspot berhasil diambil.',
        total,
        pagination: {
          limit,
          offset,
          returned: result.rowCount,
        },
        data: result.rows,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('Get hotspots error:', error);

    return responseError(
      'Terjadi kesalahan pada server.',
      500
    );
  }
}
