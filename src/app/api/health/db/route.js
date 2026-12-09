import pool from '@/lib/db';
import { jsonResponse } from '@/lib/http';

// Endpoint publik: hanya menyatakan apakah database dapat dijangkau.
// Nama database dan username koneksi sengaja TIDAK dikembalikan.
export async function GET() {
  try {
    const result = await pool.query('SELECT NOW() AS server_time');

    return jsonResponse({
      success: true,
      message: 'Koneksi PostgreSQL berhasil.',
      data: { server_time: result.rows[0].server_time },
    });
  } catch (error) {
    console.error('Database health check failed:', error);

    return jsonResponse(
      { success: false, message: 'Koneksi PostgreSQL gagal.' },
      { status: 500 }
    );
  }
}
