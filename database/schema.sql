-- =====================================================================
-- KARHUTLA WATCH - Skema database PostgreSQL (6 tabel)
--
-- Untuk database BARU yang masih kosong:
--   psql "$DATABASE_URL" -f database/schema.sql
--   psql "$DATABASE_URL" -f database/seed.sql
--
-- File ini tidak berisi DROP, sehingga menjalankannya pada database yang
-- sudah berisi hanya menghasilkan error "already exists" tanpa mengubah
-- data. Perubahan skema untuk database yang sudah ada diberikan sebagai
-- file idempoten di database/migrations/.
-- =====================================================================

-- ---------------------------------------------------------------------
-- BAGIAN 1: regions, users, hotspots
-- ---------------------------------------------------------------------

-- Wilayah: provinsi (induk) dan kabupaten/kota (anak).
CREATE TABLE regions (
    id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name       VARCHAR(100) NOT NULL,
    type       VARCHAR(20)  NOT NULL,
    parent_id  INTEGER REFERENCES regions (id) ON DELETE RESTRICT,
    CONSTRAINT regions_type_check
        CHECK (type IN ('provinsi', 'kabupaten', 'kota')),
    CONSTRAINT regions_type_name_unique
        UNIQUE (type, name),
    CONSTRAINT regions_parent_check
        CHECK (
            (type = 'provinsi' AND parent_id IS NULL)
            OR (type <> 'provinsi' AND parent_id IS NOT NULL)
        ),
    CONSTRAINT regions_not_own_parent_check
        CHECK (parent_id IS NULL OR parent_id <> id)
);

-- Akun Administrator/Petugas. Pengunjung publik tidak punya akun.
CREATE TABLE users (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name           VARCHAR(100) NOT NULL,
    email          VARCHAR(255) NOT NULL,
    password_hash  VARCHAR(255) NOT NULL,
    role           VARCHAR(20)  NOT NULL DEFAULT 'petugas',
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT users_role_check CHECK (role = 'petugas')
);

-- Email unik tanpa membedakan huruf besar/kecil; juga dipakai untuk login.
CREATE UNIQUE INDEX users_email_lower_unique ON users (lower(email));

-- Titik panas (read-only dari sisi aplikasi; data masuk lewat seed/import).
CREATE TABLE hotspots (
    id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    latitude     DOUBLE PRECISION NOT NULL,
    longitude    DOUBLE PRECISION NOT NULL,
    detected_at  TIMESTAMPTZ      NOT NULL,
    confidence   SMALLINT,
    source       VARCHAR(100)     NOT NULL,
    region_id    INTEGER          NOT NULL REFERENCES regions (id) ON DELETE RESTRICT,
    created_at   TIMESTAMPTZ      NOT NULL DEFAULT now(),
    CONSTRAINT hotspots_latitude_check
        CHECK (latitude BETWEEN -90 AND 90),
    CONSTRAINT hotspots_longitude_check
        CHECK (longitude BETWEEN -180 AND 180),
    CONSTRAINT hotspots_confidence_check
        CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 100),
    CONSTRAINT hotspots_dedup_unique
        UNIQUE (source, latitude, longitude, detected_at)
);

-- Filter hotspot per tanggal, serta per wilayah + tanggal (monitoring & statistik).
CREATE INDEX hotspots_detected_at_idx    ON hotspots (detected_at);
CREATE INDEX hotspots_region_detected_idx ON hotspots (region_id, detected_at);

-- ---------------------------------------------------------------------
-- BAGIAN 2: incidents dan incident_status_history
-- ---------------------------------------------------------------------

