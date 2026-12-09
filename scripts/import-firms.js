// Import hotspot dari file CSV NASA FIRMS ke tabel hotspots.
//
// Hotspot bersifat import-only: skrip inilah satu-satunya jalur masuk data
// hotspot. Skrip TIDAK membuat atau menebak data. Setiap baris berasal dari
// file CSV yang Anda unduh sendiri dari https://firms.modaps.eosdis.nasa.gov
//
// Pemakaian:
//   node scripts/import-firms.js --csv <file.csv> --boundaries <kabkota.geojson> [opsi]
//
// Opsi:
//   --csv <path>             File CSV FIRMS (wajib).
//   --boundaries <path>      GeoJSON batas kabupaten/kota Sulawesi Selatan (wajib).
//                            Dipakai untuk menentukan region_id tiap titik,
//                            karena FIRMS hanya menyediakan koordinat.
//   --name-property <nama>   Properti GeoJSON berisi nama kab/kota. Bawaan:
//                            dicoba NAME_2, WADMKK, KABKOT, NAMOBJ, name.
//   --source <teks>          Label sumber (maks 100 karakter). Bawaan dibentuk
//                            dari kolom satellite/instrument di CSV.
//   --min-confidence <0-100> Lewati baris bernilai confidence numerik di bawah ini.
//   --dry-run                Hanya hitung dan laporkan; tidak menulis ke database.
//
// Aturan data:
//   - detected_at = acq_date + acq_time (HHMM), keduanya UTC (aturan FIRMS).
//   - confidence numerik (MODIS, 0-100) disimpan apa adanya.
//   - confidence kategori (VIIRS: l/n/h atau low/nominal/high) disimpan NULL.
//     Skrip tidak menerjemahkan kategori menjadi angka karena itu mengarang
//     nilai yang tidak ada di dataset.
//   - Titik di luar semua poligon dilewati dan dilaporkan.
//   - Baris duplikat (source, latitude, longitude, detected_at sama) dilewati;
//     skrip aman dijalankan ulang.
//   - Seluruh import berjalan dalam satu transaksi: gagal berarti tidak ada
//     yang tersimpan.

const fs = require('fs');
const { loadEnvConfig } = require('@next/env');
const { Pool } = require('pg');

loadEnvConfig(process.cwd());

const NAME_PROPERTY_CANDIDATES = ['NAME_2', 'WADMKK', 'KABKOT', 'NAMOBJ', 'name'];
const BATCH_SIZE = 500;

function parseArgs(argv) {
  const args = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token.startsWith('--')) {
      const value = argv[i + 1];

      if (value === undefined || value.startsWith('--')) {
        throw new Error(`Opsi ${token} memerlukan nilai.`);
      }

      args[token.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
      i += 1;
    } else {
      throw new Error(`Argumen tidak dikenal: ${token}`);
    }
  }

  return args;
}

// Parser CSV sederhana: mendukung tanda kutip ganda dan koma di dalam kutip.
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') {
        i += 1;
      }

      row.push(field);
      field = '';

      if (row.some((value) => value !== '')) {
        rows.push(row);
      }

      row = [];
    } else {
      field += char;
    }
  }

  row.push(field);

  if (row.some((value) => value !== '')) {
    rows.push(row);
  }

  return rows;
}

// ---- geometri: titik-dalam-poligon (ray casting), tanpa dependensi baru ----

function ringBounds(ring) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  return { minX, minY, maxX, maxY };
}

function inRing(x, y, ring) {
  let inside = false;

  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];

    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }

  return inside;
}

// polygon = [outerRing, ...holes]
function inPolygon(x, y, polygon) {
  if (!inRing(x, y, polygon[0])) {
    return false;
  }

  for (let h = 1; h < polygon.length; h += 1) {
    if (inRing(x, y, polygon[h])) {
      return false;
    }
  }

  return true;
}

