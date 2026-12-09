-- =====================================================================
-- Migrasi 001: tambah kolom users.is_active
--
-- Tujuan : memungkinkan petugas dinonaktifkan tanpa menghapus akunnya
--          (akun nonaktif ditolak oleh login dan semua API administratif).
-- Sifat  : NON-DESTRUKTIF dan IDEMPOTEN (aman dijalankan berulang).
--          Baris lama otomatis bernilai TRUE, sehingga akun yang sudah
--          ada tetap bisa login.
-- Jalankan: psql "$DATABASE_URL" -f database/migrations/001_add_users_is_active.sql
--
-- Database baru yang dibuat dari database/schema.sql terbaru sudah
-- memiliki kolom ini, jadi migrasi ini hanya perlu untuk database lama.
-- =====================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
