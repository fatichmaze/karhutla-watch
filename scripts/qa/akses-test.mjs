// QA Anggota 4 - Uji akses, hak akses, dan kebocoran data (API).
// Hanya MEMBACA data + login/logout. Tidak menulis ke database.
//
// Pakai (server sudah berjalan, DB berisi seed.sql + seed-demo.sql):
//   TEST_EMAIL=demo@karhutla.local TEST_PASSWORD='Demo#Karhutla2026' \
//   BASE_URL=http://localhost:3000 node scripts/qa/akses-test.mjs
// Keluaran: tabel PASS/FAIL per test case (ID mengacu ke docs/qa/TEST-CASE.md).

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const EMAIL = process.env.TEST_EMAIL;
const PASSWORD = process.env.TEST_PASSWORD;
if (!EMAIL || !PASSWORD) {
  console.error('TEST_EMAIL dan TEST_PASSWORD wajib diisi.');
  process.exit(2);
}

const FORBIDDEN_FIELDS = ['description', 'rejection_reason', 'created_by', 'created_at', 'updated_at', 'source_hotspot_id', 'is_published', 'password_hash', 'email'];
const results = [];
let cookie = null;

async function call(method, path, { body, auth = false, origin = BASE } = {}) {
  const headers = {};
  if (origin) headers.Origin = origin;
  if (body) headers['Content-Type'] = 'application/json';
  if (auth && cookie) headers.Cookie = cookie;
  const started = performance.now();
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
  const ms = Math.round(performance.now() - started);
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text, ms, headers: res.headers };
}