-- Data kejadian kebakaran hutan dan lahan.
CREATE TABLE incidents (
    id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title               VARCHAR(200)     NOT NULL,
    disaster_type       VARCHAR(30)      NOT NULL DEFAULT 'Karhutla',
    description         TEXT,
    public_summary      TEXT,
    location_name       VARCHAR(200)     NOT NULL,
    latitude            DOUBLE PRECISION NOT NULL,
    longitude           DOUBLE PRECISION NOT NULL,
    incident_date       DATE             NOT NULL,
    severity            VARCHAR(20)      NOT NULL,
    status              VARCHAR(30)      NOT NULL DEFAULT 'Dilaporkan',
    rejection_reason    TEXT,
    region_id           INTEGER          NOT NULL REFERENCES regions (id) ON DELETE RESTRICT,
    source_hotspot_id   INTEGER          UNIQUE REFERENCES hotspots (id) ON DELETE RESTRICT,
    is_published        BOOLEAN          NOT NULL DEFAULT FALSE,
    published_at        TIMESTAMPTZ,
    is_simulation       BOOLEAN          NOT NULL DEFAULT FALSE,
    created_by          INTEGER          NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    created_at          TIMESTAMPTZ      NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ      NOT NULL DEFAULT now(),

    CONSTRAINT incidents_disaster_type_check
        CHECK (disaster_type = 'Karhutla'),

    CONSTRAINT incidents_latitude_check
        CHECK (latitude BETWEEN -90 AND 90),

    CONSTRAINT incidents_longitude_check
        CHECK (longitude BETWEEN -180 AND 180),

    CONSTRAINT incidents_severity_check
        CHECK (severity IN ('Rendah', 'Sedang', 'Tinggi')),

    CONSTRAINT incidents_status_check
        CHECK (
            status IN (
                'Dilaporkan',
                'Diverifikasi',
                'Dalam Penanganan',
                'Selesai',
                'Ditolak'
            )
        ),

    CONSTRAINT incidents_published_status_check
        CHECK (
            NOT is_published
            OR status IN ('Diverifikasi', 'Dalam Penanganan', 'Selesai')
        ),

    CONSTRAINT incidents_published_at_check
        CHECK (
            (is_published = TRUE AND published_at IS NOT NULL)
            OR (is_published = FALSE AND published_at IS NULL)
        ),

    CONSTRAINT incidents_rejection_reason_check
        CHECK (
            (
                status = 'Ditolak'
                AND rejection_reason IS NOT NULL
                AND length(trim(rejection_reason)) > 0
            )
            OR
            (
                status <> 'Ditolak'
                AND rejection_reason IS NULL
            )
        )
);

-- Filter kejadian berdasarkan tanggal, wilayah, dan status.
CREATE INDEX incidents_date_idx ON incidents (incident_date);
CREATE INDEX incidents_region_date_idx ON incidents (region_id, incident_date);
CREATE INDEX incidents_status_idx ON incidents (status);
CREATE INDEX incidents_published_idx ON incidents (published_at DESC) WHERE is_published = TRUE;

-- Riwayat setiap perubahan status kejadian.
CREATE TABLE incident_status_history (
    id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    incident_id       INTEGER      NOT NULL REFERENCES incidents (id) ON DELETE CASCADE,
    previous_status   VARCHAR(30),
    new_status        VARCHAR(30)  NOT NULL,
    note              TEXT,
    changed_by        INTEGER      NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    changed_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT history_previous_status_check
        CHECK (
            previous_status IS NULL
            OR previous_status IN (
                'Dilaporkan',
                'Diverifikasi',
                'Dalam Penanganan',
                'Selesai',
                'Ditolak'
            )
        ),

    CONSTRAINT history_new_status_check
        CHECK (
            new_status IN (
                'Dilaporkan',
                'Diverifikasi',
                'Dalam Penanganan',
                'Selesai',
                'Ditolak'
            )
        ),

    CONSTRAINT history_note_required_check
        CHECK (
            NOT (
                new_status = 'Ditolak'
                OR (new_status = 'Dilaporkan' AND previous_status IS NOT NULL)
            )
            OR (note IS NOT NULL AND length(trim(note)) > 0)
        ),

    CONSTRAINT history_initial_row_check
        CHECK (
            previous_status IS NOT NULL
            OR new_status = 'Dilaporkan'
        ),

    CONSTRAINT history_status_changed_check
        CHECK (
            previous_status IS NULL
            OR previous_status <> new_status
        )
);

-- Riwayat kejadian diurutkan berdasarkan waktu perubahan.
CREATE INDEX incident_history_incident_date_idx
    ON incident_status_history (incident_id, changed_at);

-- ---------------------------------------------------------------------
-- BAGIAN 3: alerts
-- ---------------------------------------------------------------------

-- Informasi peringatan/kewaspadaan per kabupaten/kota.
-- Peringatan dianggap AKTIF jika: is_active = TRUE dan
-- start_at <= now() < end_at. Status "Normal" tidak disimpan
-- (wilayah tanpa peringatan aktif dianggap Normal).
CREATE TABLE alerts (
    id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title          VARCHAR(200) NOT NULL,
    message        TEXT         NOT NULL,
    region_id      INTEGER      NOT NULL REFERENCES regions (id) ON DELETE RESTRICT,
    level          VARCHAR(10)  NOT NULL,
    start_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    end_at         TIMESTAMPTZ  NOT NULL,
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    is_simulation  BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by     INTEGER      NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT alerts_level_check
        CHECK (level IN ('Waspada', 'Siaga')),

    CONSTRAINT alerts_period_check
        CHECK (end_at > start_at)
);

-- Query peringatan aktif (dashboard dan halaman publik).
CREATE INDEX alerts_active_period_idx ON alerts (is_active, start_at, end_at);
-- Tingkat kewaspadaan per wilayah.
CREATE INDEX alerts_region_idx ON alerts (region_id);
