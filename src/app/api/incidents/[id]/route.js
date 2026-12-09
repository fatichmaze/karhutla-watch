import pool from '@/lib/db';
import { authenticateRequest } from '@/lib/auth';
import { isSameOriginRequest } from '@/lib/security';
import { errorResponse, jsonResponse, readJsonObject } from '@/lib/http';
import {
  TRANSITION_RULES,
  forcesUnpublish,
  isPublishableStatus,
  requiresNote,
} from '@/lib/incident-rules';
import { INCIDENT_STATUSES, parseIdText } from '@/lib/validators';

// Mengubah parameter path menjadi ID. Mengembalikan { id } atau { response }.
function resolveIncidentId(rawId) {
  const parsed = parseIdText(rawId);

  if (!parsed.valid) {
    return { response: errorResponse('ID insiden tidak valid.', 400) };
  }

  // Bentuknya benar tetapi melebihi batas INTEGER: pasti tidak ada.
  if (!parsed.inRange) {
    return { response: errorResponse('Insiden tidak ditemukan.', 404) };
  }

  return { id: parsed.value };
}

// GET: Mengambil detail insiden (administratif) beserta riwayat status.
export async function GET(request, { params }) {
  try {
    const user = await authenticateRequest(request);

    if (!user) {
      return errorResponse('Autentikasi diperlukan.', 401);
    }

    const { id } = await params;
    const resolved = resolveIncidentId(id);

    if (resolved.response) {
      return resolved.response;
    }

    const incidentId = resolved.id;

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
      return errorResponse('Insiden tidak ditemukan.', 404);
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

    return jsonResponse({
      success: true,
      message: 'Detail insiden berhasil diambil.',
      data: {
        ...incidentResult.rows[0],
        status_history: historyResult.rows,
      },
    });
  } catch (error) {
    console.error('Get incident detail error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  }
}

// PATCH: Mengubah status dan/atau publikasi insiden.
//
// Body (minimal salah satu dari status, is_published, public_summary):
//   status          string   status baru (mengikuti aturan perubahan status)
//   note            string   wajib bila status baru = Ditolak atau Dilaporkan
//   is_published    boolean  publikasikan / cabut publikasi
//   public_summary  string|null  ringkasan yang tampil di halaman publik
//
// Seluruh aturan dinilai terhadap KEADAAN AKHIR dalam satu transaksi dengan
// row lock, sehingga status, riwayat, dan publikasi selalu konsisten.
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
    const resolved = resolveIncidentId(id);

    if (resolved.response) {
      return resolved.response;
    }

    const incidentId = resolved.id;

    const parsed = await readJsonObject(request);

    if (parsed.error) {
      return parsed.error;
    }

    const body = parsed.body;

    const hasStatus = body.status !== undefined;
    const hasPublishFlag = body.is_published !== undefined;
    const hasSummary = body.public_summary !== undefined;

    if (!hasStatus && !hasPublishFlag && !hasSummary) {
      return errorResponse(
        'Tidak ada perubahan yang diminta. Sertakan status, is_published, atau public_summary.',
        400
      );
    }

    if (
      hasStatus &&
      (typeof body.status !== 'string' ||
        !INCIDENT_STATUSES.includes(body.status))
    ) {
      return errorResponse('Status baru tidak valid.', 400);
    }

    if (hasPublishFlag && typeof body.is_published !== 'boolean') {
      return errorResponse('Penanda publikasi tidak valid.', 400);
    }

    if (
      hasSummary &&
      body.public_summary !== null &&
      typeof body.public_summary !== 'string'
    ) {
      return errorResponse('Ringkasan publik harus berupa teks.', 400);
    }

    const publicSummary =
      typeof body.public_summary === 'string'
        ? body.public_summary.trim() || null
        : null;

    if (publicSummary !== null && publicSummary.length > 5000) {
      return errorResponse('Ringkasan publik maksimal 5000 karakter.', 400);
    }

    if (body.note !== undefined && typeof body.note !== 'string') {
      return errorResponse('Format catatan tidak valid.', 400);
    }

    const note = typeof body.note === 'string' ? body.note.trim() : '';

    if (note.length > 2000) {
      return errorResponse('Catatan maksimal 2000 karakter.', 400);
    }

    client = await pool.connect();

    await client.query('BEGIN');
    transactionStarted = true;

    const incidentResult = await client.query(
      `SELECT id, status, is_published, public_summary
       FROM incidents
       WHERE id = $1
       FOR UPDATE`,
      [incidentId]
    );

    if (incidentResult.rowCount === 0) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return errorResponse('Insiden tidak ditemukan.', 404);
    }

    const current = incidentResult.rows[0];
    const previousStatus = current.status;

    if (hasStatus && !TRANSITION_RULES[previousStatus]?.includes(body.status)) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return errorResponse(
        `Perubahan status dari ${previousStatus} ke ${body.status} tidak diizinkan.`,
        409
      );
    }

    if (hasStatus && requiresNote(body.status) && !note) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return errorResponse(
        'Catatan wajib diisi untuk penolakan atau pengembalian laporan.',
        400
      );
    }

    // Keadaan akhir yang diinginkan.
    const finalStatus = hasStatus ? body.status : previousStatus;

    let finalPublished = current.is_published;

    if (hasPublishFlag) {
      finalPublished = body.is_published;
    } else if (hasStatus && forcesUnpublish(body.status)) {
      // Ditolak atau dikembalikan ke Dilaporkan: tidak boleh tetap publik.
      finalPublished = false;
    }

    if (finalPublished && !isPublishableStatus(finalStatus)) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      return errorResponse(
        `Insiden berstatus ${finalStatus} tidak boleh dipublikasikan. Publikasi hanya untuk status Diverifikasi, Dalam Penanganan, atau Selesai.`,
        409
      );
    }

    const summaryChanged =
      hasSummary && publicSummary !== (current.public_summary ?? null);

    const nothingChanged =
      !hasStatus && finalPublished === current.is_published && !summaryChanged;

    if (nothingChanged) {
      await client.query('ROLLBACK');
      transactionStarted = false;

      const unchanged = await client.query(
        'SELECT * FROM incidents WHERE id = $1',
        [incidentId]
      );

      return jsonResponse({
        success: true,
        message: 'Tidak ada perubahan.',
        data: unchanged.rows[0],
      });
    }

    const rejectionReason = finalStatus === 'Ditolak' ? note : null;

    const updatedResult = await client.query(
      `UPDATE incidents
       SET
         status = $1::varchar,
         rejection_reason = CASE
           WHEN $8::boolean THEN $2::text
           ELSE rejection_reason
         END,
         is_published = $3::boolean,
         published_at = CASE
           WHEN NOT $3::boolean THEN NULL
           WHEN $4::boolean THEN published_at
           ELSE NOW()
         END,
         public_summary = CASE
           WHEN $5::boolean THEN $6::text
           ELSE public_summary
         END,
         updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [
        finalStatus,
        rejectionReason,
        finalPublished,
        current.is_published,
        hasSummary,
        publicSummary,
        incidentId,
        hasStatus,
      ]
    );

    if (hasStatus) {
      await client.query(
        `INSERT INTO incident_status_history (
           incident_id,
           previous_status,
           new_status,
           note,
           changed_by
         )
         VALUES ($1, $2, $3, $4, $5)`,
        [incidentId, previousStatus, body.status, note || null, user.id]
      );
    }

    await client.query('COMMIT');
    transactionStarted = false;

    return jsonResponse({
      success: true,
      message: hasStatus
        ? 'Status insiden berhasil diperbarui.'
        : 'Insiden berhasil diperbarui.',
      data: updatedResult.rows[0],
    });
  } catch (error) {
    if (client && transactionStarted) {
      await client.query('ROLLBACK').catch(() => {});
    }

    console.error('Update incident error:', error);

    return errorResponse('Terjadi kesalahan pada server.', 500);
  } finally {
    client?.release();
  }
}
