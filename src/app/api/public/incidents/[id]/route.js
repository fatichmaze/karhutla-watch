import pool from '@/lib/db';
import { errorResponse, jsonResponse, PUBLIC_DISCLAIMER } from '@/lib/http';
import {
  PUBLIC_INCIDENT_COLUMNS,
  PUBLIC_INCIDENT_CONDITION,
} from '@/lib/public-incidents';
import { parseIdText } from '@/lib/validators';

// GET (publik, tanpa autentikasi): Detail satu kejadian yang dipublikasikan.
// Kejadian yang tidak ada, belum dipublikasikan, atau sudah dicabut
// publikasinya menghasilkan 404 yang sama, sehingga keberadaannya tidak bocor.
export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const parsedId = parseIdText(id);

    if (!parsedId.valid) {
      return errorResponse('ID insiden tidak valid.', 400);
    }

    if (!parsedId.inRange) {
      return errorResponse('Insiden tidak ditemukan.', 404);
    }

    const result = await pool.query(
      `SELECT ${PUBLIC_INCIDENT_COLUMNS}
       FROM incidents i
       JOIN regions r ON r.id = i.region_id
       WHERE i.id = $1
         AND ${PUBLIC_INCIDENT_CONDITION}
       LIMIT 1`,
      [parsedId.value]
    );

    if (result.rowCount === 0) {
      return errorResponse('Insiden tidak ditemukan.', 404);
    }

    return jsonResponse({
      success: true,
      message: 'Detail kejadian publik berhasil diambil.',
      disclaimer: PUBLIC_DISCLAIMER,
      data: result.rows[0],
    });
  } catch (error) {
    console.error('Get public incident detail error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}
