import pool from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { isSameOriginRequest } from '@/lib/security';
import { errorResponse, jsonResponse, readJsonObject } from '@/lib/http';
import { findSulselLocalRegion, REGION_NOT_FOUND_MESSAGE } from '@/lib/regions';
import {
  INCIDENT_STATUSES,
  SEVERITIES,
  escapeLike,
  isPositiveInt4,
  isValidDate,
  isWithinSulselBounds,
  parseBooleanParam,
  parseIdText,
  parsePagination,
  todayInMakassar,
} from '@/lib/validators';

// GET: Mengambil daftar kejadian (administratif) dengan filter dan pagination.
export async function GET(request) {
  try {
    const user = await authenticateRequest(request);

    if (!user) {
      return errorResponse('Autentikasi diperlukan.', 401);
    }

    const searchParams = request.nextUrl.searchParams;

    const status = searchParams.get('status');
    const severity = searchParams.get('severity');
    const regionIdParam = searchParams.get('region_id');
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');
    const isPublishedParam = searchParams.get('is_published');
    const search = searchParams.get('q')?.trim() || '';

    if (status && !INCIDENT_STATUSES.includes(status)) {
      return errorResponse('Filter status tidak valid.', 400);
    }

    if (severity && !SEVERITIES.includes(severity)) {
      return errorResponse('Filter keparahan tidak valid.', 400);
    }

    let regionId = null;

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

    let isPublished = null;

    if (isPublishedParam !== null) {
      isPublished = parseBooleanParam(isPublishedParam);

      if (isPublished === null) {
        return errorResponse('Filter is_published harus true atau false.', 400);
      }
    }

    if (search.length > 100) {
      return errorResponse('Pencarian maksimal 100 karakter.', 400);
    }

    const pagination = parsePagination(searchParams, {
      defaultLimit: 100,
      maxLimit: 100,
    });

    if (pagination.error) {
      return errorResponse(pagination.error, 400);
    }

    const { limit, offset } = pagination;

    const conditions = [];
    const values = [];

    if (status) {
      values.push(status);
      conditions.push(`i.status = $${values.length}`);
    }

    if (severity) {
      values.push(severity);
      conditions.push(`i.severity = $${values.length}`);
    }

    if (regionId !== null) {
      values.push(regionId);
      conditions.push(`i.region_id = $${values.length}`);
    }

    if (startDate) {
      values.push(startDate);
      conditions.push(`i.incident_date >= $${values.length}::date`);
    }

    if (endDate) {
      values.push(endDate);
      conditions.push(`i.incident_date <= $${values.length}::date`);
    }

    if (isPublished !== null) {
      values.push(isPublished);
      conditions.push(`i.is_published = $${values.length}`);
    }

    if (search) {
      values.push(`%${escapeLike(search)}%`);
      conditions.push(
        `(i.title ILIKE $${values.length}
          OR i.location_name ILIKE $${values.length})`
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await pool.query(
      `SELECT COUNT(*)::integer AS total
       FROM incidents i
       ${whereClause}`,
      values
    );

    const dataValues = [...values, limit, offset];

    const result = await pool.query(
      `SELECT
         i.*,
         r.name AS region_name,
         u.name AS created_by_name
       FROM incidents i
       JOIN regions r ON r.id = i.region_id
       JOIN users u ON u.id = i.created_by
       ${whereClause}
       ORDER BY i.incident_date DESC, i.created_at DESC, i.id DESC
       LIMIT $${dataValues.length - 1}
       OFFSET $${dataValues.length}`,
      dataValues
    );

    return jsonResponse({
      success: true,
      message: 'Daftar insiden berhasil diambil.',
      total: countResult.rows[0].total,
      pagination: {
        limit,
        offset,
        returned: result.rowCount,
      },
      data: result.rows,
    });
  } catch (error) {
    console.error('Get incidents error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}

// POST: Membuat insiden baru (status awal selalu Dilaporkan).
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

    const body = parsed.body;

    const title = typeof body.title === 'string' ? body.title.trim() : '';

    const locationName =
      typeof body.location_name === 'string' ? body.location_name.trim() : '';

    if (
      body.description !== undefined &&
      body.description !== null &&
      typeof body.description !== 'string'
    ) {
      return errorResponse('Deskripsi harus berupa teks.', 400);
    }

    const description =
      typeof body.description === 'string' ? body.description.trim() : null;

    const latitude = body.latitude;
    const longitude = body.longitude;
    const incidentDate = body.incident_date;
    const severity = body.severity;
    const regionId = body.region_id;

    const sourceHotspotId =
      body.source_hotspot_id === undefined || body.source_hotspot_id === null
        ? null
        : body.source_hotspot_id;

    const isSimulation =
      body.is_simulation === undefined ? false : body.is_simulation;

    if (!title || title.length > 200) {
      return errorResponse('Judul wajib diisi dan maksimal 200 karakter.', 400);
    }

    if (!locationName || locationName.length > 200) {
      return errorResponse(
        'Nama lokasi wajib diisi dan maksimal 200 karakter.',
        400
      );
    }

    if (description !== null && description.length > 10000) {
      return errorResponse('Deskripsi maksimal 10000 karakter.', 400);
    }

    if (
      typeof latitude !== 'number' ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      return errorResponse('Latitude tidak valid.', 400);
    }

    if (
      typeof longitude !== 'number' ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return errorResponse('Longitude tidak valid.', 400);
    }

    if (!isValidDate(incidentDate)) {
      return errorResponse(
        'Tanggal kejadian harus menggunakan format YYYY-MM-DD yang valid.',
        400
      );
    }

    if (!SEVERITIES.includes(severity)) {
      return errorResponse('Tingkat keparahan tidak valid.', 400);
    }

    if (!isPositiveInt4(regionId)) {
      return errorResponse('ID wilayah tidak valid.', 400);
    }

    if (sourceHotspotId !== null && !isPositiveInt4(sourceHotspotId)) {
      return errorResponse('ID hotspot tidak valid.', 400);
    }

    if (typeof isSimulation !== 'boolean') {
      return errorResponse('Penanda simulasi tidak valid.', 400);
    }

    if (incidentDate > todayInMakassar()) {
      return errorResponse(
        'Tanggal kejadian tidak boleh melebihi hari ini.',
        422
      );
    }

    if (!isWithinSulselBounds(latitude, longitude)) {
      return errorResponse(
        'Koordinat berada di luar cakupan Sulawesi Selatan. Periksa tanda minus pada latitude (lintang selatan bernilai negatif).',
        422
      );
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN');
      transactionStarted = true;

      const region = await findSulselLocalRegion(client, regionId);

      if (!region) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return errorResponse(REGION_NOT_FOUND_MESSAGE, 422);
      }

      if (sourceHotspotId !== null) {
        const hotspotResult = await client.query(
          `SELECT id
           FROM hotspots
           WHERE id = $1
             AND region_id = $2
           LIMIT 1`,
          [sourceHotspotId, regionId]
        );

        if (hotspotResult.rowCount === 0) {
          await client.query('ROLLBACK');
          transactionStarted = false;

          return errorResponse(
            'Hotspot tidak ditemukan atau tidak sesuai dengan wilayah insiden.',
            422
          );
        }
      }

      const incidentResult = await client.query(
        `INSERT INTO incidents (
           title,
           disaster_type,
           description,
           location_name,
           latitude,
           longitude,
           incident_date,
           severity,
           status,
           region_id,
           source_hotspot_id,
           is_simulation,
           created_by
         )
         VALUES (
           $1,
           'Karhutla',
           $2,
           $3,
           $4,
           $5,
           $6,
           $7,
           'Dilaporkan',
           $8,
           $9,
           $10,
           $11
         )
         RETURNING *`,
        [
          title,
          description || null,
          locationName,
          latitude,
          longitude,
          incidentDate,
          severity,
          regionId,
          sourceHotspotId,
          isSimulation,
          user.id,
        ]
      );

      const incident = incidentResult.rows[0];

      await client.query(
        `INSERT INTO incident_status_history (
           incident_id,
           previous_status,
           new_status,
           note,
           changed_by
         )
         VALUES ($1, NULL, 'Dilaporkan', NULL, $2)`,
        [incident.id, user.id]
      );

      await client.query('COMMIT');
      transactionStarted = false;

      return jsonResponse(
        {
          success: true,
          message: 'Insiden berhasil dibuat.',
          data: incident,
        },
        { status: 201 }
      );
    } catch (error) {
      if (transactionStarted) {
        await client.query('ROLLBACK').catch(() => {});
        transactionStarted = false;
      }

      if (error.code === '23505') {
        return errorResponse(
          'Hotspot tersebut sudah terhubung dengan insiden lain.',
          409
        );
      }

      if (error.code === '23503') {
        return errorResponse('Referensi data tidak ditemukan.', 422);
      }

      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Create incident error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}
