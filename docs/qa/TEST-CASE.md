# Test Case — Modul GIS, Halaman Publik, dan Hak Akses (Anggota 4)

Proyek: KARHUTLA WATCH · Kelompok 5 · RPL 2026 · Penyusun: Anggota 4

Cakupan: peta Leaflet (publik & internal), halaman publik, API publik, hak akses, keamanan tampilan, responsivitas, dan kinerja ringan.
Test case fungsional modul lain (kejadian, status, publikasi, peringatan di sisi petugas) dipegang anggota masing-masing; di sini hanya
yang menyentuh peta dan halaman publik.

**Data uji:** `database/schema.sql` + `database/seed.sql` + `database/seed-demo.sql` (semua data demo berlabel simulasi).
**Akun uji:** `demo@karhutla.local` (dibuat oleh `seed-demo.sql`, hanya untuk lokal).
**Otomasi:** kolom "Skrip" menunjuk skrip yang menjalankan kasus tersebut. `M` = manual.

Cara menjalankan:

```bash
# 1. siapkan DB lokal + data demo (lihat docs/GIS-FRONTEND.md), lalu
npm run build && npm run start
# 2. uji API/akses (tanpa dependensi tambahan)
TEST_EMAIL=demo@karhutla.local TEST_PASSWORD='Demo#Karhutla2026' npm run qa:akses
# 3. uji browser (sekali: npm i -D playwright && npx playwright install chromium)
TEST_EMAIL=demo@karhutla.local TEST_PASSWORD='Demo#Karhutla2026' npm run qa:browser
```

Kolom "Acuan" merujuk Aturan Bisnis (BR) / Bagian dokumen acuan / Kriteria Keberhasilan (KK).

## A. Halaman & API publik

| ID | Skenario | Langkah | Hasil diharapkan | Acuan | Skrip |
|---|---|---|---|---|---|
| TC-PUB-01..03 | Endpoint publik dapat diakses tanpa login | GET `/api/public/regions`, `/incidents`, `/alerts` tanpa cookie | 200 `success:true` | KK-A3, BR-14 | akses |
| TC-PUB-04 | Hanya status yang boleh terbit | GET `/api/public/incidents` | Semua berstatus Diverifikasi/Dalam Penanganan/Selesai | BR-08, BR-10 | akses |
| TC-PUB-05 | Kolom internal tidak bocor | Periksa kunci JSON daftar publik | Tidak ada `description`, `rejection_reason`, `created_by`, `source_hotspot_id`, `is_published`, dll. | BR-10, §6.9 | akses |
| TC-PUB-06 | Catatan internal & alasan penolakan tidak bocor | Cari teks internal pada seluruh respons publik | Tidak ditemukan | §6.9 | akses |
| TC-PUB-07 | Filter keparahan | `?severity=Tinggi` | Hanya kejadian Tinggi | §6.7 | akses |
| TC-PUB-08 | Filter status terlarang | `?status=Dilaporkan` | 400 | BR-10 | akses |
| TC-PUB-09 | Filter wilayah tidak valid | `?region_id=abc` | 400 | — | akses |
| TC-PUB-10 | Rentang tanggal terbalik | `start_date` > `end_date` | 400 | — | akses |
| TC-PUB-11 | API publik read-only | POST/PATCH/DELETE `/api/public/incidents` | 405 | BR-14 | akses |
| TC-PUB-12 | Kejadian belum terbit tak bisa dibuka | GET detail publik untuk kejadian Dilaporkan/Ditolak/belum terbit | 404 | BR-10, KK-E | akses |
| TC-PUB-13 | Keberadaan tidak bocor | Bandingkan body 404 kejadian tersembunyi vs ID tak ada | Identik | BR-10 | akses |
| TC-PUB-14 | Detail kejadian terbit | GET detail kejadian terbit | 200 tanpa kolom internal | BR-10 | akses |

## B. Peringatan & kewaspadaan wilayah

