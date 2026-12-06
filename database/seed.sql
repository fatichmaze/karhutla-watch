-- =====================================================================
-- KARHUTLA WATCH
-- =====================================================================

-- ---------------------------------------------------------------------
-- BAGIAN 1: Wilayah (data referensi). Aman dijalankan ulang.
-- ---------------------------------------------------------------------

-- Provinsi
INSERT INTO regions (name, type, parent_id)
VALUES ('Sulawesi Selatan', 'provinsi', NULL)
ON CONFLICT (type, name) DO NOTHING;

-- Kabupaten/kota di Sulawesi Selatan (21 kabupaten + 3 kota = 24).
-- parent_id diambil dari provinsi lewat nama, bukan angka id.
INSERT INTO regions (name, type, parent_id)
SELECT v.name, v.type, p.id
FROM (VALUES
    ('Kepulauan Selayar',        'kabupaten'),
    ('Bulukumba',                'kabupaten'),
    ('Bantaeng',                 'kabupaten'),
    ('Jeneponto',                'kabupaten'),
    ('Takalar',                  'kabupaten'),
    ('Gowa',                     'kabupaten'),
    ('Sinjai',                   'kabupaten'),
    ('Maros',                    'kabupaten'),
    ('Pangkajene dan Kepulauan', 'kabupaten'),
    ('Barru',                    'kabupaten'),
    ('Bone',                     'kabupaten'),
    ('Soppeng',                  'kabupaten'),
    ('Wajo',                     'kabupaten'),
    ('Sidenreng Rappang',        'kabupaten'),
    ('Pinrang',                  'kabupaten'),
    ('Enrekang',                 'kabupaten'),
    ('Luwu',                     'kabupaten'),
    ('Tana Toraja',              'kabupaten'),
    ('Luwu Utara',               'kabupaten'),
    ('Luwu Timur',               'kabupaten'),
    ('Toraja Utara',             'kabupaten'),
    ('Makassar',                 'kota'),
    ('Parepare',                 'kota'),
    ('Palopo',                   'kota')
) AS v (name, type)
CROSS JOIN (
    SELECT id FROM regions
    WHERE type = 'provinsi' AND name = 'Sulawesi Selatan'
) AS p
ON CONFLICT (type, name) DO NOTHING;