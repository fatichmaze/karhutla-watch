import pool from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { isSameOriginRequest } from '@/lib/security';
import { errorResponse, jsonResponse, readJsonObject } from '@/lib/http';
import { findSulselLocalRegion, REGION_NOT_FOUND_MESSAGE } from '@/lib/regions';
import {
  ACTIVE_ALERT_CONDITION,
  ADMIN_ALERT_COLUMNS,
  parseAlertInput,
} from '@/lib/alerts';
import {
  ALERT_LEVELS,
  parseBooleanParam,
  parseIdText,
  parsePagination,
} from '@/lib/validators';

// GET: Daftar peringatan (administratif), termasuk yang nonaktif/kedaluwarsa.
//
// Query: region_id, level, is_active (flag di database),
//        active (true = sedang aktif sekarang, false = tidak sedang aktif),
//        limit (default 50, maks 100), offset.
export async function GET(request) {
  try {
    const user = await authenticateRequest(request);

    if (!user) {
      return errorResponse('Autentikasi diperlukan.', 401);
    }

    const searchParams = request.nextUrl.searchParams;

    const regionIdParam = searchParams.get('region_id');
    const level = searchParams.get('level');
    const isActiveParam = searchParams.get('is_active');
    const activeParam = searchParams.get('active');

    let regionId = null;
    let isActive = null;
    let active = null;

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

    if (isActiveParam !== null) {
      isActive = parseBooleanParam(isActiveParam);

      if (isActive === null) {
        return errorResponse('Filter is_active harus true atau false.', 400);
      }
    }

    if (activeParam !== null) {
      active = parseBooleanParam(activeParam);

      if (active === null) {
        return errorResponse('Filter active harus true atau false.', 400);
      }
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
      conditions.push(`a.region_id = $${values.length}`);
    }

    if (level !== null) {
      values.push(level);
      conditions.push(`a.level = $${values.length}`);
    }

    if (isActive !== null) {
      values.push(isActive);
      conditions.push(`a.is_active = $${values.length}`);
    }

    if (active === true) {
      conditions.push(ACTIVE_ALERT_CONDITION);
    } else if (active === false) {
      conditions.push(`NOT ${ACTIVE_ALERT_CONDITION}`);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*)::integer AS total
       FROM alerts a
       ${whereClause}`,
      values
    );

    const dataValues = [...values, limit, offset];

    const result = await pool.query(
      `SELECT ${ADMIN_ALERT_COLUMNS}
       FROM alerts a
       JOIN regions r ON r.id = a.region_id
       JOIN users u ON u.id = a.created_by
       ${whereClause}
       ORDER BY a.start_at DESC, a.id DESC
       LIMIT $${dataValues.length - 1}
       OFFSET $${dataValues.length}`,
      dataValues
    );

    return jsonResponse({
      success: true,
      message: 'Daftar peringatan berhasil diambil.',
      total: countResult.rows[0].total,
      pagination: {
        limit,
        offset,
        returned: result.rowCount,
      },
      data: result.rows,
    });
  } catch (error) {
    console.error('Get alerts error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}

// POST: Membuat peringatan baru.
//
// Body: title, message, region_id, level (Waspada|Siaga), end_at (wajib);
//       start_at (bawaan: sekarang), is_active (bawaan: true),
//       is_simulation (bawaan: false).
// Waktu harus ISO 8601 dengan zona waktu.
export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return errorResponse('Asal request tidak diizinkan.', 403);
  }

  try {
    const user = await authenticateRequest(request);

    if (!user) {
      return errorResponse('Autentikasi diperlukan.', 401);
    }

    const parsed = await readJsonObject(request);

    if (parsed.error) {
      return parsed.error;
    }

    const input = parseAlertInput(parsed.body, { partial: false });

    if (input.error) {
      return errorResponse(input.error, 400);
    }

    const values = input.values;
    const now = new Date();
    const startAt = values.start_at ?? now;

    if (values.end_at <= startAt) {
      return errorResponse('Waktu berakhir harus setelah waktu mulai.', 400);
    }

    if (values.end_at <= now) {
      return errorResponse(
        'Waktu berakhir harus di masa depan untuk peringatan baru.',
        400
      );
    }

    const region = await findSulselLocalRegion(pool, values.region_id);

    if (!region) {
      return errorResponse(REGION_NOT_FOUND_MESSAGE, 422);
    }

    const result = await pool.query(
      `INSERT INTO alerts (
         title,
         message,
         region_id,
         level,
         start_at,
         end_at,
         is_active,
         is_simulation,
         created_by
       )
       VALUES ($1, $2, $3, $4, $5::timestamptz, $6::timestamptz, $7, $8, $9)
       RETURNING id`,
      [
        values.title,
        values.message,
        values.region_id,
        values.level,
        startAt.toISOString(),
        values.end_at.toISOString(),
        values.is_active ?? true,
        values.is_simulation ?? false,
        user.id,
      ]
    );

    const created = await pool.query(
      `SELECT ${ADMIN_ALERT_COLUMNS}
       FROM alerts a
       JOIN regions r ON r.id = a.region_id
       JOIN users u ON u.id = a.created_by
       WHERE a.id = $1`,
      [result.rows[0].id]
    );

    return jsonResponse(
      {
        success: true,
        message: 'Peringatan berhasil dibuat.',
        data: created.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    if (error.code === '23503') {
      return errorResponse('Referensi data tidak ditemukan.', 422);
    }

    console.error('Create alert error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}
