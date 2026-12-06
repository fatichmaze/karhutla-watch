const { loadEnvConfig } = require('@next/env');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const readline = require('readline');

loadEnvConfig(process.cwd());

function ask(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('Jalankan script melalui terminal interaktif.'));
      return;
    }

    let answer = '';

    process.stdout.write(question);
    process.stdin.setRawMode(true);
    process.stdin.setEncoding('utf8');
    process.stdin.resume();

    function cleanup() {
      process.stdin.removeListener('data', onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
    }

    function onData(char) {
      if (char === '\u0003') {
        cleanup();
        process.stdout.write('\n');
        reject(new Error('Proses dibatalkan.'));
        return;
      }

      if (char === '\r' || char === '\n') {
        cleanup();
        process.stdout.write('\n');
        resolve(answer);
        return;
      }

      if (char === '\u007f' || char === '\b') {
        if (answer.length > 0) {
          answer = answer.slice(0, -1);
          process.stdout.write('\b \b');
        }
        return;
      }

      if (char >= ' ' && char <= '~') {
        answer += char;
        process.stdout.write('*');
      }
    }

    process.stdin.on('data', onData);
  });
}

async function main() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error('DATABASE_URL belum tersedia.');
  }

  const name = await ask('Nama petugas: ');
  const email = (await ask('Email petugas: ')).toLowerCase();

  if (!name) {
    throw new Error('Nama wajib diisi.');
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Format email tidak valid.');
  }

  const password = await askHidden('Password (input tersembunyi): ');
  const confirmation = await askHidden('Ulangi password: ');

  if (password.length < 12) {
  throw new Error('Password minimal 12 karakter.');
  }

  if (Buffer.byteLength(password, 'utf8') > 72) {
  throw new Error('Password tidak boleh melebihi 72 byte.');
  }

  if (password !== confirmation) {
    throw new Error('Konfirmasi password tidak cocok.');
  }

  const pool = new Pool({ connectionString });

  try {
    const existing = await pool.query(
      'SELECT 1 FROM users WHERE lower(email) = lower($1)',
      [email]
    );

    if (existing.rowCount > 0) {
      throw new Error('Email sudah terdaftar.');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'petugas')
       RETURNING id, name, email, role, created_at`,
      [name, email, passwordHash]
    );

    console.log('\nAkun petugas berhasil dibuat:');
    console.table(result.rows);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  if (error.code === '23505') {
    console.error('\nGagal membuat akun: Email sudah terdaftar.');
  } else {
    console.error('\nGagal membuat akun:', error.message);
  }

  process.exitCode = 1;
});