function record(id, name, ok, detail = '') {
  results.push({ id, name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  -> ' + detail : ''}`);
}

// ---- Publik tanpa login
for (const [id, path] of [
  ['TC-PUB-01', '/api/public/regions'],
  ['TC-PUB-02', '/api/public/incidents'],
  ['TC-PUB-03', '/api/public/alerts'],
]) {
  const r = await call('GET', path);
  record(id, `GET ${path} tanpa login`, r.status === 200 && r.json?.success === true, `status ${r.status}, ${r.ms} ms`);
}

const pubList = await call('GET', '/api/public/incidents?limit=100');
const published = pubList.json?.data ?? [];
record('TC-PUB-04', 'Semua kejadian publik berstatus Diverifikasi/Dalam Penanganan/Selesai',
  published.length > 0 && published.every((i) => ['Diverifikasi', 'Dalam Penanganan', 'Selesai'].includes(i.status)),
  `${published.length} kejadian`);

const leaked = published.flatMap((i) => FORBIDDEN_FIELDS.filter((f) => f in i));
record('TC-PUB-05', 'Kolom internal tidak ada pada respons daftar publik', leaked.length === 0, leaked.join(',') || 'tidak ada kebocoran');

const raw = pubList.text + (await call('GET', '/api/public/alerts')).text;
record('TC-PUB-06', 'Teks catatan internal & alasan penolakan tidak muncul di API publik',
  !/CATATAN INTERNAL|pembakaran sampah terkendali/.test(raw));

const alerts = (await call('GET', '/api/public/alerts')).json?.data ?? [];
record('TC-ALR-01', 'Hanya peringatan aktif (belum kedaluwarsa & is_active) yang tampil',
  alerts.length > 0 && alerts.every((a) => new Date(a.end_at) > new Date() && new Date(a.start_at) <= new Date()), `${alerts.length} aktif`);
record('TC-ALR-02', 'Peringatan Siaga diurutkan sebelum Waspada',
  alerts.every((a, i) => i === 0 || !(alerts[i - 1].level === 'Waspada' && a.level === 'Siaga')));
record('TC-ALR-03', 'Peringatan kedaluwarsa dan dinonaktifkan tidak tampil',
  !alerts.some((a) => /kedaluwarsa|dinonaktifkan/i.test(a.title)));

// ---- Filter & validasi
const f1 = await call('GET', '/api/public/incidents?severity=Tinggi');
record('TC-PUB-07', 'Filter severity=Tinggi hanya mengembalikan Tinggi', f1.json?.data?.length > 0 && f1.json.data.every((i) => i.severity === 'Tinggi'));
const f2 = await call('GET', '/api/public/incidents?status=Dilaporkan');
record('TC-PUB-08', 'Filter status=Dilaporkan ditolak (400)', f2.status === 400, `status ${f2.status}`);
const f3 = await call('GET', '/api/public/incidents?region_id=abc');
record('TC-PUB-09', 'region_id tidak valid -> 400', f3.status === 400, `status ${f3.status}`);
const f4 = await call('GET', '/api/public/incidents?start_date=2026-12-31&end_date=2026-01-01');
record('TC-PUB-10', 'Rentang tanggal terbalik -> 400', f4.status === 400, `status ${f4.status}`);

// ---- Metode tulis pada endpoint publik
for (const m of ['POST', 'PATCH', 'DELETE']) {
  const r = await call(m, '/api/public/incidents', { body: m === 'DELETE' ? undefined : { title: 'x' } });
  record('TC-PUB-11', `${m} /api/public/incidents ditolak (405)`, r.status === 405, `status ${r.status}`);
}

// ---- Endpoint admin tanpa login
for (const [id, method, path] of [
  ['TC-ADM-01', 'GET', '/api/hotspots'],
  ['TC-ADM-02', 'GET', '/api/incidents'],
  ['TC-ADM-03', 'GET', '/api/alerts'],
  ['TC-ADM-04', 'POST', '/api/incidents'],
  ['TC-ADM-05', 'GET', '/api/incidents/1'],
]) {
  const r = await call(method, path, { body: method === 'POST' ? {} : undefined });
  record(id, `${method} ${path} tanpa login -> 401`, r.status === 401, `status ${r.status}`);
}
const me0 = await call('GET', '/api/auth/me');
record('TC-AUTH-01', '/api/auth/me tanpa login -> authenticated=false', me0.status === 200 && me0.json?.authenticated === false);

// ---- Login salah / benar
const bad = await call('POST', '/api/auth/login', { body: { email: EMAIL, password: 'salah-' + Date.now() } });
record('TC-AUTH-02', 'Login dengan password salah -> 401', bad.status === 401, `status ${bad.status}`);
const noOrigin = await call('POST', '/api/auth/login', { body: { email: EMAIL, password: PASSWORD }, origin: 'https://evil.example' });
record('TC-AUTH-03', 'Login dari Origin asing ditolak (403, proteksi CSRF)', noOrigin.status === 403, `status ${noOrigin.status}`);

const login = await call('POST', '/api/auth/login', { body: { email: EMAIL, password: PASSWORD } });
const setCookie = login.headers.get('set-cookie') || '';
record('TC-AUTH-04', 'Login benar -> 200 dan cookie sesi', login.status === 200 && /karhutla_session=/.test(setCookie), `status ${login.status}`);
record('TC-AUTH-05', 'Cookie sesi HttpOnly + SameSite', /httponly/i.test(setCookie) && /samesite=/i.test(setCookie));
cookie = setCookie.split(';')[0];

// ---- Dengan sesi
const hs = await call('GET', '/api/hotspots?limit=100', { auth: true });
record('TC-ADM-06', 'GET /api/hotspots dengan sesi -> 200 dan ada data', hs.status === 200 && hs.json?.data?.length > 0, `${hs.json?.data?.length ?? 0} hotspot, ${hs.ms} ms`);
const adm = await call('GET', '/api/incidents?limit=100', { auth: true });
record('TC-ADM-07', 'GET /api/incidents dengan sesi memuat seluruh kejadian termasuk belum terbit',
  adm.status === 200 && adm.json.data.some((i) => i.is_published === false), `${adm.json?.data?.length ?? 0} kejadian`);
const hsw = await call('POST', '/api/hotspots', { auth: true, body: { latitude: -4, longitude: 120 } });
record('TC-ADM-08', 'Hotspot read-only: POST /api/hotspots -> 405', hsw.status === 405, `status ${hsw.status}`);

const hidden = adm.json.data.filter((i) => !i.is_published || !['Diverifikasi', 'Dalam Penanganan', 'Selesai'].includes(i.status));
const logout = await call('POST', '/api/auth/logout', { auth: true });
record('TC-AUTH-06', 'Logout -> 200', logout.status === 200, `status ${logout.status}`);
cookie = null;

// ---- Kejadian belum terbit tidak bisa diakses publik (identik dengan tidak ada)
const missing = await call('GET', '/api/public/incidents/2147483000');
let allHidden404 = hidden.length > 0;
let identical = true;
for (const inc of hidden) {
  const r = await call('GET', `/api/public/incidents/${inc.id}`);
  if (r.status !== 404) allHidden404 = false;
  if (JSON.stringify(r.json) !== JSON.stringify(missing.json)) identical = false;
}
record('TC-PUB-12', 'Detail kejadian belum terbit/ditolak/dilaporkan -> 404', allHidden404, `${hidden.length} kejadian diuji`);
record('TC-PUB-13', 'Respons 404 identik dengan ID yang tidak ada (keberadaan tidak bocor)', identical);
const pubOne = await call('GET', `/api/public/incidents/${published[0]?.id}`);
record('TC-PUB-14', 'Detail kejadian terbit -> 200 tanpa kolom internal', pubOne.status === 200 && FORBIDDEN_FIELDS.every((f) => !(f in pubOne.json.data)));

const after = await call('GET', '/api/hotspots');
record('TC-AUTH-07', 'Setelah logout, /api/hotspots kembali 401', after.status === 401, `status ${after.status}`);

// ---- Kinerja ringan: waktu respons rata-rata endpoint publik
const samples = [];
for (let i = 0; i < 20; i++) samples.push((await call('GET', '/api/public/incidents?limit=100')).ms);
const avg = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
const max = Math.max(...samples);
record('TC-PERF-01', 'Waktu respons /api/public/incidents (20x) rata-rata < 500 ms', avg < 500, `rata-rata ${avg} ms, maks ${max} ms`);

const failed = results.filter((r) => !r.ok);
console.log(`\nRINGKASAN: ${results.length - failed.length}/${results.length} lulus, ${failed.length} gagal.`);
process.exit(failed.length ? 1 : 0);