function loadBoundaries(path, nameProperty) {
  const geojson = JSON.parse(fs.readFileSync(path, 'utf8'));

  if (geojson.type !== 'FeatureCollection' || !Array.isArray(geojson.features)) {
    throw new Error('GeoJSON batas harus berupa FeatureCollection.');
  }

  const areas = [];

  for (const feature of geojson.features) {
    const properties = feature.properties ?? {};
    const key =
      nameProperty ?? NAME_PROPERTY_CANDIDATES.find((k) => typeof properties[k] === 'string');
    const name = key ? properties[key] : undefined;
    const geometry = feature.geometry;

    if (typeof name !== 'string' || !geometry) {
      continue;
    }

    const polygons =
      geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.type === 'MultiPolygon'
          ? geometry.coordinates
          : [];

    for (const polygon of polygons) {
      areas.push({ name: name.trim(), polygon, bounds: ringBounds(polygon[0]) });
    }
  }

  if (areas.length === 0) {
    throw new Error(
      'Tidak ada fitur bernama di GeoJSON. Gunakan --name-property untuk menunjuk properti nama kab/kota.'
    );
  }

  return areas;
}

function findAreaName(areas, longitude, latitude) {
  for (const area of areas) {
    const { minX, minY, maxX, maxY } = area.bounds;

    if (longitude < minX || longitude > maxX || latitude < minY || latitude > maxY) {
      continue;
    }

    if (inPolygon(longitude, latitude, area.polygon)) {
      return area.name;
    }
  }

  return null;
}

function normalizeName(name) {
  return name
    .toLowerCase()
    .replace(/^(kabupaten|kab\.|kota)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// ---- konversi satu baris FIRMS ----

function parseDetectedAt(dateText, timeText) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText ?? '')) {
    return null;
  }

  const time = String(timeText ?? '').padStart(4, '0');

  if (!/^\d{4}$/.test(time)) {
    return null;
  }

  const hours = Number(time.slice(0, 2));
  const minutes = Number(time.slice(2));

  if (hours > 23 || minutes > 59) {
    return null;
  }

  const value = new Date(`${dateText}T${time.slice(0, 2)}:${time.slice(2)}:00Z`);

  return Number.isNaN(value.getTime()) ? null : value.toISOString();
}

// Mengembalikan { value, kind }: kind = 'numeric' | 'categorical' | 'missing'.
function parseConfidence(text) {
  const raw = String(text ?? '').trim();

  if (raw === '') {
    return { value: null, kind: 'missing' };
  }

  if (/^\d+$/.test(raw)) {
    const number = Number(raw);

    return number <= 100
      ? { value: number, kind: 'numeric' }
      : { value: null, kind: 'invalid' };
  }

  if (/^(l|n|h|low|nominal|high)$/i.test(raw)) {
    return { value: null, kind: 'categorical' };
  }

  return { value: null, kind: 'invalid' };
}

