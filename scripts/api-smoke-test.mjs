// Uji API end-to-end terhadap server yang SEDANG BERJALAN.
//
// PERINGATAN: skrip ini MENULIS data (insiden dan peringatan uji, selalu
// diberi is_simulation = true dan judul berawalan "[UJI-API]"). API tidak
// punya operasi hapus, sehingga data uji tidak dibersihkan otomatis.
// JANGAN dijalankan pada database produksi atau database bersama tim.
//
// Cara pakai (PowerShell: ganti `export` dengan `$env:NAMA="nilai"`):
//   1. Siapkan database LOKAL khusus uji (schema.sql + seed.sql) dan buat
//      satu akun petugas (npm run create:petugas).
//   2. Jalankan server:  npm run build && npm run start
//   3. Di terminal lain:
//        export SMOKE_TEST_CONFIRM=yes
//        export TEST_EMAIL=email-petugas-uji
//        export TEST_PASSWORD=password-petugas-uji
//        export BASE_URL=http://localhost:3000        # opsional
//        export SMOKE_TEST_RATE_LIMIT=yes             # opsional, lihat bawah
//        npm run test:api
//
// SMOKE_TEST_RATE_LIMIT=yes menambah uji pembatasan login: 11 percobaan gagal
// dengan email acak. Hitungan per-IP bertahan 15 menit, jadi menjalankannya
// berulang-ulang dalam waktu singkat dapat memicu 429 pada uji login lain.

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(
  /\/$/,
  ''
);
const EMAIL = process.env.TEST_EMAIL;
const PASSWORD = process.env.TEST_PASSWORD;
const COOKIE_NAME = 'karhutla_session';

if (process.env.SMOKE_TEST_CONFIRM !== 'yes') {
  console.error(
    'Skrip ini menulis data uji ke database. Baca komentar di bagian atas file, lalu set SMOKE_TEST_CONFIRM=yes.'
  );
  process.exit(2);
}

if (!EMAIL || !PASSWORD) {
  console.error('TEST_EMAIL dan TEST_PASSWORD wajib diisi.');
  process.exit(2);
}

// ---------------------------------------------------------------- utilitas

let cookieValue = null;
let passed = 0;
let failed = 0;
let skipped = 0;
const failures = [];

