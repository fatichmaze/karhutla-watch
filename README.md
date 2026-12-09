# Karhutla Watch

Sistem monitoring hotspot dan informasi kejadian kebakaran hutan dan lahan (Sulawesi Selatan) berbasis web.

> Prototipe akademik. Bukan sistem peringatan dini resmi dan bukan prediksi kebakaran.

Stack: Next.js (App Router, Route Handlers), JavaScript, PostgreSQL (`pg`), `bcryptjs`, `jose`.

## Menjalankan backend secara lokal

```bash
npm install
createdb karhutla_watch
psql "postgres://USER:PASS@localhost:5432/karhutla_watch" -f database/schema.sql
psql "postgres://USER:PASS@localhost:5432/karhutla_watch" -f database/seed.sql
cp .env.example .env.local        # isi DATABASE_URL dan SESSION_SECRET
npm run create:petugas            # buat akun petugas (interaktif)
npm run dev
```

Cek koneksi: `GET http://localhost:3000/api/health/db`.

## Dokumentasi

- [docs/API.md](docs/API.md) — endpoint, parameter, request/response, status HTTP, aturan status & publikasi.
- [docs/DATABASE.md](docs/DATABASE.md) — ERD, tabel, constraint, prosedur import hotspot NASA FIRMS.

## Skrip

| Perintah | Fungsi |
|---|---|
| `npm run create:petugas` | Membuat akun petugas (password di-hash bcrypt) |
| `npm run import:firms -- --csv ... --boundaries ... [--dry-run]` | Import hotspot dari CSV NASA FIRMS |
| `npm run test:api` | Uji end-to-end API terhadap server yang berjalan (**menulis data uji**; hanya untuk DB lokal, lihat komentar di `scripts/api-smoke-test.mjs`) |
| `npm run lint` / `npm run build` | ESLint / production build |

## Pembagian endpoint

- **Publik** (tanpa login, hanya data yang boleh tampil): `/api/public/*`.
- **Administratif** (cookie session petugas): `/api/incidents`, `/api/hotspots`, `/api/alerts`.
- **Auth**: `/api/auth/login|logout|me`.

Catatan: `README-awal.md` adalah README sebelumnya dan dibiarkan apa adanya.
