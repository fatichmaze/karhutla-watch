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

export async function GET(request, { params }) {
  const token = request.cookies.get(COOKIE_NAME)?.value;

  try {
    const user = await getAuthenticatedUser(token);

    if (!user) {
      return responseError('Autentikasi diperlukan.', 401);
    }

    const { id } = await params;

    if (!/^[1-9]\d*$/.test(id)) {
      return responseError('ID insiden tidak valid.', 400);
    }

    const incidentId = Number(id);

    if (!Number.isSafeInteger(incidentId)) {
      return responseError('ID insiden tidak valid.', 400);
    }

    const incidentResult = await pool.query(
      `SELECT
         i.*,
         r.name AS region_name,
         r.type AS region_type,
         u.name AS created_by_name
       FROM incidents i
       JOIN regions r ON r.id = i.region_id
       JOIN users u ON u.id = i.created_by
       WHERE i.id = $1
       LIMIT 1`,
      [incidentId]
    );

    if (incidentResult.rowCount === 0) {
      return responseError('Insiden tidak ditemukan.', 404);
    }

    const historyResult = await pool.query(
      `SELECT
         h.id,
         h.incident_id,
         h.previous_status,
         h.new_status,
         h.note,
         h.changed_at,
         h.changed_by,
         u.name AS changed_by_name
       FROM incident_status_history h
       JOIN users u ON u.id = h.changed_by
       WHERE h.incident_id = $1
       ORDER BY h.changed_at ASC, h.id ASC`,
      [incidentId]
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Detail insiden berhasil diambil.',
        data: {
          ...incidentResult.rows[0],
          status_history: historyResult.rows,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('Get incident detail error:', error);

    return responseError(
      'Terjadi kesalahan pada server.',
      500
    );
  }
}