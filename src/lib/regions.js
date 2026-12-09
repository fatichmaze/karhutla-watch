// Mengembalikan wilayah jika id adalah kabupaten/kota di Sulawesi Selatan,
// selain itu null. `db` boleh berupa pool atau client transaksi.
export async function findSulselLocalRegion(db, regionId) {
  const result = await db.query(
    `SELECT r.id, r.name, r.type
     FROM regions r
     JOIN regions p ON p.id = r.parent_id
     WHERE r.id = $1
       AND r.type IN ('kabupaten', 'kota')
       AND p.type = 'provinsi'
       AND p.name = 'Sulawesi Selatan'
     LIMIT 1`,
    [regionId]
  );

  return result.rows[0] ?? null;
}

export const REGION_NOT_FOUND_MESSAGE =
  'Wilayah tidak ditemukan atau bukan kabupaten/kota di Sulawesi Selatan.';
