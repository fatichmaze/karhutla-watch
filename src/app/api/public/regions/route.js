import pool from '@/lib/db';
import { errorResponse, jsonResponse } from '@/lib/http';

// GET (publik): Daftar wilayah Sulawesi Selatan (provinsi + kabupaten/kota).
// Data referensi, dipakai untuk mengisi filter dan form (region_id).
export async function GET() {
  try {
    const result = await pool.query(
      `SELECT id, name, type, parent_id
       FROM regions
       ORDER BY (type = 'provinsi') DESC, name ASC`
    );

    return jsonResponse({
      success: true,
      message: 'Daftar wilayah berhasil diambil.',
      total: result.rowCount,
      data: result.rows,
    });
  } catch (error) {
    console.error('Get public regions error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}
