import { Pool, types } from 'pg';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL belum diatur di .env.local');
}

// Kolom DATE (OID 1082) secara bawaan dibaca sebagai tengah malam WAKTU LOKAL
// server, sehingga pada server berzona WITA tanggal '2026-12-01' bergeser
// menjadi '2026-11-30T16:00:00.000Z' di JSON. Parser ini membacanya sebagai
// tengah malam UTC, sehingga hasilnya sama di server mana pun.
types.setTypeParser(1082, (value) => new Date(`${value}T00:00:00Z`));

const globalForPostgres = globalThis;

function createPool() {
  const newPool = new Pool({
    connectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
    // Query yang menggantung tidak boleh menahan koneksi tanpa batas.
    statement_timeout: 15000,
    application_name: 'karhutla-watch',
  });

  // Tanpa handler ini, error pada koneksi idle akan menjatuhkan proses.
  newPool.on('error', (error) => {
    console.error('Unexpected PostgreSQL pool error:', error);
  });

  return newPool;
}

const pool = globalForPostgres.postgresPool ?? createPool();

if (process.env.NODE_ENV !== 'production') {
  globalForPostgres.postgresPool = pool;
}

export default pool;
