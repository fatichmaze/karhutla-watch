-- =====================================================================
-- KARHUTLA WATCH - DATA DEMONSTRASI (SIMULASI)  [dibuat oleh Anggota 4]
-- Seluruh data di bawah adalah DATA SIMULASI untuk demo dan pengujian.
-- Jalankan SETELAH schema.sql dan seed.sql. Idempoten (aman diulang).
-- Akun demo: demo@karhutla.local / Demo#Karhutla2026  (HANYA untuk lokal)
-- =====================================================================

INSERT INTO users (name, email, password_hash)
VALUES ('Petugas Demo', 'demo@karhutla.local', '$2b$10$5kU3XaStWtBKca2LlM.Dnui4J07baHI3nCxN1Mml3BaBnWO9CW7Za')
ON CONFLICT (lower(email)) DO NOTHING;

-- Hotspot simulasi (sumber diberi label SIMULASI agar jelas bukan data satelit asli)
INSERT INTO hotspots (latitude, longitude, detected_at, confidence, source, region_id)
SELECT v.lat, v.lon, v.ts::timestamptz, v.conf, 'SIMULASI', r.id
FROM (VALUES
  (-5.0850, 119.7400, '2026-12-05 13:10:00+08', 82, 'Gowa'),
  (-5.0912, 119.7511, '2026-12-05 13:10:00+08', 64, 'Gowa'),
  (-4.9700, 119.5700, '2026-12-06 14:20:00+08', 90, 'Maros'),
  (-4.5600, 120.3300, '2026-12-06 12:45:00+08', 55, 'Bone'),
  (-4.6100, 120.3900, '2026-12-07 13:05:00+08', 71, 'Bone'),
  (-3.9900, 119.6500, '2026-12-07 15:30:00+08', 48, 'Pinrang'),
  (-3.4300, 119.9900, '2026-12-08 11:15:00+08', 77, 'Enrekang'),
  (-2.9800, 120.1900, '2026-12-08 13:40:00+08', 60, 'Luwu'),
  (-3.4500, 119.2000, '2026-12-09 12:00:00+08', 85, 'Tana Toraja'),
  (-5.4200, 120.4500, '2026-12-09 14:10:00+08', 38, 'Bulukumba'),
  (-5.6800, 120.1400, '2026-12-09 14:30:00+08', 93, 'Jeneponto'),
  (-4.1200, 120.0100, '2026-12-10 08:50:00+08', 67, 'Soppeng')
) AS v(lat, lon, ts, conf, region)
JOIN regions r ON r.name = v.region AND r.type <> 'provinsi'
ON CONFLICT ON CONSTRAINT hotspots_dedup_unique DO NOTHING;

-- Kejadian simulasi (campuran status & publikasi untuk menguji aturan akses)
WITH u AS (SELECT id FROM users WHERE lower(email) = 'demo@karhutla.local'),
d(title, loc, lat, lon, dt, sev, st, rej, pub, summary, reg, hs_lat) AS (VALUES
  ('Kebakaran lahan semak Parangloe', 'Parangloe, Gowa', -5.0850, 119.7400, '2026-12-05', 'Sedang', 'Dalam Penanganan', NULL, TRUE, 'Api pada lahan semak terpantau dan sedang ditangani petugas setempat.', 'Gowa', -5.0850),
  ('Kebakaran padang rumput Bantimurung', 'Bantimurung, Maros', -4.9700, 119.5700, '2026-12-06', 'Tinggi', 'Diverifikasi', NULL, TRUE, 'Kebakaran padang rumput dengan cakupan luas telah diverifikasi petugas.', 'Maros', -4.9700),
  ('Kebakaran lahan perkebunan Libureng', 'Libureng, Bone', -4.5600, 120.3300, '2026-12-06', 'Rendah', 'Selesai', NULL, TRUE, 'Kebakaran kecil pada lahan perkebunan telah dinyatakan selesai ditangani.', 'Bone', -4.5600),
  ('Kebakaran hutan pinus Enrekang', 'Alla, Enrekang', -3.4300, 119.9900, '2026-12-08', 'Tinggi', 'Diverifikasi', NULL, TRUE, 'Api terpantau di kawasan hutan pinus, tim sedang menuju lokasi.', 'Enrekang', -3.4300),
  ('Kebakaran lahan Rantepao', 'Rantepao, Toraja Utara', -2.9700, 119.9000, '2026-12-09', 'Sedang', 'Selesai', NULL, FALSE, NULL, 'Toraja Utara', NULL),
  ('Laporan asap Tanete (belum diperiksa)', 'Tanete, Bulukumba', -5.4200, 120.4500, '2026-12-09', 'Rendah', 'Dilaporkan', NULL, FALSE, NULL, 'Bulukumba', -5.4200),
  ('Laporan kebakaran Jeneponto (ditolak)', 'Binamu, Jeneponto', -5.6800, 120.1400, '2026-12-09', 'Rendah', 'Ditolak', 'Setelah diperiksa, titik tersebut adalah pembakaran sampah terkendali.', FALSE, NULL, 'Jeneponto', -5.6800),
  ('Kebakaran lahan Pinrang (internal, belum terbit)', 'Lembang, Pinrang', -3.9900, 119.6500, '2026-12-07', 'Sedang', 'Diverifikasi', NULL, FALSE, 'Ringkasan siap terbit.', 'Pinrang', -3.9900)
)
INSERT INTO incidents (title, location_name, latitude, longitude, incident_date, severity, status,
    rejection_reason, is_published, published_at, public_summary, description, region_id,
    source_hotspot_id, is_simulation, created_by)
