# Dokumentasi API — Karhutla Watch

> Prototipe akademik. Bukan sistem peringatan dini resmi dan bukan prediksi kebakaran.
> Cakupan wilayah: Sulawesi Selatan (24 kabupaten/kota).

## Konvensi umum

- Base URL lokal: `http://localhost:3000`. Semua respons JSON, `Cache-Control: no-store`.
- Respons sukses: `{ "success": true, "message": "...", "data": ... }`. Daftar menambah `total` dan `pagination: { limit, offset, returned }`.
- Respons gagal: `{ "success": false, "message": "..." }`.
- **Autentikasi**: cookie `karhutla_session` (JWT HS256, HttpOnly, SameSite=Lax, `Secure` di produksi, berlaku 8 jam). Dikirim otomatis oleh browser; dari frontend pakai `fetch(..., { credentials: 'same-origin' })`.
- **Setiap kali dipakai**, akun dicek ke database: akun yang dihapus atau `is_active = false` langsung mendapat 401 walau token belum kedaluwarsa.
- **Perlindungan CSRF**: request `POST`/`PATCH` wajib punya header `Origin` yang sama dengan host API. Browser mengirimnya otomatis pada `fetch`; request tanpa `Origin` atau dari origin lain → `403`.
- Waktu (`start_at`, `end_at`, dsb.) dikirim dan diterima sebagai ISO 8601 **dengan zona waktu** (`2026-12-10T08:00:00+08:00` atau `...Z`). `incident_date` berupa tanggal `YYYY-MM-DD`.
- ID di luar rentang INTEGER (> 2147483647) pada path → `404`; pada query/body → `400`.

| Status | Arti |
|---|---|
| 200 / 201 | Berhasil / dibuat |
| 400 | Input tidak valid (format, tipe, panjang, rentang) |
| 401 | Belum login / session tidak valid / akun nonaktif |
| 403 | Origin ditolak, atau akun nonaktif saat login |
| 404 | Data tidak ditemukan |
| 405 | Method tidak didukung (mis. menulis hotspot) |
| 409 | Konflik aturan bisnis (perubahan status ilegal, publikasi tidak sah, hotspot sudah terpakai) |
| 422 | Data valid secara format tetapi ditolak aturan (wilayah bukan kab/kota Sulsel, koordinat di luar Sulsel, tanggal masa depan) |
| 429 | Terlalu banyak percobaan login (`Retry-After` dalam detik) |
| 500 | Kesalahan server (detail tidak dibocorkan) |

## Ringkasan endpoint

| Method | Path | Akses |
|---|---|---|
| GET | `/api/health/db` | Publik |
| GET | `/api/public/regions` | Publik |
| GET | `/api/public/incidents` | Publik |
| GET | `/api/public/incidents/{id}` | Publik |
| GET | `/api/public/alerts` | Publik |
| POST | `/api/auth/login` | Publik (dibatasi laju) |
| POST | `/api/auth/logout` | Origin sama |
| GET | `/api/auth/me` | Publik (mengembalikan `authenticated`) |
| GET, POST | `/api/incidents` | Petugas |
| GET, PATCH | `/api/incidents/{id}` | Petugas |
| GET | `/api/hotspots` | Petugas (read-only) |
| GET, POST | `/api/alerts` | Petugas |
| GET, PATCH | `/api/alerts/{id}` | Petugas |

Tidak ada `DELETE` (insiden dan peringatan tidak dihapus; peringatan dihentikan dengan `is_active=false`) dan tidak ada `POST/PUT/PATCH/DELETE` untuk hotspot (→ `405`).

---

## Autentikasi

### POST `/api/auth/login`
Body: `{ "email": string, "password": string }` (password maks 72 byte).
- 200 `{ success, message, user: { id, name, role } }` + cookie session.
- 400 input kosong/tidak valid · 401 email atau password salah (pesan sama untuk keduanya) · 403 Origin ditolak, atau akun benar tetapi nonaktif · 429 batas percobaan gagal (10 per email / 30 per IP dalam 15 menit; `Retry-After`).

### POST `/api/auth/logout`
Menghapus cookie. 200 · 403 Origin ditolak.

### GET `/api/auth/me`
200 `{ success, authenticated: boolean, user: { id, name, email, role } | null }`.

---

## Publik (tanpa login)

Respons publik memuat `disclaimer` (prototipe akademik). Kolom dibatasi daftar eksplisit; data internal tidak pernah ikut.

### GET `/api/public/regions`
Daftar 25 wilayah (`id, name, type, parent_id`) untuk mengisi filter/form `region_id`.

### GET `/api/public/incidents`
Hanya kejadian `is_published = true` berstatus Diverifikasi / Dalam Penanganan / Selesai.
Query: `region_id`, `status` (hanya tiga status tadi), `severity` (Rendah|Sedang|Tinggi), `start_date`, `end_date` (atas `incident_date`), `limit` (1–100, bawaan 50), `offset`.
Kolom: `id, title, disaster_type, public_summary, location_name, latitude, longitude, incident_date, severity, status, region_id, region_name, published_at, is_simulation`.
Tidak pernah tampil: `description, rejection_reason, created_by, created_at, updated_at, source_hotspot_id, is_published`, riwayat status.

### GET `/api/public/incidents/{id}`
Satu kejadian terbit dengan kolom yang sama. Tidak ada / belum terbit / sudah dicabut → `404` yang identik (keberadaan tidak bocor).

### GET `/api/public/alerts`
Peringatan **sedang aktif** (`is_active AND start_at <= now < end_at`). Query: `region_id`, `level` (Waspada|Siaga). Urutan: Siaga dulu, lalu yang berakhir paling cepat. Wilayah yang tidak muncul = Normal.
Kolom: `id, title, message, level, region_id, region_name, start_at, end_at, is_simulation`.

