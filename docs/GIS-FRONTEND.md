# Modul GIS & Halaman Publik (Anggota 4)

Dokumentasi singkat kode peta Leaflet dan halaman publik KARHUTLA WATCH.

> Prototipe akademik. Bukan sistem peringatan dini resmi dan bukan prediksi kebakaran.

## Menyiapkan data demo lokal

```bash
npm install                                   # menarik leaflet & react-leaflet
createdb karhutla_watch
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -f database/seed.sql
psql "$DATABASE_URL" -f database/seed-demo.sql   # data SIMULASI + akun demo
cp .env.example .env.local                    # isi DATABASE_URL dan SESSION_SECRET
npm run dev
```

`seed-demo.sql` berisi 12 hotspot, 8 kejadian (campuran status/publikasi), dan 4 peringatan (2 aktif, 1 kedaluwarsa, 1 nonaktif),
seluruhnya `is_simulation = true`. Akun demo: `demo@karhutla.local` / `Demo#Karhutla2026` — **hanya untuk lokal, jangan dipakai di server nyata**.
Seed relatif terhadap waktu saat dijalankan (peringatan berlaku "sekarang ± beberapa hari"); jalankan ulang pada DB baru bila peringatan sudah kedaluwarsa.

## Halaman

| URL | Fungsi | Akses |
|---|---|---|
| `/` | Dialihkan ke `/publik` | Publik |
| `/publik` | Beranda: peringatan aktif, panel kewaspadaan wilayah, peta kejadian terpublikasi, kejadian terbaru | Publik |
| `/publik/kejadian` | Daftar kejadian terpublikasi + filter wilayah/status/keparahan/tanggal + paginasi | Publik |
| `/publik/kejadian/{id}` | Detail kejadian + peta | Publik |
| `/admin/peta` | Peta internal: hotspot + semua kejadian, filter wilayah/jenis data/tanggal | Petugas (API memeriksa sesi) |

## Struktur kode

```
src/components/map/
  KarhutlaMap.js     Komponen Leaflet reusable (props: incidents, hotspots, mode='public'|'admin')
  MapLoader.js       Pembungkus next/dynamic (ssr:false) -- impor inilah yang dipakai halaman
  MapLegend.js       Legenda warna keparahan + hotspot
  AdminMapPage.js    Halaman peta internal (filter, ambil data /api/hotspots & /api/incidents)
src/components/publik/
  PublicHome.js, IncidentListPage.js, IncidentDetail.js, IncidentCard.js,
  AlertBanner.js, RegionAwarenessPanel.js, Common.js
src/lib/
  map-utils.js       Warna, pembulatan koordinat, format tanggal WITA, hitung level wilayah
  api-client.js      fetchJson / fetchAllPages
  use-fetch.js       Hook pemuat data
src/app/publik/...   Route + layout publik (disclaimer, navigasi, footer)
src/app/admin/peta/  Route peta internal
```

## Keputusan desain

- **Sumber data dipisahkan dari komponen peta.** `KarhutlaMap` hanya menerima props. Peta publik memberi data dari `/api/public/*`;
  peta internal dari `/api/hotspots` dan `/api/incidents` (dokumen acuan 6.4).
- **Peta publik tidak menampilkan hotspot** dan membulatkan koordinat ke 2 desimal (~1 km). Peta internal memakai koordinat asli.
- **Teks aman.** Popup dibuat dari elemen React (bukan `innerHTML`), sehingga isi dari petugas tidak dieksekusi (terbukti di TC-SEC-01).
- **Marker memakai `CircleMarker`**, bukan ikon gambar bawaan Leaflet, untuk menghindari masalah ikon yang rusak pada bundler.
  Kejadian = lingkaran penuh berwarna sesuai keparahan; hotspot = cincin putus-putus oranye (dibedakan bentuk, bukan hanya warna).
- **Kewaspadaan wilayah** dihitung di klien dari `/api/public/alerts` (level tertinggi per wilayah, default Normal) sesuai BR-12.
- **Disclaimer & label DATA SIMULASI** ada di layout publik dan pada setiap kartu/popup data simulasi (BR-15).
- Basemap: OpenStreetMap (butuh internet; atribusi ditampilkan).

## Menyambungkan dengan frontend petugas (Anggota 3)

- Tambahkan tautan menu "Peta" ke `/admin/peta` pada layout admin.
- `AdminMapPage` mengarahkan ke `/admin/login` bila sesi tidak valid; sesuaikan bila rute login berbeda.
- Komponen `MapLoader` bisa dipakai ulang, mis. untuk memilih lokasi atau menampilkan satu hotspot pada form kejadian.

## Skrip QA

`npm run qa:akses` (API & hak akses) dan `npm run qa:browser` (antarmuka). Lihat `docs/qa/TEST-CASE.md`.
