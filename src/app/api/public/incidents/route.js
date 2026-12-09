import pool from '@/lib/db';
import { errorResponse, jsonResponse, PUBLIC_DISCLAIMER } from '@/lib/http';
import {
  PUBLIC_INCIDENT_COLUMNS,
  PUBLIC_INCIDENT_CONDITION,
} from '@/lib/public-incidents';
import {
  PUBLISHABLE_STATUSES,
  SEVERITIES,
  isValidDate,
  parseIdText,
  parsePagination,
} from '@/lib/validators';

// GET (publik, tanpa autentikasi): Kejadian yang sudah DIPUBLIKASIKAN.
//
// Query: region_id, status (hanya Diverifikasi | Dalam Penanganan | Selesai),
//        severity, start_date, end_date (berdasarkan incident_date),
//        limit (default 50, maks 100), offset.
export async function GET(request) {
  try {
    const searchParams = request.nextUrl.searchParams;

    const regionIdParam = searchParams.get('region_id');
    const status = searchParams.get('status');
    const severity = searchParams.get('severity');
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');

    let regionId = null;

    if (regionIdParam !== null) {
      const parsedId = parseIdText(regionIdParam);

      if (!parsedId.valid || !parsedId.inRange) {
        return errorResponse('Filter ID wilayah tidak valid.', 400);
      }

      regionId = parsedId.value;
    }

    if (status !== null && !PUBLISHABLE_STATUSES.includes(status)) {
      return errorResponse('Filter status tidak valid.', 400);
    }

    if (severity !== null && !SEVERITIES.includes(severity)) {
      return errorResponse('Filter keparahan tidak valid.', 400);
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

    const pagination = parsePagination(searchParams);

    if (pagination.error) {
      return errorResponse(pagination.error, 400);
    }

    const { limit, offset } = pagination;

    const conditions = [PUBLIC_INCIDENT_CONDITION];
    const values = [];

    if (regionId !== null) {
      values.push(regionId);
      conditions.push(`i.region_id = $${values.length}`);
    }

    if (status !== null) {
      values.push(status);
      conditions.push(`i.status = $${values.length}`);
    }

    if (severity !== null) {
      values.push(severity);
      conditions.push(`i.severity = $${values.length}`);
    }

    if (startDate) {
      values.push(startDate);
      conditions.push(`i.incident_date >= $${values.length}::date`);
    }

    if (endDate) {
      values.push(endDate);
      conditions.push(`i.incident_date <= $${values.length}::date`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const countResult = await pool.query(
      `SELECT COUNT(*)::integer AS total
       FROM incidents i
       ${whereClause}`,
      values
    );

    const dataValues = [...values, limit, offset];

    const result = await pool.query(
      `SELECT ${PUBLIC_INCIDENT_COLUMNS}
       FROM incidents i
       JOIN regions r ON r.id = i.region_id
       ${whereClause}
       ORDER BY i.incident_date DESC, i.id DESC
       LIMIT $${dataValues.length - 1}
       OFFSET $${dataValues.length}`,
      dataValues
    );

    return jsonResponse({
      success: true,
      message: 'Daftar kejadian publik berhasil diambil.',
      disclaimer: PUBLIC_DISCLAIMER,
      total: countResult.rows[0].total,
      pagination: {
        limit,
        offset,
        returned: result.rowCount,
      },
      data: result.rows,
    });
  } catch (error) {
    console.error('Get public incidents error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}
