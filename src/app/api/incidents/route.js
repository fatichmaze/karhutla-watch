import { NextResponse } from 'next/server';
import pool from '@/lib/db';
import { getAuthenticatedUser } from '@/lib/auth';
import { isSameOriginRequest } from '@/lib/security';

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

// GET: Mengambil daftar insiden dengan filter.
export async function GET(request) {
  const token = request.cookies.get(COOKIE_NAME)?.value;

  try {
    const user = await getAuthenticatedUser(token);

    if (!user) {
      return responseError('Autentikasi diperlukan.', 401);
    }

    const searchParams = request.nextUrl.searchParams;

    const status = searchParams.get('status');
    const severity = searchParams.get('severity');
    const regionIdParam = searchParams.get('region_id');
    const search = searchParams.get('q')?.trim() || '';

    const allowedStatuses = [
      'Dilaporkan',
      'Diverifikasi',
      'Dalam Penanganan',
      'Selesai',
      'Ditolak',
    ];

    const allowedSeverities = ['Rendah', 'Sedang', 'Tinggi'];

    if (status && !allowedStatuses.includes(status)) {
      return responseError('Filter status tidak valid.', 400);
    }

    if (severity && !allowedSeverities.includes(severity)) {
      return responseError('Filter keparahan tidak valid.', 400);
    }

    let regionId = null;

    if (regionIdParam !== null) {
      if (!/^[1-9]\d*$/.test(regionIdParam)) {
        return responseError('Filter ID wilayah tidak valid.', 400);
      }

      regionId = Number(regionIdParam);

      if (!Number.isSafeInteger(regionId)) {
        return responseError('Filter ID wilayah tidak valid.', 400);
      }
    }

    if (search.length > 100) {
      return responseError('Pencarian maksimal 100 karakter.', 400);
    }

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

    if (search) {
      values.push(`%${search}%`);
      conditions.push(
        `(i.title ILIKE $${values.length}
          OR i.location_name ILIKE $${values.length})`
      );
    }

    const whereClause =
      conditions.length > 0
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const result = await pool.query(
      `SELECT
         i.*,
         r.name AS region_name,
         u.name AS created_by_name
       FROM incidents i
       JOIN regions r ON r.id = i.region_id
       JOIN users u ON u.id = i.created_by
       ${whereClause}
       ORDER BY i.incident_date DESC, i.created_at DESC`,
      values
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Daftar insiden berhasil diambil.',
        total: result.rowCount,
        data: result.rows,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('Get incidents error:', error);

    return responseError('Terjadi kesalahan pada server.', 500);
  }
}

// POST: Membuat insiden baru.
export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return responseError('Asal request tidak diizinkan.', 403);
  }

  const token = request.cookies.get(COOKIE_NAME)?.value;

  try {
    const user = await getAuthenticatedUser(token);

    if (!user) {
      return responseError('Autentikasi diperlukan.', 401);
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return responseError('Format request tidak valid.', 400);
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return responseError('Format request tidak valid.', 400);
    }

    const title =
      typeof body.title === 'string' ? body.title.trim() : '';

    const locationName =
      typeof body.location_name === 'string'
        ? body.location_name.trim()
        : '';

    if (
      body.description !== undefined &&
      body.description !== null &&
      typeof body.description !== 'string'
    ) {
      return responseError('Deskripsi harus berupa teks.', 400);
    }

    const description =
      typeof body.description === 'string'
        ? body.description.trim()
        : null;

    const latitude = body.latitude;
    const longitude = body.longitude;
    const incidentDate = body.incident_date;
    const severity = body.severity;
    const regionId = body.region_id;

    const sourceHotspotId =
      body.source_hotspot_id === undefined ||
      body.source_hotspot_id === null
        ? null
        : body.source_hotspot_id;

    const isSimulation =
      body.is_simulation === undefined ? false : body.is_simulation;

    if (!title || title.length > 200) {
      return responseError(
        'Judul wajib diisi dan maksimal 200 karakter.',
        400
      );
    }

    if (!locationName || locationName.length > 200) {
      return responseError(
        'Nama lokasi wajib diisi dan maksimal 200 karakter.',
        400
      );
    }

    if (description !== null && description.length > 10000) {
      return responseError('Deskripsi maksimal 10000 karakter.', 400);
    }

    if (
      typeof latitude !== 'number' ||
      !Number.isFinite(latitude) ||
      latitude < -90 ||
      latitude > 90
    ) {
      return responseError('Latitude tidak valid.', 400);
    }

    if (
      typeof longitude !== 'number' ||
      !Number.isFinite(longitude) ||
      longitude < -180 ||
      longitude > 180
    ) {
      return responseError('Longitude tidak valid.', 400);
    }

    if (!isValidDate(incidentDate)) {
      return responseError(
        'Tanggal kejadian harus menggunakan format YYYY-MM-DD yang valid.',
        400
      );
    }

    if (!['Rendah', 'Sedang', 'Tinggi'].includes(severity)) {
      return responseError('Tingkat keparahan tidak valid.', 400);
    }

    if (!Number.isSafeInteger(regionId) || regionId <= 0) {
      return responseError('ID wilayah tidak valid.', 400);
    }

    if (
      sourceHotspotId !== null &&
      (!Number.isSafeInteger(sourceHotspotId) || sourceHotspotId <= 0)
    ) {
      return responseError('ID hotspot tidak valid.', 400);
    }

    if (typeof isSimulation !== 'boolean') {
      return responseError('Penanda simulasi tidak valid.', 400);
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query('BEGIN');
      transactionStarted = true;

      const regionResult = await client.query(
        `SELECT r.id
         FROM regions r
         JOIN regions p ON p.id = r.parent_id
         WHERE r.id = $1
           AND r.type IN ('kabupaten', 'kota')
           AND p.type = 'provinsi'
           AND p.name = 'Sulawesi Selatan'
         LIMIT 1`,
        [regionId]
      );

      if (regionResult.rowCount === 0) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return responseError(
          'Wilayah tidak ditemukan atau bukan kabupaten/kota di Sulawesi Selatan.',
          422
        );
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

          return responseError(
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

      return NextResponse.json(
        {
          success: true,
          message: 'Insiden berhasil dibuat.',
          data: incident,
        },
        {
          status: 201,
          headers: {
            'Cache-Control': 'no-store',
          },
        }
      );
    } catch (error) {
      if (transactionStarted) {
        await client.query('ROLLBACK');
      }

      if (error.code === '23505') {
        return responseError(
          'Hotspot tersebut sudah terhubung dengan insiden lain.',
          409
        );
      }

      if (error.code === '23503') {
        return responseError('Referensi data tidak ditemukan.', 422);
      }

      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Create incident error:', error);

    return responseError(
      'Terjadi kesalahan pada server.',
      500
    );
  }
}
