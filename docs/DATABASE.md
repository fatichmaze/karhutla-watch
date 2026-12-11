# Dokumentasi Database — Karhutla Watch

DBMS: PostgreSQL 14+. Enam tabel. File sumber: `database/schema.sql` (struktur),
`database/seed.sql` (wilayah), `database/migrations/` (perubahan untuk DB lama).

> Prototipe akademik. Bukan sistem peringatan dini resmi dan bukan prediksi kebakaran.

## Menyiapkan database lokal

```bash
createdb karhutla_watch_db
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -f database/seed.sql        # 1 provinsi + 21 kabupaten + 3 kota
cp .env.example .env.local                       # isi DATABASE_URL dan SESSION_SECRET
npm run create:petugas                           # buat akun petugas (interaktif)
```

- `schema.sql` tidak berisi `DROP`; menjalankannya pada DB yang sudah berisi hanya memunculkan error "already exists" tanpa mengubah data.
- `seed.sql` idempoten (aman diulang).
- DB lama (dibuat sebelum `users.is_active` ada): `psql "$DATABASE_URL" -f database/migrations/001_add_users_is_active.sql` (non-destruktif, idempoten).

## ERD

```mermaid
erDiagram
    regions ||--o{ regions : "parent_id (provinsi → kab/kota)"
    regions ||--o{ hotspots : "region_id"
    regions ||--o{ incidents : "region_id"
    regions ||--o{ alerts : "region_id"
    users ||--o{ incidents : "created_by"
    users ||--o{ incident_status_history : "changed_by"
    users ||--o{ alerts : "created_by"
    hotspots |o--o| incidents : "source_hotspot_id (UNIQUE)"
    incidents ||--o{ incident_status_history : "incident_id (CASCADE)"

    regions {
        int id PK
        varchar name
        varchar type "provinsi|kabupaten|kota"
        int parent_id FK
    }
    users {
        int id PK
        varchar name
        varchar email "unik (lower)"
        varchar password_hash
        varchar role "petugas"
        bool is_active
        timestamptz created_at
    }
    hotspots {
        int id PK
        double latitude
        double longitude
        timestamptz detected_at
        smallint confidence "0-100, boleh NULL"
        varchar source
        int region_id FK
        timestamptz created_at
    }
    incidents {
        int id PK
        varchar title
        varchar disaster_type "Karhutla"
        text description "internal"
        text public_summary
        varchar location_name
        double latitude
        double longitude
        date incident_date
        varchar severity "Rendah|Sedang|Tinggi"
        varchar status
        text rejection_reason
        int region_id FK
        int source_hotspot_id FK "UNIQUE"
        bool is_published
        timestamptz published_at
        bool is_simulation
        int created_by FK
        timestamptz created_at
        timestamptz updated_at
    }
    incident_status_history {
        int id PK
        int incident_id FK
        varchar previous_status "NULL untuk baris awal"
        varchar new_status
        text note
        int changed_by FK
        timestamptz changed_at
    }
    alerts {
        int id PK
        varchar title
        text message
        int region_id FK
        varchar level "Waspada|Siaga"
        timestamptz start_at
        timestamptz end_at
        bool is_active
        bool is_simulation
        int created_by FK
        timestamptz created_at
        timestamptz updated_at
    }
```

Semua PK berupa `INTEGER GENERATED ALWAYS AS IDENTITY`. Semua FK memakai
`ON DELETE RESTRICT`, kecuali `incident_status_history.incident_id` (`CASCADE`).

## Constraint penting

| Tabel                   | Constraint                         | Aturan                                                                     |
| ----------------------- | ---------------------------------- | -------------------------------------------------------------------------- |
| regions                 | `regions_type_name_unique`         | `(type, name)` unik                                                        |
| regions                 | `regions_parent_check`             | provinsi tanpa induk; kab/kota wajib punya induk                           |
| users                   | `users_email_lower_unique`         | email unik tanpa beda huruf besar/kecil                                    |
| users                   | `users_role_check`                 | role hanya `petugas`                                                       |
| hotspots                | `hotspots_confidence_check`        | 0–100 atau NULL                                                            |
| hotspots                | `hotspots_dedup_unique`            | `(source, latitude, longitude, detected_at)` unik → import ulang aman      |
| incidents               | `incidents_status_check`           | 5 status yang sah                                                          |
| incidents               | `incidents_published_status_check` | dipublikasikan hanya bila status Diverifikasi / Dalam Penanganan / Selesai |
| incidents               | `incidents_published_at_check`     | `published_at` terisi ⇔ `is_published`                                     |
| incidents               | `incidents_rejection_reason_check` | alasan wajib bila Ditolak, wajib kosong bila bukan                         |
| incidents               | `source_hotspot_id UNIQUE`         | satu hotspot maksimal untuk satu insiden                                   |
| incident_status_history | `history_note_required_check`      | catatan wajib untuk → Ditolak dan → Dilaporkan (selain baris awal)         |
| incident_status_history | `history_status_changed_check`     | status sebelum ≠ sesudah                                                   |
| alerts                  | `alerts_level_check`               | `Waspada` atau `Siaga`                                                     |
| alerts                  | `alerts_period_check`              | `end_at > start_at`                                                        |

