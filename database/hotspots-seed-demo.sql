-- KARHUTLA WATCH
-- Dataset 40 titik hotspot simulasi untuk demonstrasi akademik.
-- BUKAN data hasil pengamatan satelit, NASA FIRMS, atau laporan lapangan.
--
-- region_id diambil melalui subquery berdasarkan:
--   1. nama wilayah,
--   2. tipe wilayah,
--   3. induk provinsi Sulawesi Selatan.
--
-- Aman dijalankan ulang karena menggunakan constraint deduplikasi.
-- Pastikan schema.sql dan seed.sql sudah dijalankan terlebih dahulu.

BEGIN;

WITH demo (
    latitude,
    longitude,
    detected_at,
    confidence,
    source,
    region_name,
    region_type
) AS (
    VALUES
    (-6.119000, 120.459000, TIMESTAMPTZ '2026-10-03 08:15:00+08:00', 67, 'DATA_SIMULASI', 'Kepulauan Selayar', 'kabupaten'),
    (-5.550000, 120.200000, TIMESTAMPTZ '2026-10-05 09:20:00+08:00', 72, 'DATA_SIMULASI', 'Bulukumba', 'kabupaten'),
    (-5.532000, 120.221000, TIMESTAMPTZ '2026-10-12 11:10:00+08:00', 81, 'DATA_SIMULASI', 'Bulukumba', 'kabupaten'),
    (-5.550000, 119.940000, TIMESTAMPTZ '2026-10-07 10:30:00+08:00', 64, 'DATA_SIMULASI', 'Bantaeng', 'kabupaten'),
    (-5.532000, 119.961000, TIMESTAMPTZ '2026-10-14 14:05:00+08:00', 88, 'DATA_SIMULASI', 'Bantaeng', 'kabupaten'),
    (-5.680000, 119.730000, TIMESTAMPTZ '2026-10-09 07:45:00+08:00', 59, 'DATA_SIMULASI', 'Jeneponto', 'kabupaten'),
    (-5.662000, 119.751000, TIMESTAMPTZ '2026-10-16 13:20:00+08:00', 76, 'DATA_SIMULASI', 'Jeneponto', 'kabupaten'),
    (-5.420000, 119.450000, TIMESTAMPTZ '2026-10-11 08:50:00+08:00', 83, 'DATA_SIMULASI', 'Takalar', 'kabupaten'),
    (-5.402000, 119.471000, TIMESTAMPTZ '2026-10-18 15:40:00+08:00', 68, 'DATA_SIMULASI', 'Takalar', 'kabupaten'),
    (-5.205000, 119.465000, TIMESTAMPTZ '2026-10-13 09:00:00+08:00', 91, 'DATA_SIMULASI', 'Gowa', 'kabupaten'),
    (-5.187000, 119.486000, TIMESTAMPTZ '2026-10-20 12:35:00+08:00', 74, 'DATA_SIMULASI', 'Gowa', 'kabupaten'),
    (-5.125000, 120.255000, TIMESTAMPTZ '2026-10-15 06:55:00+08:00', 62, 'DATA_SIMULASI', 'Sinjai', 'kabupaten'),
    (-5.005000, 119.573000, TIMESTAMPTZ '2026-10-17 10:15:00+08:00', 79, 'DATA_SIMULASI', 'Maros', 'kabupaten'),
    (-4.987000, 119.594000, TIMESTAMPTZ '2026-10-22 16:20:00+08:00', 86, 'DATA_SIMULASI', 'Maros', 'kabupaten'),
    (-4.835000, 119.550000, TIMESTAMPTZ '2026-10-19 07:30:00+08:00', 71, 'DATA_SIMULASI', 'Pangkajene dan Kepulauan', 'kabupaten'),
    (-4.817000, 119.571000, TIMESTAMPTZ '2026-10-24 13:45:00+08:00', 93, 'DATA_SIMULASI', 'Pangkajene dan Kepulauan', 'kabupaten'),
    (-4.420000, 119.620000, TIMESTAMPTZ '2026-10-21 11:10:00+08:00', 66, 'DATA_SIMULASI', 'Barru', 'kabupaten'),
    (-4.538000, 120.320000, TIMESTAMPTZ '2026-10-23 08:25:00+08:00', 82, 'DATA_SIMULASI', 'Bone', 'kabupaten'),
    (-4.520000, 120.341000, TIMESTAMPTZ '2026-10-28 14:55:00+08:00', 75, 'DATA_SIMULASI', 'Bone', 'kabupaten'),
    (-4.350000, 119.890000, TIMESTAMPTZ '2026-10-25 09:40:00+08:00', 69, 'DATA_SIMULASI', 'Soppeng', 'kabupaten'),
    (-4.130000, 120.030000, TIMESTAMPTZ '2026-10-27 15:10:00+08:00', 87, 'DATA_SIMULASI', 'Wajo', 'kabupaten'),
    (-3.930000, 119.800000, TIMESTAMPTZ '2026-10-29 07:20:00+08:00', 73, 'DATA_SIMULASI', 'Sidenreng Rappang', 'kabupaten'),
    (-3.912000, 119.821000, TIMESTAMPTZ '2026-11-03 12:50:00+08:00', 90, 'DATA_SIMULASI', 'Sidenreng Rappang', 'kabupaten'),
    (-3.790000, 119.650000, TIMESTAMPTZ '2026-10-31 10:05:00+08:00', 61, 'DATA_SIMULASI', 'Pinrang', 'kabupaten'),
    (-3.772000, 119.671000, TIMESTAMPTZ '2026-11-05 16:35:00+08:00', 84, 'DATA_SIMULASI', 'Pinrang', 'kabupaten'),
    (-3.560000, 119.770000, TIMESTAMPTZ '2026-11-02 08:10:00+08:00', 78, 'DATA_SIMULASI', 'Enrekang', 'kabupaten'),
    (-3.542000, 119.791000, TIMESTAMPTZ '2026-11-07 14:25:00+08:00', 95, 'DATA_SIMULASI', 'Enrekang', 'kabupaten'),
    (-3.380000, 120.370000, TIMESTAMPTZ '2026-11-04 06:45:00+08:00', 70, 'DATA_SIMULASI', 'Luwu', 'kabupaten'),
    (-3.362000, 120.391000, TIMESTAMPTZ '2026-11-09 11:55:00+08:00', 89, 'DATA_SIMULASI', 'Luwu', 'kabupaten'),
    (-3.100000, 119.850000, TIMESTAMPTZ '2026-11-06 09:30:00+08:00', 65, 'DATA_SIMULASI', 'Tana Toraja', 'kabupaten'),
    (-3.082000, 119.871000, TIMESTAMPTZ '2026-11-11 15:20:00+08:00', 80, 'DATA_SIMULASI', 'Tana Toraja', 'kabupaten'),
    (-2.550000, 120.320000, TIMESTAMPTZ '2026-11-08 07:05:00+08:00', 92, 'DATA_SIMULASI', 'Luwu Utara', 'kabupaten'),
    (-2.532000, 120.341000, TIMESTAMPTZ '2026-11-13 13:35:00+08:00', 77, 'DATA_SIMULASI', 'Luwu Utara', 'kabupaten'),
    (-2.640000, 121.090000, TIMESTAMPTZ '2026-11-10 10:50:00+08:00', 63, 'DATA_SIMULASI', 'Luwu Timur', 'kabupaten'),
    (-2.622000, 121.111000, TIMESTAMPTZ '2026-11-15 16:05:00+08:00', 85, 'DATA_SIMULASI', 'Luwu Timur', 'kabupaten'),
    (-2.970000, 119.900000, TIMESTAMPTZ '2026-11-12 08:40:00+08:00', 72, 'DATA_SIMULASI', 'Toraja Utara', 'kabupaten'),
    (-2.952000, 119.921000, TIMESTAMPTZ '2026-11-17 14:15:00+08:00', 94, 'DATA_SIMULASI', 'Toraja Utara', 'kabupaten'),
    (-5.147000, 119.432000, TIMESTAMPTZ '2026-11-14 11:25:00+08:00', 68, 'DATA_SIMULASI', 'Makassar', 'kota'),
    (-4.013000, 119.625000, TIMESTAMPTZ '2026-11-19 07:50:00+08:00', 81, 'DATA_SIMULASI', 'Parepare', 'kota'),
    (-2.990000, 120.200000, TIMESTAMPTZ '2026-11-24 15:30:00+08:00', 74, 'DATA_SIMULASI', 'Palopo', 'kota')
),
resolved AS (
    SELECT
        d.latitude,
        d.longitude,
        d.detected_at,
        d.confidence,
        d.source,
        (
            SELECT r.id
            FROM regions r
            JOIN regions p
                ON p.id = r.parent_id
            WHERE r.name = d.region_name
              AND r.type = d.region_type
              AND p.name = 'Sulawesi Selatan'
              AND p.type = 'provinsi'
        ) AS region_id
    FROM demo d
)
INSERT INTO hotspots (
    latitude,
    longitude,
    detected_at,
    confidence,
    source,
    region_id
)
SELECT
    latitude,
    longitude,
    detected_at,
    confidence,
    source,
    region_id
FROM resolved
ON CONFLICT ON CONSTRAINT hotspots_dedup_unique DO NOTHING;
COMMIT;