---

## Administratif (wajib login petugas)

### GET `/api/incidents`
Query: `status`, `severity`, `region_id`, `start_date`, `end_date`, `is_published` (true|false), `q` (cari judul/lokasi, maks 100 karakter, literal), `limit` (1–100, bawaan 100), `offset`.
Baris memuat seluruh kolom `incidents` + `region_name`, `created_by_name`. Urut: `incident_date DESC`.

### POST `/api/incidents`
Status awal selalu `Dilaporkan`; baris riwayat awal dibuat dalam transaksi yang sama.

| Field | Wajib | Aturan |
|---|---|---|
| `title` | ya | 1–200 karakter |
| `location_name` | ya | 1–200 karakter |
| `latitude`, `longitude` | ya | angka; harus di dalam kotak Sulsel (lat −8.0…−1.5, lon 116.5…123.5) → selain itu 422 |
| `incident_date` | ya | `YYYY-MM-DD` valid, tidak melebihi hari ini (WITA) → 422 |
| `severity` | ya | Rendah \| Sedang \| Tinggi |
| `region_id` | ya | kabupaten/kota Sulsel, selain itu 422 |
| `description` | tidak | teks, maks 10000 (internal, tidak tampil di publik) |
| `source_hotspot_id` | tidak | hotspot harus ada dan satu wilayah dengan insiden (422); sudah dipakai insiden lain → 409 |
| `is_simulation` | tidak | boolean, bawaan false |

201 `{ data: <insiden> }`.

### GET `/api/incidents/{id}`
200 `data` = kolom insiden + `region_name, region_type, created_by_name` + `status_history[]` (`id, previous_status, new_status, note, changed_at, changed_by, changed_by_name`, urut waktu).

### PATCH `/api/incidents/{id}`
Body (minimal satu): `status`, `note`, `is_published`, `public_summary` (string|null, maks 5000).
Seluruh aturan dinilai terhadap **keadaan akhir** dalam satu transaksi dengan row lock; permintaan yang ditolak tidak mengubah apa pun.

Aturan status:

| Dari | Boleh ke |
|---|---|
| Dilaporkan | Diverifikasi, Ditolak |
| Diverifikasi | Dalam Penanganan, Selesai, Dilaporkan, Ditolak |
| Dalam Penanganan | Selesai |
| Selesai | — |
| Ditolak | Dilaporkan |

- Transisi lain → `409`.
- `note` wajib (tidak boleh kosong) untuk status baru `Ditolak` atau `Dilaporkan` → selain itu `400`. Untuk `Ditolak`, `note` menjadi `rejection_reason`; saat dibuka kembali `rejection_reason` dikosongkan.
- `is_published: true` hanya bila status akhir Diverifikasi/Dalam Penanganan/Selesai → selain itu `409`.
- Menolak atau mengembalikan ke Dilaporkan **otomatis mencabut publikasi**; `Ditolak` + `is_published:true` bersamaan → `409`.
- `published_at` diisi saat pertama terbit dan tidak berubah saat dipublikasikan ulang; `null` saat dicabut.
- Setiap perubahan `status` menambah satu baris `incident_status_history` (dengan `note` dan petugas).
- Tanpa perubahan nyata → 200 "Tidak ada perubahan".

### GET `/api/hotspots`
Read-only. Query: `region_id`, `start_date`, `end_date` (hari kalender **WITA**), `confidence_min`, `confidence_max` (0–100; hanya baris berconfidence angka yang cocok), `source`, `limit` (1–100, bawaan 50), `offset`.
Baris: `id, latitude, longitude, detected_at, confidence, source, region_id, region_name, created_at`. Urut `detected_at DESC`.
`POST/PUT/PATCH/DELETE` → `405`. Data masuk hanya lewat `npm run import:firms` (lihat `docs/DATABASE.md`).

### GET `/api/alerts`
Query: `region_id`, `level`, `is_active` (flag di database), `active` (true = sedang aktif sekarang, false = tidak), `limit` (1–100, bawaan 50), `offset`.
Baris: `id, title, message, region_id, region_name, level, start_at, end_at, is_active, is_currently_active, is_simulation, created_by, created_by_name, created_at, updated_at`.

### POST `/api/alerts`
Body: `title` (≤200), `message` (≤5000), `region_id` (kab/kota Sulsel, else 422), `level` (`Waspada`|`Siaga`; `Normal` tidak ada), `end_at` (wajib, ISO + zona, harus di masa depan), `start_at` (opsional, bawaan sekarang), `is_active` (bawaan true), `is_simulation` (bawaan false). `end_at` harus setelah `start_at`. `created_by` selalu dari session. 201 `{ data }`.

### GET `/api/alerts/{id}` · PATCH `/api/alerts/{id}`
PATCH menerima satu atau lebih field di atas (parsial); hasil gabungan divalidasi (`end_at > start_at`), dalam transaksi. Untuk menghentikan peringatan kirim `{ "is_active": false }`.

---

## Contoh

```js
// Login lalu tandai insiden terverifikasi dan terbit
await fetch('/api/auth/login', { method: 'POST', headers: {'Content-Type':'application/json'},
  body: JSON.stringify({ email, password }) });

await fetch('/api/incidents/12', { method: 'PATCH', headers: {'Content-Type':'application/json'},
  body: JSON.stringify({ status: 'Diverifikasi' }) });
await fetch('/api/incidents/12', { method: 'PATCH', headers: {'Content-Type':'application/json'},
  body: JSON.stringify({ is_published: true, public_summary: 'Api terpantau di ...' }) });
```

Catatan integrasi GIS/frontend: koordinat publik tersedia pada `/api/public/incidents` (`latitude`, `longitude`); titik hotspot pada `/api/hotspots` (khusus petugas).
