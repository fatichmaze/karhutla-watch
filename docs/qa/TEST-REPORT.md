# Test Report — Modul GIS, Halaman Publik, dan Hak Akses (Anggota 4)

Proyek: KARHUTLA WATCH · Kelompok 5 · RPL 2026 · Tanggal uji: 10 Desember 2026
Penyusun: Anggota 4 · Acuan test case: [TEST-CASE.md](TEST-CASE.md)

## 1. Ringkasan

| | Jumlah |
|---|---|
| Pemeriksaan otomatis dijalankan | 63 |
| Lulus | 63 |
| Gagal | 0 |
| Test case manual (TC-MAN-01..03) | Belum dijalankan (butuh internet / perangkat nyata) — lihat bagian 5 |

Rincian: uji API & hak akses 35/35, uji antarmuka browser 27/27, uji keamanan tampilan (XSS) 1/1.
Ada **6 temuan** untuk tim (bagian 4); satu di antaranya (F-01) menyentuh aturan privasi di dokumen acuan.

## 2. Lingkungan uji

| Komponen | Nilai |
|---|---|
| Sistem | Linux (kontainer), Node.js 22, npm 10 |
| Aplikasi | Next.js 16.5.0, React 19.3.1, build produksi (`npm run build` + `npm run start`) |
| Database | PostgreSQL 16.15 lokal; `schema.sql` + `seed.sql` + `seed-demo.sql` |
| Peta | Leaflet 1.9.4, react-leaflet 5.0.0 |
| Browser uji | Chromium (Playwright), desktop 1280×900 dan mobile 390×800 |
| Data | Data demo simulasi: 12 hotspot, 8 kejadian (4 terbit), 4 peringatan (2 aktif) |
| Backend yang diuji | Commit `69b3af8` "Complete backend audit and public API implementation" |

Batasan lingkungan: kontainer uji **tidak dapat mengakses ubin OpenStreetMap** sehingga latar peta pada tangkapan layar berwarna abu-abu
(marker, popup, dan interaksi tetap diuji). Tampilnya ubin OSM diuji manual (TC-MAN-01).
`next/font` (Google Fonts) juga tidak terjangkau di kontainer; untuk uji build, `layout.js` diganti sementara tanpa font lalu dikembalikan.
File `layout.js` pada ZIP/repositori **tidak diubah**.

## 3. Hasil per kelompok

| Kelompok | Test case | Hasil |
|---|---|---|
| Halaman & API publik | TC-PUB-01..14 | Lulus semua |
| Peringatan & kewaspadaan wilayah | TC-ALR-01..03, TC-UI-03..05 | Lulus semua |
| Peta publik | TC-MAP-01..05 | Lulus semua |
| Peta internal | TC-ADMMAP-01..06 | Lulus semua |
| Keamanan tampilan | TC-SEC-01 | Lulus |
| Daftar & detail publik, tampilan | TC-LST-01..05, TC-UI-01,02,06..08, TC-RSP-01 | Lulus semua |
| Hak akses & autentikasi | TC-ADM-01..08, TC-AUTH-01..07 | Lulus semua |
| Kinerja ringan | TC-PERF-01, TC-PERF-02 | Lulus |

### Kinerja ringan (lokal, bukan beban produksi)

| Pengukuran | Hasil | Target |
|---|---|---|
| `/api/public/incidents?limit=100`, rata-rata 20 permintaan | 2 ms (maks 3 ms) | < 500 ms |
| Beranda `/publik` siap (jaringan tenang), Chromium lokal, ubin OSM diblokir | ±1,0–1,3 detik | < 3 detik |
| `/api/hotspots?limit=100` (login) | 8 ms | — |

Angka ini dari 12 hotspot / 8 kejadian di mesin lokal; hanya menunjukkan tidak ada masalah kinerja pada data demo.
Dengan data FIRMS ribuan baris, uji ulang disarankan.

