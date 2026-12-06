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

// GET: Mengambil detail insiden beserta riwayat status.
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

// PATCH: Mengubah status dan mencatat riwayat insiden.
export async function PATCH(request, { params }) {
  const token = request.cookies.get(COOKIE_NAME)?.value;

  let client;
  let transactionStarted = false;

  try {
    if (!isSameOriginRequest(request)) {
      return responseError(
        'Asal request tidak diizinkan.',
        403
      );
    }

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

    let body;

    try {
      body = await request.json();
    } catch {
      return responseError('Format request tidak valid.', 400);
    }

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      return responseError('Format request tidak valid.', 400);
    }

    const newStatus = body.status;

    if (typeof newStatus !== 'string') {
      return responseError('Status baru tidak valid.', 400);
    }

    const allowedStatuses = [
      'Dilaporkan',
      'Diverifikasi',
      'Dalam Penanganan',
      'Selesai',
      'Ditolak',
    ];

    if (!allowedStatuses.includes(newStatus)) {
      return responseError('Status baru tidak valid.', 400);
    }

    if (
      body.note !== undefined &&
      typeof body.note !== 'string'
    ) {
      return responseError('Format catatan tidak valid.', 400);
    }

    const note =
      typeof body.note === 'string'
        ? body.note.trim()
        : '';

    if (note.length > 2000) {
      return responseError(
        'Catatan maksimal 2000 karakter.',
        400
      );
    }

    const transitionRules = {
      Dilaporkan: ['Diverifikasi', 'Ditolak'],
      Diverifikasi: [
        'Dalam Penanganan',
        'Selesai',
        'Dilaporkan',
        'Ditolak',
      ],
      'Dalam Penanganan': ['Selesai'],
      Selesai: [],
      Ditolak: ['Dilaporkan'],
    };

    client = await pool.connect();

    await client.query('BEGIN');
    transactionStarted = true;

    const incidentResult = await client.query(
      `SELECT id, status
       FROM incidents
       WHERE id = $1
       FOR UPDATE`,
      [incidentId]
    );

    if (incidentResult.rowCount === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return responseError(
        'Insiden tidak ditemukan.',
        404
      );
    }

    const incident = incidentResult.rows[0];
    const previousStatus = incident.status;

    if (
      !transitionRules[previousStatus]?.includes(newStatus)
    ) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return responseError(
        `Perubahan status dari ${previousStatus} ke ${newStatus} tidak diizinkan.`,
        409
      );
    }

    if (
      (newStatus === 'Ditolak' ||
        newStatus === 'Dilaporkan') &&
      !note
    ) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return responseError(
        'Catatan wajib diisi untuk penolakan atau pengembalian laporan.',
        400
      );
    }

    const rejectionReason =
      newStatus === 'Ditolak' ? note : null;

    // Parameter boolean menghindari konflik tipe PostgreSQL.
    const shouldUnpublish =
      newStatus === 'Dilaporkan' ||
      newStatus === 'Ditolak';

    const updatedResult = await client.query(
      `UPDATE incidents
       SET
         status = $1,
         rejection_reason = $2,
         is_published = CASE
           WHEN $3 THEN FALSE
           ELSE is_published
         END,
         published_at = CASE
           WHEN $3 THEN NULL
           ELSE published_at
         END,
         updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [
        newStatus,
        rejectionReason,
        shouldUnpublish,
        incidentId,
      ]
    );

    await client.query(
      `INSERT INTO incident_status_history (
         incident_id,
         previous_status,
         new_status,
         note,
         changed_by
       )
       VALUES ($1, $2, $3, $4, $5)`,
      [
        incidentId,
        previousStatus,
        newStatus,
        note || null,
        user.id,
      ]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    return NextResponse.json(
      {
        success: true,
        message: 'Status insiden berhasil diperbarui.',
        data: updatedResult.rows[0],
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    if (client && transactionStarted) {
      await client.query('ROLLBACK').catch(() => {});
    }

    console.error('Update incident status error:', error);

    return responseError(
      'Terjadi kesalahan pada server.',
      500
    );
  } finally {
    client?.release();
  }
}