| ID | Skenario | Langkah | Hasil diharapkan | Acuan | Skrip |
|---|---|---|---|---|---|
| TC-ALR-01 | Hanya peringatan aktif | GET `/api/public/alerts` | Semua `start_at ≤ sekarang < end_at` dan `is_active` | BR-11 | akses |
| TC-ALR-02 | Urutan | Periksa urutan | Siaga sebelum Waspada | §6.6 | akses |
| TC-ALR-03 | Kedaluwarsa/nonaktif tak tampil | Cek judul peringatan kedaluwarsa & dinonaktifkan | Tidak ada di hasil | BR-11, KK-D | akses |
| TC-UI-03 | Banner peringatan | Buka `/publik` | 2 banner (seed demo) | BR-13 | browser |
| TC-UI-04 | Panel kewaspadaan | Buka `/publik` | Maros=Siaga, Gowa=Waspada | BR-12 | browser |
| TC-UI-05 | Wilayah Normal | Klik "Tampilkan wilayah berstatus Normal" | 22 wilayah Normal tampil | BR-12 | browser |

## C. Peta (Leaflet)

| ID | Skenario | Langkah | Hasil diharapkan | Acuan | Skrip |
|---|---|---|---|---|---|
| TC-MAP-01 | Marker peta publik | Buka `/publik` | Jumlah marker = jumlah kejadian terpublikasi (4) | §6.4 | browser |
| TC-MAP-02 | Peta publik tanpa data internal | Pantau request jaringan | Tidak ada request ke `/api/hotspots`, `/api/incidents`, `/api/alerts` | §6.4, BR-14 | browser |
| TC-MAP-03 | Popup kejadian | Klik marker | Judul, tanggal, keparahan, status tampil | §6.4 | browser |
| TC-MAP-04 | Popup publik aman | Klik marker | Tanpa catatan internal / status terbit | §6.9 | browser |
| TC-MAP-05 | Pembulatan koordinat | Buka detail kejadian | Koordinat maks. 2 desimal | §6.4 | browser |
| TC-ADMMAP-01 | Peta internal wajib login | Buka `/admin/peta` tanpa login | Pesan "Sesi tidak valid", tanpa marker | BR-14, KK-A2 | browser |
| TC-ADMMAP-02 | Login petugas | POST login | 200 | KK-A1 | browser |
| TC-ADMMAP-03 | Hotspot + kejadian | Buka `/admin/peta` setelah login | 12 hotspot (ring putus-putus) + 8 kejadian | §6.4, KK-B | browser |
| TC-ADMMAP-04 | Popup hotspot | Klik hotspot | Waktu deteksi, confidence, sumber, koordinat | §6.3 | browser |
| TC-ADMMAP-05 | Filter jenis data | Pilih "Hanya kejadian" | Hotspot hilang, 8 kejadian | §6.4 | browser |
| TC-ADMMAP-06 | Filter wilayah | Pilih Gowa | 3 marker (2 hotspot + 1 kejadian) | §6.4 | browser |
| TC-SEC-01 | Teks aman (anti-XSS) | Sisipkan kejadian terbit berjudul `<img src=x onerror=window.__xss=1>` dan ringkasan `<script>…`; buka `/publik`, klik semua marker | Tampil sebagai teks, tidak dieksekusi | §10 keamanan | browser (`XSS_CHECK=yes`) |
| TC-MAN-01 | Peta dasar OSM | Buka `/publik` dengan internet | Ubin OpenStreetMap tampil, atribusi tampil | §6.4 | M |

SQL untuk TC-SEC-01 (hapus lagi setelah uji):

```sql
INSERT INTO incidents (title,location_name,latitude,longitude,incident_date,severity,status,
  is_published,published_at,public_summary,region_id,is_simulation,created_by)
SELECT '<img src=x onerror=window.__xss=1>','<b>XSS</b> uji',-5.1,119.7,'2026-12-09','Rendah','Diverifikasi',
  TRUE,now(),'<script>window.__xss=1</script>',r.id,TRUE,u.id
FROM regions r, users u WHERE r.name='Gowa' AND u.email='demo@karhutla.local';
-- setelah uji:
DELETE FROM incident_status_history WHERE incident_id IN (SELECT id FROM incidents WHERE title LIKE '<img%');
DELETE FROM incidents WHERE title LIKE '<img%';
```