SELECT d.title, d.loc, d.lat, d.lon, d.dt::date, d.sev, d.st, d.rej, d.pub,
       CASE WHEN d.pub THEN now() - interval '1 day' END, d.summary,
       'CATATAN INTERNAL (simulasi): hanya untuk petugas.', r.id,
       (SELECT h.id FROM hotspots h WHERE h.latitude = d.hs_lat AND h.region_id = r.id AND h.source = 'SIMULASI' LIMIT 1),
       TRUE, (SELECT id FROM u)
FROM d JOIN regions r ON r.name = d.reg AND r.type <> 'provinsi'
WHERE NOT EXISTS (SELECT 1 FROM incidents i WHERE i.title = d.title);

-- Riwayat status awal untuk kejadian demo yang belum punya riwayat
INSERT INTO incident_status_history (incident_id, previous_status, new_status, note, changed_by)
SELECT i.id, NULL, 'Dilaporkan', 'Kejadian dibuat (simulasi).', i.created_by
FROM incidents i
WHERE i.is_simulation AND NOT EXISTS (SELECT 1 FROM incident_status_history h WHERE h.incident_id = i.id);

INSERT INTO incident_status_history (incident_id, previous_status, new_status, note, changed_by)
SELECT i.id, 'Dilaporkan', i.status, COALESCE(i.rejection_reason, 'Perubahan status (simulasi).'), i.created_by
FROM incidents i
WHERE i.is_simulation AND i.status <> 'Dilaporkan'
  AND (SELECT count(*) FROM incident_status_history h WHERE h.incident_id = i.id) = 1;

-- Peringatan simulasi: 2 aktif, 1 kedaluwarsa, 1 nonaktif
INSERT INTO alerts (title, message, region_id, level, start_at, end_at, is_active, is_simulation, created_by)
SELECT v.title, v.msg, r.id, v.lvl, now() + v.s::interval, now() + v.e::interval, v.act, TRUE,
       (SELECT id FROM users WHERE lower(email) = 'demo@karhutla.local')
FROM (VALUES
  ('Siaga Karhutla Maros', 'Beberapa titik api dilaporkan. Hindari pembakaran lahan.', 'Maros', 'Siaga', '-2 days', '3 days', TRUE),
  ('Waspada Karhutla Gowa', 'Musim kemarau, waspadai potensi api di lahan kering.', 'Gowa', 'Waspada', '-1 day', '5 days', TRUE),
  ('Waspada Bone (kedaluwarsa)', 'Peringatan lama yang sudah berakhir.', 'Bone', 'Waspada', '-10 days', '-2 days', TRUE),
  ('Siaga Enrekang (dinonaktifkan)', 'Peringatan dihentikan petugas.', 'Enrekang', 'Siaga', '-1 day', '4 days', FALSE)
) AS v(title, msg, region, lvl, s, e, act)
JOIN regions r ON r.name = v.region AND r.type <> 'provinsi'
WHERE NOT EXISTS (SELECT 1 FROM alerts a WHERE a.title = v.title);