function buildSource(record, override) {
  const source =
    override ??
    ['NASA FIRMS', record.instrument || record.satellite].filter(Boolean).join(' ');

  return source.slice(0, 100);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!args.csv || !args.boundaries) {
    throw new Error('Opsi --csv dan --boundaries wajib diisi. Lihat komentar di awal skrip.');
  }

  let minConfidence = null;

  if (args.minConfidence !== undefined) {
    if (!/^\d+$/.test(args.minConfidence) || Number(args.minConfidence) > 100) {
      throw new Error('--min-confidence harus bilangan bulat 0-100.');
    }

    minConfidence = Number(args.minConfidence);
  }

  if (args.source !== undefined && (!args.source.trim() || args.source.length > 100)) {
    throw new Error('--source wajib diisi dan maksimal 100 karakter.');
  }

  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL belum diatur (.env.local).');
  }

  const areas = loadBoundaries(args.boundaries, args.nameProperty);
  const csvRows = parseCsv(fs.readFileSync(args.csv, 'utf8'));

  if (csvRows.length < 2) {
    throw new Error('CSV kosong atau tidak memiliki baris data.');
  }

  const header = csvRows[0].map((h) => h.trim().toLowerCase());

  for (const required of ['latitude', 'longitude', 'acq_date', 'acq_time']) {
    if (!header.includes(required)) {
      throw new Error(`Kolom wajib "${required}" tidak ada di CSV. Apakah ini file FIRMS?`);
    }
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  const stats = {
    total: csvRows.length - 1,
    invalid: 0,
    belowMinConfidence: 0,
    outsideBoundaries: 0,
    regionNotInDatabase: new Map(),
    confidenceNumeric: 0,
    confidenceCategorical: 0,
    confidenceMissing: 0,
    inserted: 0,
    duplicates: 0,
  };

  try {
    const regionResult = await pool.query(
      `SELECT r.id, r.name
       FROM regions r
       JOIN regions p ON p.id = r.parent_id
       WHERE r.type IN ('kabupaten', 'kota')
         AND p.name = 'Sulawesi Selatan'`
    );

    const regionIdByName = new Map(
      regionResult.rows.map((row) => [normalizeName(row.name), row.id])
    );

    const candidates = [];

    for (let r = 1; r < csvRows.length; r += 1) {
      const record = Object.fromEntries(header.map((h, i) => [h, (csvRows[r][i] ?? '').trim()]));

      const latitude = Number(record.latitude);
      const longitude = Number(record.longitude);
      const detectedAt = parseDetectedAt(record.acq_date, record.acq_time);

      if (
        record.latitude === '' ||
        record.longitude === '' ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        Math.abs(latitude) > 90 ||
        Math.abs(longitude) > 180 ||
        !detectedAt
      ) {
        stats.invalid += 1;
        continue;
      }

      const confidence = parseConfidence(record.confidence);

      if (confidence.kind === 'invalid') {
        stats.invalid += 1;
        continue;
      }

      if (
        minConfidence !== null &&
        confidence.kind === 'numeric' &&
        confidence.value < minConfidence
      ) {
        stats.belowMinConfidence += 1;
        continue;
      }

      const areaName = findAreaName(areas, longitude, latitude);

      if (!areaName) {
        stats.outsideBoundaries += 1;
        continue;
      }

      const regionId = regionIdByName.get(normalizeName(areaName));

      if (!regionId) {
        stats.regionNotInDatabase.set(
          areaName,
          (stats.regionNotInDatabase.get(areaName) ?? 0) + 1
        );
        continue;
      }

      if (confidence.kind === 'numeric') stats.confidenceNumeric += 1;
      if (confidence.kind === 'categorical') stats.confidenceCategorical += 1;
      if (confidence.kind === 'missing') stats.confidenceMissing += 1;

      candidates.push([
        latitude,
        longitude,
        detectedAt,
        confidence.value,
        buildSource(record, args.source),
        regionId,
      ]);
    }

    if (args.dryRun) {
      stats.inserted = candidates.length;
    } else {
      const client = await pool.connect();

      try {
        await client.query('BEGIN');

        for (let start = 0; start < candidates.length; start += BATCH_SIZE) {
          const batch = candidates.slice(start, start + BATCH_SIZE);
          const placeholders = batch
            .map(
              (_, i) =>
                `($${i * 6 + 1}, $${i * 6 + 2}, $${i * 6 + 3}::timestamptz, $${i * 6 + 4}, $${i * 6 + 5}, $${i * 6 + 6})`
            )
            .join(', ');

          const result = await client.query(
            `INSERT INTO hotspots
               (latitude, longitude, detected_at, confidence, source, region_id)
             VALUES ${placeholders}
             ON CONFLICT ON CONSTRAINT hotspots_dedup_unique DO NOTHING`,
            batch.flat()
          );

          stats.inserted += result.rowCount;
        }

        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release();
      }

      stats.duplicates = candidates.length - stats.inserted;
    }
  } finally {
    await pool.end();
  }

  console.log(args.dryRun ? '== DRY RUN (tidak ada yang ditulis) ==' : '== Import selesai ==');
  console.log(`Baris di CSV                 : ${stats.total}`);
  console.log(`Ditulis ${args.dryRun ? '(akan)' : '     '}              : ${stats.inserted}`);
  console.log(`Duplikat (dilewati)          : ${stats.duplicates}`);
  console.log(`Baris tidak valid            : ${stats.invalid}`);
  console.log(`Di bawah min-confidence      : ${stats.belowMinConfidence}`);
  console.log(`Di luar batas wilayah        : ${stats.outsideBoundaries}`);
  console.log(
    `Confidence numerik/kategori/kosong: ${stats.confidenceNumeric}/${stats.confidenceCategorical}/${stats.confidenceMissing}` +
      (stats.confidenceCategorical > 0 ? '  (kategori disimpan NULL)' : '')
  );

  if (stats.regionNotInDatabase.size > 0) {
    console.log('Nama poligon yang TIDAK cocok dengan tabel regions (baris dilewati):');

    for (const [name, count] of stats.regionNotInDatabase) {
      console.log(`  - ${name}: ${count} titik`);
    }
  }
}

main().catch((error) => {
  console.error('Import gagal:', error.message);
  process.exit(1);
});