### Perbaikan selama pengujian

| Temuan saat uji | Perbaikan |
|---|---|
| Peta internal menghilang sesaat setiap filter diganti (kedip) | Peta tetap tampil dengan data sebelumnya selama data baru dimuat |
| Dua kegagalan awal pada skrip uji sendiri (menunggu elemen yang salah; menghitung `h1` tersembunyi karena Next 16 menyimpan halaman sebelumnya) | Skrip uji diperbaiki; bukan cacat aplikasi |

## 4. Temuan untuk tim

| ID | Tingkat | Temuan | Saran | Pemilik |
|---|---|---|---|---|
| F-01 | Sedang | Dokumen acuan 6.4 menyatakan peta publik memakai koordinat **dibulatkan 2 desimal**. API publik masih mengirim koordinat asli (mis. `-5.085`, `119.74` pada kejadian #6). Frontend membulatkan hanya pada tampilan; JSON mentah tetap presisi. | Bulatkan di query API publik (mis. `round(i.latitude::numeric, 2) AS latitude` pada `PUBLIC_INCIDENT_COLUMNS` di `src/lib/public-incidents.js`) atau ubah SRS bila pembulatan hanya di UI. | Anggota 2 |
| F-02 | Rendah | BR-05 / dokumen acuan 6.2 mengizinkan **menghapus** kejadian berstatus Dilaporkan yang belum terbit. API tidak punya `DELETE` (`docs/API.md` menyebut disengaja; `DELETE /api/incidents/1` → 405). | Putuskan: implementasikan penghapusan sesuai BR-05, atau revisi SRS/dokumen acuan agar konsisten. | Anggota 1 & 2 |
| F-03 | Rendah | Dokumen acuan §10 menyebut rute `/api/admin/*` dan `/api/public/*`; implementasi memakai `/api/incidents`, `/api/hotspots`, `/api/alerts` (admin) dan `/api/public/*`. | Samakan SRS/SAD dengan rute sebenarnya (dokumentasi harus sesuai implementasi, prinsip 12). | Anggota 1 |
| F-04 | Info | `src/app/layout.js` masih bawaan `create-next-app` (judul "Create Next App", `lang="en"`). | Ganti judul dan `lang="id"`. | Anggota 3 |
| F-05 | Info | Rute `/admin/login` belum ada di repositori saat pengujian; peta internal mengarahkan ke sana saat sesi tidak valid. | Sesuaikan tautan bila rute login berbeda. | Anggota 3 |
| F-06 | Info | `npm run build` mengunduh Google Fonts; build gagal tanpa internet. | Opsional: pakai `next/font/local`. | Anggota 3 |

## 5. Hal yang belum diuji

- **Ubin OpenStreetMap** (TC-MAN-01), **perangkat mobile nyata** (TC-MAN-02), **browser selain Chromium** (TC-MAN-03): jalankan manual.
- Fungsi petugas di luar peta (CRUD kejadian, alur status, form peringatan, dashboard, statistik): belum ada antarmuka petugas
  di repositori saat uji; aturan statusnya sudah dicakup skrip `scripts/api-smoke-test.mjs` milik Anggota 2.
- Pengujian beban dan data hotspot skala besar.
- Aksesibilitas formal (pembaca layar); baru pemeriksaan dasar (label form, `aria-label`, kontras badge).

## 6. Kesimpulan

Pada data demo, seluruh 63 pemeriksaan otomatis lulus: halaman publik hanya menampilkan data yang diizinkan, endpoint administratif
menolak akses tanpa sesi, peta publik dan internal bekerja sesuai aturan dokumen acuan, dan teks dari petugas tidak dieksekusi.
Sebelum pengumpulan, selesaikan F-01 (privasi koordinat) atau sepakati pengecualiannya di SRS, jalankan TC-MAN-01..03, lalu ulangi
`npm run qa:akses` dan `npm run qa:browser` setelah integrasi frontend petugas.

## Lampiran A — Keluaran uji API & hak akses (`npm run qa:akses`)

```text
PASS  TC-PUB-01  GET /api/public/regions tanpa login  -> status 200, 45 ms
PASS  TC-PUB-02  GET /api/public/incidents tanpa login  -> status 200, 6 ms
PASS  TC-PUB-03  GET /api/public/alerts tanpa login  -> status 200, 4 ms
PASS  TC-PUB-04  Semua kejadian publik berstatus Diverifikasi/Dalam Penanganan/Selesai  -> 4 kejadian
PASS  TC-PUB-05  Kolom internal tidak ada pada respons daftar publik  -> tidak ada kebocoran
PASS  TC-PUB-06  Teks catatan internal & alasan penolakan tidak muncul di API publik
PASS  TC-ALR-01  Hanya peringatan aktif (belum kedaluwarsa & is_active) yang tampil  -> 2 aktif
PASS  TC-ALR-02  Peringatan Siaga diurutkan sebelum Waspada
PASS  TC-ALR-03  Peringatan kedaluwarsa dan dinonaktifkan tidak tampil
PASS  TC-PUB-07  Filter severity=Tinggi hanya mengembalikan Tinggi
PASS  TC-PUB-08  Filter status=Dilaporkan ditolak (400)  -> status 400
PASS  TC-PUB-09  region_id tidak valid -> 400  -> status 400
PASS  TC-PUB-10  Rentang tanggal terbalik -> 400  -> status 400
PASS  TC-PUB-11  POST /api/public/incidents ditolak (405)  -> status 405
PASS  TC-PUB-11  PATCH /api/public/incidents ditolak (405)  -> status 405
PASS  TC-PUB-11  DELETE /api/public/incidents ditolak (405)  -> status 405
PASS  TC-ADM-01  GET /api/hotspots tanpa login -> 401  -> status 401
PASS  TC-ADM-02  GET /api/incidents tanpa login -> 401  -> status 401
PASS  TC-ADM-03  GET /api/alerts tanpa login -> 401  -> status 401
PASS  TC-ADM-04  POST /api/incidents tanpa login -> 401  -> status 401
PASS  TC-ADM-05  GET /api/incidents/1 tanpa login -> 401  -> status 401
PASS  TC-AUTH-01  /api/auth/me tanpa login -> authenticated=false
PASS  TC-AUTH-02  Login dengan password salah -> 401  -> status 401
PASS  TC-AUTH-03  Login dari Origin asing ditolak (403, proteksi CSRF)  -> status 403
PASS  TC-AUTH-04  Login benar -> 200 dan cookie sesi  -> status 200
PASS  TC-AUTH-05  Cookie sesi HttpOnly + SameSite
PASS  TC-ADM-06  GET /api/hotspots dengan sesi -> 200 dan ada data  -> 12 hotspot, 8 ms
PASS  TC-ADM-07  GET /api/incidents dengan sesi memuat seluruh kejadian termasuk belum terbit  -> 8 kejadian
PASS  TC-ADM-08  Hotspot read-only: POST /api/hotspots -> 405  -> status 405
PASS  TC-AUTH-06  Logout -> 200  -> status 200
PASS  TC-PUB-12  Detail kejadian belum terbit/ditolak/dilaporkan -> 404  -> 4 kejadian diuji
PASS  TC-PUB-13  Respons 404 identik dengan ID yang tidak ada (keberadaan tidak bocor)
PASS  TC-PUB-14  Detail kejadian terbit -> 200 tanpa kolom internal
PASS  TC-AUTH-07  Setelah logout, /api/hotspots kembali 401  -> status 401
PASS  TC-PERF-01  Waktu respons /api/public/incidents (20x) rata-rata < 500 ms  -> rata-rata 2 ms, maks 3 ms

RINGKASAN: 35/35 lulus, 0 gagal.
```

## Lampiran B — Keluaran uji browser (`npm run qa:browser`)

```text
PASS  TC-UI-01  Beranda publik memuat disclaimer prototipe akademik
PASS  TC-UI-02  Label DATA SIMULASI tampil pada data demonstrasi
PASS  TC-UI-03  Banner peringatan aktif tampil (2 peringatan)
PASS  TC-UI-04  Panel kewaspadaan: Maros=Siaga, Gowa=Waspada
PASS  TC-UI-05  Perluas daftar wilayah Normal menampilkan 22 wilayah
PASS  TC-MAP-01  Jumlah marker peta publik = jumlah kejadian terpublikasi (4)  -> 4 marker
PASS  TC-MAP-02  Peta publik tidak mengambil data hotspot/endpoint admin
PASS  TC-MAP-03  Popup kejadian memuat judul, tanggal, keparahan, status
PASS  TC-MAP-04  Popup publik tidak memuat catatan internal / status terbit
PASS  TC-PERF-02  Beranda publik siap (networkidle) < 3000 ms  -> 1020 ms
PASS  TC-UI-06  Tidak ada error JavaScript di konsol (beranda)
PASS  TC-LST-01  Daftar kejadian publik memuat 4 kartu
PASS  TC-LST-02  Filter keparahan=Tinggi menyisakan 2 kejadian dan URL ikut berubah
PASS  TC-LST-03  Tombol Reset mengembalikan 4 kejadian
PASS  TC-LST-04  Detail kejadian tampil dengan peta satu marker
PASS  TC-MAP-05  Koordinat publik dibulatkan maksimal 2 desimal  -> -3.43, 119.99
PASS  TC-UI-07  Tidak ada error JavaScript di konsol (daftar/detail)
PASS  TC-LST-05  Detail kejadian belum terbit (#1) menampilkan "tidak ditemukan"
PASS  TC-RSP-01  Tanpa scroll horizontal di mobile 390px: /publik  -> selisih 0px
PASS  TC-RSP-01  Tanpa scroll horizontal di mobile 390px: /publik/kejadian  -> selisih 0px
PASS  TC-ADMMAP-01  Peta internal tanpa login menampilkan pesan sesi tidak valid dan tanpa marker
PASS  TC-ADMMAP-02  Login petugas untuk uji peta internal  -> status 200
PASS  TC-ADMMAP-03  Peta internal menampilkan 12 hotspot (putus-putus) dan 8 kejadian  -> hotspot 12, kejadian 8
PASS  TC-ADMMAP-04  Popup hotspot memuat waktu deteksi, confidence, sumber, koordinat
PASS  TC-ADMMAP-05  Filter "Hanya kejadian" menyembunyikan hotspot
PASS  TC-ADMMAP-06  Filter wilayah Gowa menampilkan 2 hotspot + 1 kejadian (3 marker)  -> 3 marker
PASS  TC-UI-08  Tidak ada error JavaScript di konsol (peta internal)

RINGKASAN: 27/27 lulus, 0 gagal.

--- XSS_CHECK=yes ---
PASS  TC-SEC-01  Teks berisi tag HTML tampil sebagai teks (tidak dieksekusi, tidak jadi elemen)  -> executed=false, img=0, tampilSebagaiTeks=true

RINGKASAN: 1/1 lulus, 0 gagal.
```

## Lampiran C — Tangkapan layar

Latar peta abu-abu karena ubin OpenStreetMap tidak terjangkau di lingkungan uji.

| | |
|---|---|
| Beranda publik (desktop, popup terbuka) | `screenshots/beranda-publik-desktop.png` |
| Beranda publik (mobile 390 px) | `screenshots/beranda-publik-mobile.png` |
| Daftar kejadian | `screenshots/daftar-kejadian.png` |
| Detail kejadian | `screenshots/detail-kejadian.png` |
| Peta internal (popup hotspot) | `screenshots/peta-internal.png` |