Index: `hotspots(detected_at)`, `hotspots(region_id, detected_at)`,
`incidents(incident_date)`, `incidents(region_id, incident_date)`,
`incidents(status)`, `incidents(published_at DESC) WHERE is_published`,
`incident_status_history(incident_id, changed_at)`,
`alerts(is_active, start_at, end_at)`, `alerts(region_id)`.

## Aturan bisnis yang dijaga database dan aplikasi

**Perubahan status** (diterapkan API, `src/lib/incident-rules.js`):

| Dari             | Boleh ke                                       |
| ---------------- | ---------------------------------------------- |
| Dilaporkan       | Diverifikasi, Ditolak                          |
| Diverifikasi     | Dalam Penanganan, Selesai, Dilaporkan, Ditolak |
| Dalam Penanganan | Selesai                                        |
| Selesai          | — (final)                                      |
| Ditolak          | Dilaporkan                                     |

Ke **Ditolak** dan ke **Dilaporkan** wajib catatan, dan publikasi otomatis dicabut.

**Peringatan aktif**: `is_active = TRUE AND start_at <= now() AND now() < end_at`.
Status "Normal" tidak disimpan; wilayah tanpa peringatan aktif dianggap Normal.

## Data hotspot (NASA FIRMS)

Hotspot **import-only**: tidak ada endpoint tulis. Satu-satunya jalur masuk:

1. Unduh CSV dari <https://firms.modaps.eosdis.nasa.gov/> (Area/Country download, pilih rentang tanggal dan sensor).
2. Siapkan GeoJSON batas **kabupaten/kota** Sulawesi Selatan (dari anggota GIS atau sumber resmi). `region_id` ditentukan dari poligon karena FIRMS hanya memberi koordinat; nama fitur harus cocok dengan `regions.name` (awalan "Kabupaten"/"Kota" diabaikan).
3. Cek dulu tanpa menulis, lalu import:

```bash
npm run import:firms -- --csv firms.csv --boundaries kabkota-sulsel.geojson --dry-run
npm run import:firms -- --csv firms.csv --boundaries kabkota-sulsel.geojson
```

Perilaku: waktu = `acq_date` + `acq_time` (UTC); duplikat dilewati; titik di luar poligon dilewati dan dihitung; satu transaksi (gagal = tidak ada yang tersimpan).

**Kolom confidence.** Kolom bertipe angka 0–100. MODIS memberi angka (disimpan apa adanya). **VIIRS memberi kategori `l/n/h`** (bukan angka); importer menyimpannya sebagai `NULL` dan melaporkan jumlahnya, tanpa mengarang konversi angka. Konsekuensi: filter `confidence_min/max` di API hanya berlaku pada baris bernilai angka.

## Data Simulasi untuk Demonstrasi

Selain data historis NASA FIRMS, KARHUTLA WATCH menyediakan dataset simulasi untuk kebutuhan pengujian dan demonstrasi akademik.

File yang tersedia:

| File                                         | Keterangan                                |
| -------------------------------------------- | ----------------------------------------- |
| `database/seed-demo.sql`                     | Data simulasi awal                        |
| `database/hotspots-seed-demo.sql`            | 40 titik hotspot simulasi                 |
| `database/simulated/hotspots-simulation.csv` | Dataset hotspot simulasi dalam format CSV |
| `docs/DATASET-SIMULASI.md`                   | Dokumentasi dataset simulasi              |

**Catatan penggunaan:**

- Dataset simulasi bukan data kejadian kebakaran yang telah diverifikasi.
- Data simulasi digunakan untuk pengujian API, visualisasi peta, dan demonstrasi sistem.
- Data simulasi harus dibedakan dari data historis NASA FIRMS.
- Seluruh demonstrasi menggunakan penanda `DATA_SIMULASI` atau `is_simulation` sesuai jenis datanya.
- Jangan menganggap data simulasi sebagai informasi peringatan resmi.
