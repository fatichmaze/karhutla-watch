# Naskah & Skenario Video Demonstrasi — KARHUTLA WATCH

Durasi target: ±7 menit · Format: rekaman layar + narasi · Penyusun bagian peta/publik/pengujian: Anggota 4
Bagian petugas (login, kejadian, peringatan, dashboard) diisi pembicara dari Anggota 2/3 sesuai antarmuka yang final.

## Persiapan sebelum merekam

1. DB bersih: `schema.sql` → `seed.sql` → `seed-demo.sql` (peringatan demo berlaku "sekarang ± beberapa hari", jadi jalankan seed **pada hari merekam**).
2. `npm run build && npm run start`, buka `http://localhost:3000`. Pastikan internet aktif agar peta OpenStreetMap tampil.
3. Siapkan dua jendela browser: jendela A tanpa login (publik), jendela B untuk petugas (`demo@karhutla.local`).
4. Resolusi 1920×1080, zoom browser 100%, tutup tab/notifikasi lain. Tes mikrofon dan rekam 10 detik dulu.
5. Buka `docs/qa/TEST-REPORT.md` di tab terpisah untuk adegan 8.

## Adegan

| # | Waktu | Layar | Narasi (ringkas) |
|---|---|---|---|
| 1 | 0:00–0:30 | Slide judul / beranda `/publik` | "KARHUTLA WATCH adalah sistem monitoring hotspot dan informasi kejadian kebakaran hutan dan lahan di Sulawesi Selatan. Ini prototipe akademik, bukan sumber peringatan resmi." Sebut kelompok & anggota. |
| 2 | 0:30–1:30 | `/publik`: banner peringatan, panel kewaspadaan | "Pengunjung tanpa akun melihat peringatan aktif. Maros berstatus Siaga, Gowa Waspada; wilayah lain Normal. Perhatikan label DATA SIMULASI dan disclaimer di bagian atas." Klik "Tampilkan wilayah berstatus Normal". |
| 3 | 1:30–2:30 | Peta publik | "Peta hanya memuat kejadian yang sudah diverifikasi dan dipublikasikan. Warna menunjukkan tingkat keparahan. Koordinat dibulatkan dan hotspot mentah tidak ditampilkan." Klik marker → tunjukkan popup. Zoom/geser. |
| 4 | 2:30–3:15 | `/publik/kejadian` | Tunjukkan filter keparahan/wilayah, paginasi; buka satu detail kejadian dan petanya. |
| 5 | 3:15–3:45 | Adegan keamanan publik | Buka `/publik/kejadian/{id}` milik kejadian yang belum terbit (cek ID-nya di daftar petugas) → "tidak ditemukan". Buka `/api/hotspots` di tab baru tanpa login → 401. "Data internal tidak bisa diakses publik." |
| 6 | 3:45–5:30 | **Jendela B (petugas)** — isi bersama Anggota 2/3 | Login → dashboard → daftar hotspot → buat kejadian dari hotspot (status awal Dilaporkan) → verifikasi → isi ringkasan publik → publikasikan. Tunjukkan penolakan wajib alasan. |
| 7 | 5:30–6:15 | `/admin/peta` (login) | "Peta internal memuat hotspot (cincin putus-putus) dan semua kejadian." Klik hotspot → popup confidence/sumber. Ganti filter jenis data dan wilayah. |
| 8 | 6:15–6:40 | Kembali ke jendela A, muat ulang `/publik` | Kejadian yang baru dipublikasikan muncul di peta dan daftar publik. Tarik publikasi → hilang. |
| 9 | 6:40–7:15 | `TEST-REPORT.md` | "Kami menguji 63 pemeriksaan otomatis untuk hak akses, kebocoran data, peta, dan tampilan mobile; semuanya lulus pada data demo." Tampilkan juga tampilan mobile (DevTools 390 px). Penutup. |

## Daftar periksa setelah merekam

- [ ] Suara jelas, tanpa gema; nama anggota dan peran tersebut.
- [ ] Tidak ada kata sandi/`.env`/data pribadi yang terlihat di layar.
- [ ] Label DATA SIMULASI dan disclaimer terlihat jelas minimal sekali.
- [ ] Format MP4, ukuran sesuai batas SIKOLA; cek diputar di perangkat lain.