## D. Daftar & detail kejadian publik, tampilan

| ID | Skenario | Langkah | Hasil diharapkan | Acuan | Skrip |
|---|---|---|---|---|---|
| TC-LST-01 | Daftar publik | Buka `/publik/kejadian` | 4 kartu | §6.9 | browser |
| TC-LST-02 | Filter | Pilih keparahan Tinggi → Terapkan | 2 kartu, URL memuat `severity=Tinggi` | §6.7 | browser |
| TC-LST-03 | Reset filter | Klik Reset | 4 kartu | — | browser |
| TC-LST-04 | Detail | Klik kartu | Halaman detail dengan peta 1 marker | §6.9 | browser |
| TC-LST-05 | Detail tak terbit | Buka `/publik/kejadian/{id belum terbit}` | Pesan "tidak ditemukan" | BR-10 | browser |
| TC-UI-01 | Disclaimer | Buka `/publik` | Disclaimer prototipe akademik tampil | BR-15 | browser |
| TC-UI-02 | Label simulasi | Buka `/publik` | Label DATA SIMULASI tampil | BR-15 | browser |
| TC-UI-06..08 | Konsol bersih | Pantau console | Tanpa error JavaScript | — | browser |
| TC-RSP-01 | Responsif mobile | Viewport 390 px: `/publik`, `/publik/kejadian` | Tanpa scroll horizontal | KK-E, NFR-4 | browser |
| TC-MAN-02 | Perangkat nyata | Buka di HP Android/iOS | Peta dapat di-zoom/geser, popup terbaca | NFR-4 | M |
| TC-MAN-03 | Browser lain | Firefox, Safari/Edge | Tampilan setara Chrome | — | M |

## E. Hak akses & autentikasi (integrasi dengan backend)

| ID | Skenario | Langkah | Hasil diharapkan | Acuan | Skrip |
|---|---|---|---|---|---|
| TC-ADM-01..05 | Endpoint admin tanpa sesi | GET `/api/hotspots`, `/incidents`, `/alerts`, `/incidents/1`; POST `/incidents` | 401 | BR-14, KK-A2 | akses |
| TC-AUTH-01 | Status sesi | GET `/api/auth/me` tanpa login | `authenticated:false` | — | akses |
| TC-AUTH-02 | Login salah | Password salah | 401 | KK-A1 | akses |
| TC-AUTH-03 | Proteksi CSRF | Login dengan `Origin` asing | 403 | §10 keamanan | akses |
| TC-AUTH-04 | Login benar | Kredensial demo | 200 + cookie `karhutla_session` | KK-A1 | akses |
| TC-AUTH-05 | Atribut cookie | Periksa `Set-Cookie` | HttpOnly + SameSite | §10 keamanan | akses |
| TC-ADM-06 | Hotspot dengan sesi | GET `/api/hotspots` | 200, ada data | KK-B | akses |
| TC-ADM-07 | Kejadian dengan sesi | GET `/api/incidents` | Memuat kejadian belum terbit | §6.2 | akses |
| TC-ADM-08 | Hotspot read-only | POST `/api/hotspots` dengan sesi | 405 | BR-07 | akses |
| TC-AUTH-06 | Logout | POST `/api/auth/logout` | 200 | KK-A1 | akses |
| TC-AUTH-07 | Sesi berakhir | GET `/api/hotspots` setelah logout | 401 | KK-A2 | akses |

## F. Kinerja ringan

| ID | Skenario | Langkah | Hasil diharapkan | Acuan | Skrip |
|---|---|---|---|---|---|
| TC-PERF-01 | Waktu respons API publik | 20× GET `/api/public/incidents?limit=100` | Rata-rata < 500 ms | NFR-2, KK-F | akses |
| TC-PERF-02 | Waktu muat beranda | Buka `/publik` hingga jaringan tenang | < 3000 ms (lokal) | NFR-2, KK-F | browser |
