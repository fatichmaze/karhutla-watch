# Dataset Hotspot Simulasi — KARHUTLA WATCH

## 1. Deskripsi

Dataset ini berisi 40 titik hotspot sintetis yang dibuat untuk kebutuhan demonstrasi akademik dan pengujian aplikasi KARHUTLA WATCH.

Dataset mencakup seluruh 24 kabupaten/kota di Provinsi Sulawesi Selatan:
- 21 kabupaten
- 3 kota

**Seluruh data merupakan DATA SIMULASI.**

Dataset ini bukan:
- Hasil pengamatan satelit.
- Data NASA FIRMS.
- Data hasil pengukuran lapangan.
- Laporan kejadian kebakaran hutan dan lahan yang sebenarnya.

Data tidak boleh digunakan untuk menyatakan bahwa kebakaran benar-benar terjadi pada lokasi dan waktu yang dicantumkan.

## 2. File Dataset

Dataset terdiri atas dua file utama:

| File | Keterangan |
|---|---|
| `database/hotspots-seed-demo.sql` | SQL untuk memasukkan data simulasi ke tabel `hotspots` |
| `data/simulated/hotspots-simulation.csv` | Dataset simulasi dalam format CSV |

Dokumentasi ini disimpan pada:

`docs/DATASET-SIMULASI.md`

## 3. Struktur Kolom CSV

File CSV menggunakan kolom berikut:

| Kolom | Tipe data | Keterangan |
|---|---|---|
| `latitude` | Decimal | Koordinat lintang simulasi |
| `longitude` | Decimal | Koordinat bujur simulasi |
| `detected_at` | Timestamp | Waktu simulasi dengan zona waktu WITA |
| `confidence` | Integer | Nilai confidence simulasi 0–100 |
| `source` | String | Sumber data, selalu `DATA_SIMULASI` |
| `region_name` | String | Nama kabupaten/kota |
| `region_type` | String | Tipe wilayah: `kabupaten` atau `kota` |

### Catatan region_id

CSV menggunakan `region_name` dan `region_type` sebagai identitas wilayah yang stabil.

Kolom `region_id` tidak ditetapkan secara manual karena pada schema PostgreSQL, `regions.id` menggunakan:

`GENERATED ALWAYS AS IDENTITY`

Dengan demikian, nilai ID aktual ditentukan oleh database ketika data wilayah dimasukkan.

File SQL mengambil `region_id` melalui subquery yang mencocokkan:
1. Nama wilayah.
2. Tipe wilayah.
3. Relasi induk dengan provinsi `Sulawesi Selatan`.

Tidak ada angka `region_id` yang dikarang atau di-hardcode.

## 4. Distribusi Wilayah

Dataset mencakup seluruh wilayah berikut:

### Kabupaten

1. Kepulauan Selayar
2. Bulukumba
3. Bantaeng
4. Jeneponto
5. Takalar
6. Gowa
7. Sinjai
8. Maros
9. Pangkajene dan Kepulauan
10. Barru
11. Bone
12. Soppeng
13. Wajo
14. Sidenreng Rappang
15. Pinrang
16. Enrekang
17. Luwu
18. Tana Toraja
19. Luwu Utara
20. Luwu Timur
21. Toraja Utara

### Kota

22. Makassar
23. Parepare
24. Palopo

Setiap wilayah memiliki setidaknya satu titik simulasi.

## 5. Rentang Data

| Parameter | Nilai |
|---|---|
| Jumlah titik | 40 |
| Jumlah wilayah | 24 |
| Periode simulasi | Oktober–Desember 2026 |
| Source | `DATA_SIMULASI` |
| Confidence | 0–100 |
| Zona waktu | WITA (`+08:00`) |

Data waktu pada dataset ini berada pada Oktober dan November 2026.

## 6. Catatan Koordinat

Koordinat dibuat sebagai titik simulasi dengan mengacu pada kawasan representatif di masing-masing kabupaten/kota.

Koordinat tersebut belum diverifikasi terhadap poligon batas administratif resmi.

Oleh karena itu:
- Koordinat tidak boleh dianggap sebagai lokasi deteksi kebakaran sungguhan.
- Penetapan nama wilayah merupakan label simulasi untuk kebutuhan aplikasi.
- Tidak ada klaim bahwa setiap koordinat telah dipastikan berada di dalam batas administratif wilayah terkait.

Untuk penggunaan akademik, koordinat ini hanya dimaksudkan untuk menampilkan sebaran titik pada peta dan menguji fungsi aplikasi.

## 7. Makna Confidence

Nilai `confidence` merupakan angka sintetis antara 0 sampai 100.

Nilai tersebut dibuat untuk menguji:
- Tampilan informasi confidence.
- Pengurutan data.
- Filter berdasarkan nilai.
- Visualisasi atribut hotspot.

Nilai confidence bukan hasil pengukuran sensor satelit dan bukan probabilitas kebakaran aktual.

## 8. Penggunaan pada PostgreSQL

Pastikan database telah memiliki struktur tabel dan data wilayah melalui:

1. `database/schema.sql`
2. `database/seed.sql`

Kemudian jalankan SQL simulasi secara manual dari direktori utama repository.

Contoh menggunakan CMD Windows:

```cmd
psql "%DATABASE_URL%" -v ON_ERROR_STOP=1 -f database/hotspots-seed-demo.sql