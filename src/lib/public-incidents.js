// Kolom kejadian yang BOLEH tampil di API publik (allowlist eksplisit).
// Sengaja tidak ada: description, rejection_reason, created_by, created_at,
// updated_at, source_hotspot_id, is_published, riwayat status. Menambah kolom
// di sini berarti membuka kolom itu ke publik.
export const PUBLIC_INCIDENT_COLUMNS = `
  i.id,
  i.title,
  i.disaster_type,
  i.public_summary,
  i.location_name,
  i.latitude,
  i.longitude,
  i.incident_date,
  i.severity,
  i.status,
  i.region_id,
  r.name AS region_name,
  i.published_at,
  i.is_simulation`;

// Syarat kejadian yang boleh dilihat publik. Status diperiksa lagi di sini
// sebagai pengaman berlapis di samping constraint database.
export const PUBLIC_INCIDENT_CONDITION = `
  i.is_published = TRUE
  AND i.status IN ('Diverifikasi', 'Dalam Penanganan', 'Selesai')`;