async function api(method, path, { body, auth = true, origin = BASE_URL, raw } = {}) {
  const headers = {};

  if (origin) {
    headers.Origin = origin;
  }

  if (auth && cookieValue) {
    headers.Cookie = `${COOKIE_NAME}=${cookieValue}`;
  }

  let payload;

  if (raw !== undefined) {
    payload = raw;
    headers['Content-Type'] = 'application/json';
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: payload,
    redirect: 'manual',
  });

  const text = await response.text();
  let json = null;

  try {
    json = JSON.parse(text);
  } catch {
    // Bukan JSON (misalnya 405 tanpa body).
  }

  return {
    status: response.status,
    json,
    text,
    setCookies: response.headers.getSetCookie?.() ?? [],
    headers: response.headers,
  };
}

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  FAIL  ${name}${detail ? `  -> ${detail}` : ''}`);
  }
}

function skip(name, reason) {
  skipped += 1;
  console.log(`  SKIP  ${name}  (${reason})`);
}

function section(title) {
  console.log(`\n== ${title}`);
}

function hasExactKeys(object, keys) {
  const actual = Object.keys(object ?? {}).sort();
  const expected = [...keys].sort();

  return JSON.stringify(actual) === JSON.stringify(expected);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const inMs = (ms) => new Date(Date.now() + ms).toISOString();

const todayWita = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Makassar',
}).format(new Date());

const futureDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Makassar',
}).format(new Date(Date.now() + 3 * 24 * 3600 * 1000));

const PUBLIC_INCIDENT_KEYS = [
  'id', 'title', 'disaster_type', 'public_summary', 'location_name',
  'latitude', 'longitude', 'incident_date', 'severity', 'status',
  'region_id', 'region_name', 'published_at', 'is_simulation',
];

const PUBLIC_ALERT_KEYS = [
  'id', 'title', 'message', 'level', 'region_id', 'region_name',
  'start_at', 'end_at', 'is_simulation',
];

const INTERNAL_INCIDENT_KEYS = [
  'description', 'rejection_reason', 'created_by', 'created_by_name',
  'created_at', 'updated_at', 'source_hotspot_id', 'is_published',
  'status_history',
];

// ------------------------------------------------------------------- uji

async function main() {
  console.log(`Menguji ${BASE_URL}`);

  // ---------------------------------------------------- A. Publik dan health
  section('A. Health dan data referensi publik');

  const health = await api('GET', '/api/health/db', { auth: false });
  check('health 200', health.status === 200);
  check(
    'health tidak membocorkan nama database / username',
    health.json?.data && !('database' in health.json.data) && !('username' in health.json.data),
    JSON.stringify(health.json?.data)
  );

  const regions = await api('GET', '/api/public/regions', { auth: false });
  check('regions publik 200 tanpa login', regions.status === 200);
  const regionRows = regions.json?.data ?? [];
  check('regions: 1 provinsi + 21 kabupaten + 3 kota',
    regionRows.filter((r) => r.type === 'provinsi').length === 1 &&
    regionRows.filter((r) => r.type === 'kabupaten').length === 21 &&
    regionRows.filter((r) => r.type === 'kota').length === 3);
  check('regions hanya berisi id,name,type,parent_id',
    regionRows.every((r) => hasExactKeys(r, ['id', 'name', 'type', 'parent_id'])));

  const makassar = regionRows.find((r) => r.name === 'Makassar');
  const gowa = regionRows.find((r) => r.name === 'Gowa');
  const provinsi = regionRows.find((r) => r.type === 'provinsi');

  if (!makassar || !gowa || !provinsi) {
    console.error('Seed wilayah belum lengkap. Jalankan database/seed.sql.');
    process.exit(1);
  }

  // ------------------------------------------------------------- B. Auth
  section('B. Autentikasi');

  const meAnon = await api('GET', '/api/auth/me', { auth: false });
  check('me tanpa cookie: authenticated=false', meAnon.status === 200 && meAnon.json?.authenticated === false);

  const badPassword = await api('POST', '/api/auth/login', {
    auth: false,
    body: { email: EMAIL, password: 'password-yang-salah-123' },
  });
  const unknownUser = await api('POST', '/api/auth/login', {
    auth: false,
    body: { email: 'tidak.ada@example.test', password: 'password-yang-salah-123' },
  });
  check('login password salah -> 401', badPassword.status === 401);
  check('login email tak terdaftar -> 401 dengan pesan identik',
    unknownUser.status === 401 && unknownUser.json?.message === badPassword.json?.message);

  const noOrigin = await api('POST', '/api/auth/login', {
    auth: false, origin: null, body: { email: EMAIL, password: PASSWORD },
  });
  check('login tanpa header Origin -> 403', noOrigin.status === 403);

  const evilOrigin = await api('POST', '/api/auth/login', {
    auth: false, origin: 'https://evil.example', body: { email: EMAIL, password: PASSWORD },
  });
  check('login dari Origin lain -> 403', evilOrigin.status === 403);

  check('login JSON rusak -> 400',
    (await api('POST', '/api/auth/login', { auth: false, raw: '{bukan json' })).status === 400);
  check('login body array -> 400',
    (await api('POST', '/api/auth/login', { auth: false, raw: '[]' })).status === 400);
  check('login password > 72 byte -> 400',
    (await api('POST', '/api/auth/login', {
      auth: false, body: { email: EMAIL, password: 'é'.repeat(40) },
    })).status === 400);
  check('login tipe email bukan string -> 400',
    (await api('POST', '/api/auth/login', {
      auth: false, body: { email: 123, password: 'x' },
    })).status === 400);

  const login = await api('POST', '/api/auth/login', {
    auth: false, body: { email: EMAIL, password: PASSWORD },
  });
  check('login benar -> 200', login.status === 200 && login.json?.success === true, `status ${login.status}`);
  check('respons login tidak memuat password / hash',
    !JSON.stringify(login.json).toLowerCase().includes('password'));

  const sessionCookie = login.setCookies.find((c) => c.startsWith(`${COOKIE_NAME}=`)) ?? '';
  check('cookie session HttpOnly', /httponly/i.test(sessionCookie));
  check('cookie session SameSite=Lax', /samesite=lax/i.test(sessionCookie));
  check('cookie session punya masa berlaku', /max-age=\d+/i.test(sessionCookie));

  cookieValue = sessionCookie.split(';')[0].split('=').slice(1).join('=') || null;

  if (!cookieValue) {
    console.error('Login gagal, uji dihentikan.');
    process.exit(1);
  }

  const meAuth = await api('GET', '/api/auth/me');
  check('me dengan cookie: authenticated=true', meAuth.json?.authenticated === true && meAuth.json?.user?.role === 'petugas');

  const tamperedCookie = cookieValue.slice(0, -3) + (cookieValue.endsWith('aaa') ? 'bbb' : 'aaa');
  const saved = cookieValue;
  cookieValue = tamperedCookie;
  check('cookie dimodifikasi -> ditolak (401)', (await api('GET', '/api/incidents')).status === 401);
  cookieValue = saved;

  // ------------------------------------------ C. Akses tanpa autentikasi
  section('C. Endpoint administratif menolak akses tanpa autentikasi');

  const adminEndpoints = [
    ['GET', '/api/incidents'],
    ['GET', '/api/incidents/1'],
    ['POST', '/api/incidents'],
    ['PATCH', '/api/incidents/1'],
    ['GET', '/api/hotspots'],
    ['GET', '/api/alerts'],
    ['GET', '/api/alerts/1'],
    ['POST', '/api/alerts'],
    ['PATCH', '/api/alerts/1'],
  ];

  for (const [method, path] of adminEndpoints) {
    const response = await api(method, path, { auth: false, body: method === 'GET' ? undefined : {} });
    check(`${method} ${path} tanpa login -> 401`, response.status === 401, `status ${response.status}`);
  }

  // ------------------------------------------------------------ D. CSRF
  section('D. Perlindungan origin (CSRF)');

  const csrfCases = [
    ['POST', '/api/incidents', {}],
    ['PATCH', '/api/incidents/1', { status: 'Diverifikasi' }],
    ['POST', '/api/alerts', {}],
    ['PATCH', '/api/alerts/1', { is_active: false }],
    ['POST', '/api/auth/logout', {}],
  ];

  for (const [method, path, body] of csrfCases) {
    const evil = await api(method, path, { origin: 'https://evil.example', body });
    const none = await api(method, path, { origin: null, body });
    check(`${method} ${path} Origin asing -> 403`, evil.status === 403, `status ${evil.status}`);
    check(`${method} ${path} tanpa Origin -> 403`, none.status === 403, `status ${none.status}`);
  }

  // ------------------------------------------------------- E. Hotspot
  section('E. Hotspot (read-only, validasi query)');

  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const response = await api(method, '/api/hotspots', { body: {} });
    check(`${method} /api/hotspots -> 405 (import-only)`, response.status === 405, `status ${response.status}`);
  }

  const hotspots = await api('GET', '/api/hotspots?limit=5');
  check('GET hotspots 200 dengan total + pagination',
    hotspots.status === 200 && typeof hotspots.json?.total === 'number' && hotspots.json?.pagination?.limit === 5);
  check('hotspots: jumlah baris <= limit', (hotspots.json?.data?.length ?? 99) <= 5);

  const badHotspotQueries = [
    'region_id=99999999999', 'region_id=abc', 'region_id=0', 'limit=101', 'limit=0',
    'limit=abc', 'offset=-1', 'offset=1.5', 'start_date=2026-02-31', 'start_date=2026-1-1',
    'end_date=bukan-tanggal', 'start_date=2026-12-10&end_date=2026-12-01',
    'confidence_min=101', 'confidence_max=-1', 'confidence_min=80&confidence_max=20',
    'source=',
  ];

  for (const query of badHotspotQueries) {
    const response = await api('GET', `/api/hotspots?${query}`);
    check(`GET hotspots?${query} -> 400`, response.status === 400, `status ${response.status}`);
  }

  const firstHotspot = hotspots.json?.data?.[0] ?? null;

  if (firstHotspot) {
    const byRegion = await api('GET', `/api/hotspots?region_id=${firstHotspot.region_id}&limit=100`);
    check('filter region_id hanya mengembalikan wilayah itu',
      byRegion.status === 200 && byRegion.json.data.every((h) => h.region_id === firstHotspot.region_id));
    const day = new Date(firstHotspot.detected_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' });
    const byDay = await api('GET', `/api/hotspots?start_date=${day}&end_date=${day}&limit=100`);
    check('filter tanggal (hari WITA) menyertakan hotspot pada hari itu',
      byDay.status === 200 && byDay.json.data.some((h) => h.id === firstHotspot.id));
    const pageTwo = await api('GET', '/api/hotspots?limit=1&offset=1');
    check('offset menggeser hasil',
      pageTwo.status === 200 && (hotspots.json.total < 2 || pageTwo.json.data[0].id !== firstHotspot.id));
  } else {
    skip('filter hotspot berbasis data', 'tabel hotspots kosong (belum ada import)');
  }

  // --------------------------------------------------- F. Insiden: validasi
  section('F. Insiden: validasi input dan data tidak ditemukan');

  const validIncident = {
    title: '[UJI-API] Validasi',
    location_name: 'Lokasi uji',
    latitude: -5.14,
    longitude: 119.41,
    incident_date: todayWita,
    severity: 'Sedang',
    region_id: makassar.id,
    is_simulation: true,
  };

  const badIncidents = [
    ['judul kosong', { ...validIncident, title: '   ' }, 400],
    ['judul > 200 karakter', { ...validIncident, title: 'x'.repeat(201) }, 400],
    ['latitude berupa string', { ...validIncident, latitude: '-5.14' }, 400],
    ['latitude > 90', { ...validIncident, latitude: 95 }, 400],
    ['longitude NaN/null', { ...validIncident, longitude: null }, 400],
    ['tanggal tidak valid', { ...validIncident, incident_date: '2026-02-31' }, 400],
    ['tanggal format salah', { ...validIncident, incident_date: '09-12-2026' }, 400],
    ['severity salah', { ...validIncident, severity: 'Kritis' }, 400],
    ['region_id string', { ...validIncident, region_id: '1' }, 400],
    ['region_id di luar integer', { ...validIncident, region_id: 99999999999 }, 400],
    ['region_id desimal', { ...validIncident, region_id: 1.5 }, 400],
    ['is_simulation bukan boolean', { ...validIncident, is_simulation: 'ya' }, 400],
    ['deskripsi bukan string', { ...validIncident, description: 123 }, 400],
    ['source_hotspot_id negatif', { ...validIncident, source_hotspot_id: -1 }, 400],
    ['tanggal di masa depan', { ...validIncident, incident_date: futureDate }, 422],
    ['latitude positif (lupa minus) -> luar cakupan', { ...validIncident, latitude: 5.14 }, 422],
    ['koordinat di luar Sulsel (Jakarta)', { ...validIncident, latitude: -6.2, longitude: 106.8 }, 422],
    ['region = provinsi (bukan kab/kota)', { ...validIncident, region_id: provinsi.id }, 422],
    ['region tidak ada', { ...validIncident, region_id: 2000000000 }, 422],
    ['hotspot tidak ada', { ...validIncident, source_hotspot_id: 2000000000 }, 422],
  ];

  for (const [name, body, expected] of badIncidents) {
    const response = await api('POST', '/api/incidents', { body });
    check(`POST insiden ${name} -> ${expected}`, response.status === expected, `status ${response.status}: ${response.json?.message ?? response.text.slice(0, 80)}`);
  }

  check('POST insiden JSON rusak -> 400', (await api('POST', '/api/incidents', { raw: '{rusak' })).status === 400);
  check('POST insiden body array -> 400', (await api('POST', '/api/incidents', { raw: '[]' })).status === 400);

  for (const [name, path, expected] of [
    ['ID bukan angka', '/api/incidents/abc', 400],
    ['ID nol', '/api/incidents/0', 400],
    ['ID negatif', '/api/incidents/-1', 400],
    ['ID di luar integer', '/api/incidents/99999999999', 404],
    ['ID tidak ada', '/api/incidents/2000000000', 404],
  ]) {
    const response = await api('GET', path);
    check(`GET ${name} -> ${expected}`, response.status === expected, `status ${response.status}`);
  }

  check('PATCH ID tidak ada -> 404',
    (await api('PATCH', '/api/incidents/2000000000', { body: { status: 'Diverifikasi' } })).status === 404);
  check('PATCH ID di luar integer -> 404',
    (await api('PATCH', '/api/incidents/99999999999', { body: { status: 'Diverifikasi' } })).status === 404);

  for (const query of ['status=Foo', 'severity=Kritis', 'region_id=99999999999', 'region_id=abc',
    'start_date=2026-02-31', 'start_date=2026-12-10&end_date=2026-12-01', 'is_published=mungkin',
    'limit=101', 'limit=0', 'offset=-5', `q=${'a'.repeat(101)}`]) {
    const response = await api('GET', `/api/incidents?${query}`);
    check(`GET incidents?${query.slice(0, 40)} -> 400`, response.status === 400, `status ${response.status}`);
  }

  const wildcard = await api('GET', '/api/incidents?q=%25');
  check('pencarian q="%" bersifat literal (tidak cocok semua baris)',
    wildcard.status === 200 && wildcard.json.total === 0 || wildcard.json.data.every((i) => (i.title + i.location_name).includes('%')));

  // ----------------------------------------- G. Siklus status dan publikasi
  section('G. Aturan perubahan status dan publikasi');

  const created = await api('POST', '/api/incidents', {
    body: { ...validIncident, title: '[UJI-API] Siklus status', description: 'Catatan INTERNAL jangan bocor', },
  });
  check('POST insiden valid -> 201', created.status === 201, `status ${created.status}`);
  const incident = created.json?.data;

  if (!incident) {
    console.error('Insiden uji gagal dibuat, bagian G dihentikan.');
    process.exit(1);
  }

  const id = incident.id;
  const patch = (body) => api('PATCH', `/api/incidents/${id}`, { body });
  const detail = async () => (await api('GET', `/api/incidents/${id}`)).json?.data;
  const publicDetail = () => api('GET', `/api/public/incidents/${id}`, { auth: false });

  check('status awal Dilaporkan, belum dipublikasikan',
    incident.status === 'Dilaporkan' && incident.is_published === false && incident.published_at === null);

  let d = await detail();
  check('riwayat awal: 1 baris (null -> Dilaporkan)',
    d.status_history.length === 1 && d.status_history[0].previous_status === null && d.status_history[0].new_status === 'Dilaporkan');

  for (const target of ['Selesai', 'Dalam Penanganan', 'Dilaporkan']) {
    const response = await patch({ status: target });
    check(`Dilaporkan -> ${target} ditolak (409)`, response.status === 409, `status ${response.status}`);
  }

  check('Dilaporkan -> Ditolak tanpa catatan -> 400', (await patch({ status: 'Ditolak' })).status === 400);
  check('Dilaporkan -> Ditolak catatan spasi saja -> 400', (await patch({ status: 'Ditolak', note: '   ' })).status === 400);
  check('status tidak dikenal -> 400', (await patch({ status: 'Bebas' })).status === 400);
  check('status bukan string -> 400', (await patch({ status: 7 })).status === 400);
  check('body kosong -> 400', (await patch({})).status === 400);
  check('catatan > 2000 karakter -> 400', (await patch({ status: 'Ditolak', note: 'x'.repeat(2001) })).status === 400);
  check('is_published bukan boolean -> 400', (await patch({ is_published: 'true' })).status === 400);
  check('public_summary bukan string -> 400', (await patch({ public_summary: 5 })).status === 400);
  check('publikasi saat berstatus Dilaporkan -> 409', (await patch({ is_published: true })).status === 409);

  d = await detail();
  check('setelah semua penolakan: status & riwayat tidak berubah',
    d.status === 'Dilaporkan' && d.status_history.length === 1 && d.is_published === false);

  check('publik: detail insiden belum dipublikasikan -> 404', (await publicDetail()).status === 404);

  let publicList = await api('GET', '/api/public/incidents?limit=100', { auth: false });
  check('publik: daftar tidak memuat insiden belum dipublikasikan',
    publicList.status === 200 && !publicList.json.data.some((i) => i.id === id));

  check('Dilaporkan -> Diverifikasi -> 200', (await patch({ status: 'Diverifikasi' })).status === 200);

  const published = await patch({ is_published: true, public_summary: '  Ringkasan publik uji  ' });
  check('publikasi saat Diverifikasi -> 200',
    published.status === 200 && published.json.data.is_published === true && published.json.data.published_at);
  check('public_summary di-trim', published.json?.data?.public_summary === 'Ringkasan publik uji');
  const firstPublishedAt = published.json?.data?.published_at;

  const again = await patch({ is_published: true });
  check('publikasi ulang idempoten (published_at tidak berubah)',
    again.status === 200 && again.json.data.published_at === firstPublishedAt, again.json?.message);

  const pubDetail = await publicDetail();
  check('publik: detail terbit 200 tanpa login', pubDetail.status === 200);
  check('publik: HANYA kolom yang diizinkan', hasExactKeys(pubDetail.json?.data, PUBLIC_INCIDENT_KEYS),
    Object.keys(pubDetail.json?.data ?? {}).join(','));
  check('publik: tidak ada kolom internal',
    INTERNAL_INCIDENT_KEYS.every((key) => !(key in (pubDetail.json?.data ?? {}))));
  check('publik: catatan internal tidak bocor di seluruh respons',
    !pubDetail.text.includes('INTERNAL jangan bocor'));
  check('publik: ada disclaimer prototipe akademik', typeof pubDetail.json?.disclaimer === 'string' && pubDetail.json.disclaimer.length > 10);

  publicList = await api('GET', '/api/public/incidents?limit=100', { auth: false });
  check('publik: daftar memuat insiden terbit', publicList.json.data.some((i) => i.id === id));
  check('publik: setiap baris daftar hanya kolom yang diizinkan',
    publicList.json.data.every((row) => hasExactKeys(row, PUBLIC_INCIDENT_KEYS)));
  check('publik: filter status', (await api('GET', '/api/public/incidents?status=Diverifikasi&limit=100', { auth: false })).json.data.some((i) => i.id === id));
  check('publik: filter status=Ditolak ditolak (400)', (await api('GET', '/api/public/incidents?status=Ditolak', { auth: false })).status === 400);
  check('publik: filter status=Dilaporkan ditolak (400)', (await api('GET', '/api/public/incidents?status=Dilaporkan', { auth: false })).status === 400);
  check('publik: filter region lain tidak memuatnya',
    !(await api('GET', `/api/public/incidents?region_id=${gowa.id}&limit=100`, { auth: false })).json.data.some((i) => i.id === id));
  check('publik: ID di luar integer -> 404', (await api('GET', '/api/public/incidents/99999999999', { auth: false })).status === 404);
  check('publik: ID bukan angka -> 400', (await api('GET', '/api/public/incidents/abc', { auth: false })).status === 400);

  const adminPublished = await api('GET', '/api/incidents?is_published=true&limit=100');
  check('admin: filter is_published=true memuat insiden terbit', adminPublished.json.data.some((i) => i.id === id));

  // Dikembalikan ke Dilaporkan -> publikasi otomatis dicabut.
  check('Diverifikasi -> Dilaporkan tanpa catatan -> 400', (await patch({ status: 'Dilaporkan' })).status === 400);
  const returned = await patch({ status: 'Dilaporkan', note: 'Data lokasi perlu dikonfirmasi ulang' });
  check('Diverifikasi -> Dilaporkan (dengan catatan) -> 200', returned.status === 200);
  check('kembali ke Dilaporkan mencabut publikasi',
    returned.json.data.is_published === false && returned.json.data.published_at === null);
  check('publik: detail kembali 404 setelah dicabut', (await publicDetail()).status === 404);

  // Ditolak.
  await patch({ status: 'Diverifikasi' });
  await patch({ is_published: true });
  const stillOk = await publicDetail();
  check('terbit kembali setelah diverifikasi ulang', stillOk.status === 200);

  const combo = await patch({ status: 'Ditolak', note: 'x', is_published: true });
  check('Ditolak + is_published=true bersamaan -> 409', combo.status === 409, `status ${combo.status}`);
  d = await detail();
  check('permintaan gabungan yang ditolak tidak mengubah apa pun (atomik)',
    d.status === 'Diverifikasi' && d.is_published === true);

  const rejected = await patch({ status: 'Ditolak', note: 'Bukan kejadian karhutla' });
  check('Diverifikasi -> Ditolak (dengan alasan) -> 200', rejected.status === 200);
  check('ditolak: publikasi dicabut & rejection_reason tersimpan',
    rejected.json.data.is_published === false && rejected.json.data.rejection_reason === 'Bukan kejadian karhutla');
  check('publik: ditolak -> 404', (await publicDetail()).status === 404);
  check('Ditolak + publikasi -> 409', (await patch({ is_published: true })).status === 409);
  check('Ditolak -> Diverifikasi langsung -> 409', (await patch({ status: 'Diverifikasi' })).status === 409);

  const summaryOnly = await patch({ public_summary: 'Diubah saat ditolak' });
  check('ubah public_summary saat Ditolak -> 200 (tidak melanggar constraint)', summaryOnly.status === 200, `status ${summaryOnly.status}`);
  check('rejection_reason tetap utuh setelah ubah ringkasan',
    summaryOnly.json?.data?.rejection_reason === 'Bukan kejadian karhutla');

  const reopened = await patch({ status: 'Dilaporkan', note: 'Diajukan kembali dengan bukti baru' });
  check('Ditolak -> Dilaporkan (catatan) -> 200', reopened.status === 200);
  check('rejection_reason dikosongkan saat dibuka kembali', reopened.json.data.rejection_reason === null);

  // Alur penanganan sampai selesai.
  check('Dilaporkan -> Diverifikasi', (await patch({ status: 'Diverifikasi' })).status === 200);
  check('Diverifikasi -> Dalam Penanganan', (await patch({ status: 'Dalam Penanganan' })).status === 200);
  check('Dalam Penanganan -> Dilaporkan ditolak (409)', (await patch({ status: 'Dilaporkan', note: 'x' })).status === 409);
  check('Dalam Penanganan -> Ditolak ditolak (409)', (await patch({ status: 'Ditolak', note: 'x' })).status === 409);
  check('publikasi saat Dalam Penanganan -> 200', (await patch({ is_published: true })).status === 200);
  const finished = await patch({ status: 'Selesai', note: 'Api padam' });
  check('Dalam Penanganan -> Selesai -> 200, tetap terbit', finished.status === 200 && finished.json.data.is_published === true);
  check('publik: berstatus Selesai tampil', (await publicDetail()).json?.data?.status === 'Selesai');
  for (const target of ['Dilaporkan', 'Diverifikasi', 'Dalam Penanganan', 'Ditolak']) {
    check(`Selesai -> ${target} ditolak (409)`, (await patch({ status: target, note: 'x' })).status === 409);
  }
  const unpublished = await patch({ is_published: false });
  check('cabut publikasi manual -> 200', unpublished.status === 200 && unpublished.json.data.is_published === false && unpublished.json.data.published_at === null);
  check('publik: setelah dicabut -> 404', (await publicDetail()).status === 404);

  d = await detail();
  const trail = d.status_history.map((h) => `${h.previous_status ?? 'null'}>${h.new_status}`);
  check('riwayat status lengkap dan berurutan',
    JSON.stringify(trail) === JSON.stringify([
      'null>Dilaporkan', 'Dilaporkan>Diverifikasi', 'Diverifikasi>Dilaporkan',
      'Dilaporkan>Diverifikasi', 'Diverifikasi>Ditolak', 'Ditolak>Dilaporkan',
      'Dilaporkan>Diverifikasi', 'Diverifikasi>Dalam Penanganan', 'Dalam Penanganan>Selesai',
    ]), trail.join(' | '));
  check('riwayat mencatat catatan & petugas',
    d.status_history.every((h) => h.changed_by && h.changed_by_name) &&
    d.status_history.find((h) => h.new_status === 'Ditolak')?.note === 'Bukan kejadian karhutla');

  // Hotspot sumber.
  if (firstHotspot) {
    const linked = await api('POST', '/api/incidents', {
      body: { ...validIncident, title: '[UJI-API] Dari hotspot', region_id: firstHotspot.region_id,
        latitude: firstHotspot.latitude, longitude: firstHotspot.longitude, source_hotspot_id: firstHotspot.id },
    });
    check('insiden dari hotspot -> 201 atau 409 bila hotspot sudah terpakai',
      linked.status === 201 || linked.status === 409, `status ${linked.status}`);
    const duplicate = await api('POST', '/api/incidents', {
      body: { ...validIncident, title: '[UJI-API] Hotspot sama', region_id: firstHotspot.region_id,
        latitude: firstHotspot.latitude, longitude: firstHotspot.longitude, source_hotspot_id: firstHotspot.id },
    });
    check('hotspot yang sama tidak boleh dipakai dua insiden -> 409', duplicate.status === 409, `status ${duplicate.status}`);
    const otherRegion = firstHotspot.region_id === gowa.id ? makassar.id : gowa.id;
    const mismatch = await api('POST', '/api/incidents', {
      body: { ...validIncident, region_id: otherRegion, source_hotspot_id: firstHotspot.id },
    });
    check('hotspot beda wilayah dengan insiden -> 422', mismatch.status === 422, `status ${mismatch.status}`);
  } else {
    skip('uji tautan hotspot-insiden', 'tabel hotspots kosong');
  }

  const listPage = await api('GET', '/api/incidents?limit=2');
  check('admin: daftar insiden punya total + pagination',
    listPage.status === 200 && typeof listPage.json.total === 'number' && listPage.json.pagination.limit === 2 && listPage.json.data.length <= 2);

  // ------------------------------------------------------------ H. Alerts
  section('H. Peringatan (alerts)');

  const validAlert = {
    title: '[UJI-API] Waspada',
    message: 'Pesan peringatan uji',
    region_id: makassar.id,
    level: 'Waspada',
    end_at: inMs(2 * 3600 * 1000),
    is_simulation: true,
  };

  const badAlerts = [
    ['judul kosong', { ...validAlert, title: '' }, 400],
    ['pesan kosong', { ...validAlert, message: ' ' }, 400],
    ['level salah', { ...validAlert, level: 'Bahaya' }, 400],
    ['level "Normal" tidak disimpan', { ...validAlert, level: 'Normal' }, 400],
    ['end_at tanpa zona waktu', { ...validAlert, end_at: '2030-01-01T10:00:00' }, 400],
    ['end_at bukan tanggal', { ...validAlert, end_at: 'besok' }, 400],
    ['end_at tidak ada', { ...validAlert, end_at: undefined }, 400],
    ['start_at tanpa zona waktu', { ...validAlert, start_at: '2030-01-01T10:00:00' }, 400],
    ['end_at <= start_at', { ...validAlert, start_at: inMs(3 * 3600 * 1000), end_at: inMs(2 * 3600 * 1000) }, 400],
    ['end_at di masa lalu', { ...validAlert, end_at: inMs(-60 * 1000) }, 400],
    ['is_active bukan boolean', { ...validAlert, is_active: 'ya' }, 400],
    ['is_simulation bukan boolean', { ...validAlert, is_simulation: 1 }, 400],
    ['region_id di luar integer', { ...validAlert, region_id: 99999999999 }, 400],
    ['region = provinsi', { ...validAlert, region_id: provinsi.id }, 422],
    ['region tidak ada', { ...validAlert, region_id: 2000000000 }, 422],
  ];

  for (const [name, body, expected] of badAlerts) {
    const response = await api('POST', '/api/alerts', { body });
    check(`POST alert ${name} -> ${expected}`, response.status === expected, `status ${response.status}: ${response.json?.message ?? ''}`);
  }

  const alertA = await api('POST', '/api/alerts', { body: validAlert });
  check('POST alert valid -> 201', alertA.status === 201, `status ${alertA.status}: ${alertA.json?.message ?? ''}`);
  const a = alertA.json?.data;
  check('alert baru langsung aktif (is_currently_active)', a?.is_currently_active === true && a?.is_active === true);
  check('created_by terisi dari sesi, bukan dari body', a?.created_by === meAuth.json.user.id);

  const alertS = await api('POST', '/api/alerts', {
    body: { ...validAlert, title: '[UJI-API] Siaga', level: 'Siaga', region_id: gowa.id, end_at: inMs(3 * 3600 * 1000) },
  });
  check('POST alert Siaga (Gowa) -> 201', alertS.status === 201);
  const s = alertS.json?.data;

  const scheduled = await api('POST', '/api/alerts', {
    body: { ...validAlert, title: '[UJI-API] Terjadwal', start_at: inMs(60 * 60 * 1000), end_at: inMs(3 * 3600 * 1000) },
  });
  check('POST alert terjadwal -> 201, belum aktif', scheduled.status === 201 && scheduled.json.data.is_currently_active === false);

  const pubAlerts = await api('GET', '/api/public/alerts', { auth: false });
  check('publik: alert aktif 200 tanpa login', pubAlerts.status === 200);
  const pubIds = pubAlerts.json.data.map((x) => x.id);
  check('publik: memuat alert aktif', pubIds.includes(a.id) && pubIds.includes(s.id));
  check('publik: TIDAK memuat alert terjadwal', !pubIds.includes(scheduled.json.data.id));
  check('publik: hanya kolom yang diizinkan (tanpa created_by dll)',
    pubAlerts.json.data.every((row) => hasExactKeys(row, PUBLIC_ALERT_KEYS)));
  const levels = pubAlerts.json.data.map((x) => x.level);
  check('publik: Siaga diurutkan lebih dulu dari Waspada',
    levels.indexOf('Waspada') === -1 || levels.indexOf('Siaga') === -1 || levels.indexOf('Siaga') < levels.indexOf('Waspada'));
  check('publik: filter region_id',
    (await api('GET', `/api/public/alerts?region_id=${gowa.id}`, { auth: false })).json.data.every((x) => x.region_id === gowa.id));
  check('publik: filter level=Siaga',
    (await api('GET', '/api/public/alerts?level=Siaga', { auth: false })).json.data.every((x) => x.level === 'Siaga'));
  check('publik: level tidak valid -> 400', (await api('GET', '/api/public/alerts?level=Normal', { auth: false })).status === 400);
  check('publik: region_id di luar integer -> 400', (await api('GET', '/api/public/alerts?region_id=99999999999', { auth: false })).status === 400);

  // Admin list dan filter.
  const adminAlerts = await api('GET', '/api/alerts?limit=100');
  check('admin: daftar alert 200 + total + pagination', adminAlerts.status === 200 && typeof adminAlerts.json.total === 'number' && !!adminAlerts.json.pagination);
  check('admin: filter active=true hanya yang sedang aktif',
    (await api('GET', '/api/alerts?active=true&limit=100')).json.data.every((x) => x.is_currently_active === true));
  check('admin: filter active=false memuat yang terjadwal',
    (await api('GET', '/api/alerts?active=false&limit=100')).json.data.some((x) => x.id === scheduled.json.data.id));
  check('admin: filter level', (await api('GET', '/api/alerts?level=Siaga&limit=100')).json.data.every((x) => x.level === 'Siaga'));
  for (const query of ['level=Normal', 'active=ya', 'is_active=1', 'region_id=abc', 'region_id=99999999999', 'limit=0', 'limit=101']) {
    check(`admin: GET alerts?${query} -> 400`, (await api('GET', `/api/alerts?${query}`)).status === 400);
  }

  for (const [name, path, expected] of [
    ['ID bukan angka', '/api/alerts/abc', 400],
    ['ID di luar integer', '/api/alerts/99999999999', 404],
    ['ID tidak ada', '/api/alerts/2000000000', 404],
  ]) {
    check(`GET alert ${name} -> ${expected}`, (await api('GET', path)).status === expected);
  }

  check('GET alert detail 200', (await api('GET', `/api/alerts/${a.id}`)).json?.data?.id === a.id);

  // PATCH.
  const patchAlert = (alertId, body) => api('PATCH', `/api/alerts/${alertId}`, { body });
  check('PATCH alert body kosong -> 400', (await patchAlert(a.id, {})).status === 400);
  check('PATCH alert ID tidak ada -> 404', (await patchAlert(2000000000, { is_active: false })).status === 404);
  check('PATCH alert ID di luar integer -> 404', (await patchAlert(99999999999, { is_active: false })).status === 404);
  check('PATCH alert region = provinsi -> 422', (await patchAlert(a.id, { region_id: provinsi.id })).status === 422);
  check('PATCH alert level salah -> 400', (await patchAlert(a.id, { level: 'X' })).status === 400);
  check('PATCH alert end_at sebelum start_at -> 400 (hasil gabungan dicek)',
    (await patchAlert(a.id, { end_at: inMs(-48 * 3600 * 1000) })).status === 400);

  const changed = await patchAlert(a.id, { level: 'Siaga', title: '[UJI-API] Dinaikkan' });
  check('PATCH alert naikkan level -> 200', changed.status === 200 && changed.json.data.level === 'Siaga' && changed.json.data.title === '[UJI-API] Dinaikkan');
  check('PATCH alert field lain tidak berubah', changed.json.data.message === validAlert.message && changed.json.data.region_id === makassar.id);
  check('PATCH alert memperbarui updated_at', new Date(changed.json.data.updated_at) >= new Date(a.updated_at));

  const off = await patchAlert(a.id, { is_active: false });
  check('PATCH is_active=false -> 200, tidak aktif', off.status === 200 && off.json.data.is_currently_active === false);
  check('publik: alert nonaktif hilang',
    !(await api('GET', '/api/public/alerts', { auth: false })).json.data.some((x) => x.id === a.id));
  check('admin: alert nonaktif tetap terlihat (dengan is_active=false)',
    (await api('GET', '/api/alerts?is_active=false&limit=100')).json.data.some((x) => x.id === a.id));

  const on = await patchAlert(a.id, { is_active: true });
  check('PATCH is_active=true -> aktif lagi', on.json?.data?.is_currently_active === true);

  const expired = await patchAlert(a.id, { start_at: inMs(-3 * 3600 * 1000), end_at: inMs(-3600 * 1000) });
  check('PATCH ke periode lampau -> 200, tidak lagi aktif', expired.status === 200 && expired.json.data.is_currently_active === false);
  check('publik: alert kedaluwarsa hilang',
    !(await api('GET', '/api/public/alerts', { auth: false })).json.data.some((x) => x.id === a.id));

  check('hapus alert tidak didukung: DELETE -> 405', (await api('DELETE', `/api/alerts/${a.id}`)).status === 405);

  // Batas waktu aktif yang sebenarnya (start_at <= now < end_at).
  const edgeEnd = await api('POST', '/api/alerts', { body: { ...validAlert, title: '[UJI-API] Batas end', end_at: inMs(3000) } });
  const edgeStart = await api('POST', '/api/alerts', { body: { ...validAlert, title: '[UJI-API] Batas start', start_at: inMs(3000), end_at: inMs(60000) } });
  const nowActive = (await api('GET', '/api/public/alerts', { auth: false })).json.data.map((x) => x.id);
  check('batas: sebelum end_at masih aktif', nowActive.includes(edgeEnd.json.data.id));
  check('batas: sebelum start_at belum aktif', !nowActive.includes(edgeStart.json.data.id));
  console.log('  ...menunggu 4 detik untuk melewati batas waktu');
  await sleep(4000);
  const laterActive = (await api('GET', '/api/public/alerts', { auth: false })).json.data.map((x) => x.id);
  check('batas: setelah end_at tidak aktif lagi', !laterActive.includes(edgeEnd.json.data.id));
  check('batas: setelah start_at menjadi aktif', laterActive.includes(edgeStart.json.data.id));

  // ----------------------------------------------- I. Pembatasan login
  if (process.env.SMOKE_TEST_RATE_LIMIT === 'yes') {
    section('I. Pembatasan percobaan login');
    const victim = `ratelimit-${Date.now()}@example.test`;
    let lastStatus = 0;
    let firstLimited = 0;

    for (let attempt = 1; attempt <= 11; attempt += 1) {
      const response = await api('POST', '/api/auth/login', { auth: false, body: { email: victim, password: 'salah-salah-salah' } });
      lastStatus = response.status;

      if (response.status === 429 && !firstLimited) {
        firstLimited = attempt;
        check('429 menyertakan Retry-After', Number(response.headers.get('retry-after')) > 0);
      }
    }

    check('percobaan ke-11 pada email yang sama -> 429', lastStatus === 429 && firstLimited === 11, `pertama 429 pada percobaan ${firstLimited}`);
  } else {
    skip('pembatasan percobaan login', 'set SMOKE_TEST_RATE_LIMIT=yes untuk menjalankan');
  }

  // ------------------------------------------------------------ J. Logout
  section('J. Logout');

  const logout = await api('POST', '/api/auth/logout');
  check('logout -> 200', logout.status === 200);
  const cleared = logout.setCookies.find((c) => c.startsWith(`${COOKIE_NAME}=`)) ?? '';
  check('logout menghapus cookie (Max-Age=0)', /max-age=0/i.test(cleared));
  cookieValue = null;
  check('setelah logout: me -> authenticated=false', (await api('GET', '/api/auth/me')).json?.authenticated === false);
  check('setelah logout: GET incidents -> 401', (await api('GET', '/api/incidents')).status === 401);

  // ---------------------------------------------------------- Ringkasan
  console.log(`\n== Ringkasan: ${passed} lulus, ${failed} gagal, ${skipped} dilewati`);

  if (failed > 0) {
    console.log('Gagal:');
    failures.forEach((name) => console.log(`  - ${name}`));
    process.exit(1);
  }
}

main().catch((error) => {
  console.error('Skrip uji berhenti karena error:', error);
  process.exit(1);
});
