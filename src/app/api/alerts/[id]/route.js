import pool from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { isSameOriginRequest } from '@/lib/security';
import { errorResponse, jsonResponse, readJsonObject } from '@/lib/http';
import { findSulselLocalRegion, REGION_NOT_FOUND_MESSAGE } from '@/lib/regions';
import { ADMIN_ALERT_COLUMNS, parseAlertInput } from '@/lib/alerts';
import { parseIdText } from '@/lib/validators';

function resolveAlertId(rawId) {
  const parsed = parseIdText(rawId);

  if (!parsed.valid) {
    return { response: errorResponse('ID peringatan tidak valid.', 400) };
  }

  if (!parsed.inRange) {
    return { response: errorResponse('Peringatan tidak ditemukan.', 404) };
  }

  return { id: parsed.value };
}

async function fetchAdminAlert(db, alertId) {
  const result = await db.query(
    `SELECT ${ADMIN_ALERT_COLUMNS}
     FROM alerts a
     JOIN regions r ON r.id = a.region_id
     JOIN users u ON u.id = a.created_by
     WHERE a.id = $1`,
    [alertId]
  );

  return result.rows[0] ?? null;
}

// GET: Detail satu peringatan (administratif).
export async function GET(request, { params }) {
  try {
    const user = await authenticateRequest(request);

    if (!user) {
      return errorResponse('Autentikasi diperlukan.', 401);
    }

    const { id } = await params;
    const resolved = resolveAlertId(id);

    if (resolved.response) {
      return resolved.response;
    }

    const alert = await fetchAdminAlert(pool, resolved.id);

    if (!alert) {
      return errorResponse('Peringatan tidak ditemukan.', 404);
    }

    return jsonResponse({
      success: true,
      message: 'Detail peringatan berhasil diambil.',
      data: alert,
    });
  } catch (error) {
    console.error('Get alert detail error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}

// PATCH: Mengubah peringatan. Minimal satu field dikirim; field lain tetap.
//
// Peringatan tidak dihapus. Untuk menghentikannya gunakan is_active = false
// (atau majukan end_at ke waktu sekarang). Riwayat tetap tersimpan.
export async function PATCH(request, { params }) {
  let client;
  let transactionStarted = false;

  try {
    if (!isSameOriginRequest(request)) {
      return errorResponse('Asal request tidak diizinkan.', 403);
    }

    const user = await authenticateRequest(request);

    if (!user) {
      return errorResponse('Autentikasi diperlukan.', 401);
    }

    const { id } = await params;
    const resolved = resolveAlertId(id);

    if (resolved.response) {
      return resolved.response;
    }

    const alertId = resolved.id;

    const parsed = await readJsonObject(request);

    if (parsed.error) {
      return parsed.error;
    }

    const input = parseAlertInput(parsed.body, { partial: true });

    if (input.error) {
      return errorResponse(input.error, 400);
    }

    const changes = input.values;

    client = await pool.connect();

    await client.query('BEGIN');
    transactionStarted = true;

    const currentResult = await client.query(
      `SELECT id, title, message, region_id, level, start_at, end_at,
              is_active, is_simulation
       FROM alerts
       WHERE id = $1
       FOR UPDATE`,
      [alertId]
    );

    if (currentResult.rowCount === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return errorResponse('Peringatan tidak ditemukan.', 404);
    }

    const merged = { ...currentResult.rows[0], ...changes };

    if (merged.end_at <= merged.start_at) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return errorResponse('Waktu berakhir harus setelah waktu mulai.', 400);
    }

    if (changes.region_id !== undefined) {
      const region = await findSulselLocalRegion(client, changes.region_id);

      if (!region) {
        await client.query('ROLLBACK');
        transactionStarted = false;

        return errorResponse(REGION_NOT_FOUND_MESSAGE, 422);
      }
    }

    await client.query(
      `UPDATE alerts
       SET
         title = $1,
         message = $2,
         region_id = $3,
         level = $4,
         start_at = $5::timestamptz,
         end_at = $6::timestamptz,
         is_active = $7,
         is_simulation = $8,
         updated_at = NOW()
       WHERE id = $9`,
      [
        merged.title,
        merged.message,
        merged.region_id,
        merged.level,
        new Date(merged.start_at).toISOString(),
        new Date(merged.end_at).toISOString(),
        merged.is_active,
        merged.is_simulation,
        alertId,
      ]
    );

    const updated = await fetchAdminAlert(client, alertId);

    await client.query('COMMIT');
    transactionStarted = false;

    return jsonResponse({
      success: true,
      message: 'Peringatan berhasil diperbarui.',
      data: updated,
    });
  } catch (error) {
    if (client && transactionStarted) {
      await client.query('ROLLBACK').catch(() => {});
    }

    if (error.code === '23503') {
      return errorResponse('Referensi data tidak ditemukan.', 422);
    }

    console.error('Update alert error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  } finally {
    client?.release();
  }
}
