# Paket Anggota 4 — GIS, Halaman Publik, dan Quality Assurance

Berisi **file baru/berubah saja**, dengan struktur folder sama seperti repositori `karhutla-watch`.
Ekstrak langsung ke root repositori (timpa).

## Isi

| Luaran | File |
|---|---|
| Peta Leaflet (publik & internal) | `src/components/map/*`, `src/app/admin/peta/page.js` |
| Halaman publik KARHUTLA WATCH | `src/app/publik/**`, `src/components/publik/*` |
| Pendukung | `src/lib/map-utils.js`, `api-client.js`, `use-fetch.js` |
| Data demo (simulasi) | `database/seed-demo.sql` |
| Test case & test report | `docs/qa/TEST-CASE.md`, `docs/qa/TEST-REPORT.md` (+ `screenshots/`) |
| Skrip uji otomatis | `scripts/qa/akses-test.mjs`, `scripts/qa/browser-test.cjs` |
| Naskah video demo | `docs/qa/NASKAH-VIDEO-DEMO.md` |
| Dokumentasi modul | `docs/GIS-FRONTEND.md` |

## Perubahan pada file yang sudah ada

1. `src/app/page.js` — diganti menjadi `redirect('/publik')` (menimpa halaman bawaan Next.js).
2. `package.json` / `package-lock.json` — tambah dependensi `leaflet`, `react-leaflet` dan skrip `qa:akses`, `qa:browser`.
   Disimpan di `_perubahan-konfigurasi/` agar tidak menimpa perubahan teman. Cara aman:
   ```bash
   npm install leaflet@1.9.4 react-leaflet@5.0.0
   ```
   lalu tambahkan dua skrip di bagian `scripts` pada `package.json`:
   `"qa:akses": "node scripts/qa/akses-test.mjs"`, `"qa:browser": "node scripts/qa/browser-test.cjs"`.
   (Atau salin kedua file dari folder itu bila belum ada perubahan lain pada `package.json`.)

## Langkah cepat

```bash
npm install
psql "$DATABASE_URL" -f database/seed-demo.sql      # setelah schema.sql & seed.sql
npm run dev      # buka http://localhost:3000  → /publik , /admin/peta
```

Bagian yang **bukan** cakupan Anggota 4 (Prototype UI/UX, frontend petugas, laporan akhir, presentasi) tidak termasuk.
Temuan QA yang perlu keputusan tim ada di `docs/qa/TEST-REPORT.md` bagian 4 (terutama F-01: pembulatan koordinat di API publik).
