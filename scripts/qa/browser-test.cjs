// QA Anggota 4 - Uji antarmuka di browser (Playwright): halaman publik, peta, popup,
// responsivitas, dan peta internal.
//
// Prasyarat (sekali): npm i -D playwright && npx playwright install chromium
// Pakai:
//   TEST_EMAIL=demo@karhutla.local TEST_PASSWORD='Demo#Karhutla2026' \
//   BASE_URL=http://localhost:3000 node scripts/qa/browser-test.cjs
// Opsional: BLOCK_TILES=yes (abaikan ubin OpenStreetMap agar cepat/offline),
//           XSS_CHECK=yes  (HANYA menjalankan uji XSS; lihat TEST-CASE.md, TC-SEC-01).
// Data yang diharapkan: seed.sql + seed-demo.sql.

const { chromium } = require('playwright');

const BASE = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const EMAIL = process.env.TEST_EMAIL;
const PASSWORD = process.env.TEST_PASSWORD;
const results = [];

function record(id, name, ok, detail = '') {
  results.push({ id, name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${name}${detail ? '  -> ' + detail : ''}`);
}

async function newPage(browser, viewport = { width: 1280, height: 900 }) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/tile|ERR_FAILED|ERR_BLOCKED|Failed to load resource/i.test(m.text())) {
      consoleErrors.push(m.text());
    }
  });
  if (process.env.BLOCK_TILES === 'yes') {
    await page.route(/tile\.openstreetmap\.org/, (route) => route.abort());
  }
  return { context, page, consoleErrors };
}

const markers = (page) => page.locator('path.leaflet-interactive');

(async () => {
  const browser = await chromium.launch();

  if (process.env.XSS_CHECK === 'yes') {
  // ---------- XSS (hanya jika XSS_CHECK=yes; butuh baris uji, lihat TEST-CASE.md TC-SEC-01)
  {
    const { context, page } = await newPage(browser);
    await page.goto(`${BASE}/publik`, { waitUntil: 'networkidle' });
    await page.waitForSelector('path.leaflet-interactive');
    const n = await markers(page).count();
    for (let i = 0; i < n; i++) {
      await markers(page).nth(i).click({ force: true });
      await page.waitForTimeout(150);
    }
    const executed = await page.evaluate(() => window.__xss === 1);
    const injected = await page.locator('main img[src="x"], .leaflet-popup-content img[src="x"]').count();
    const literal = (await page.locator('main').innerText()).includes('<img src=x');
    record('TC-SEC-01', 'Teks berisi tag HTML tampil sebagai teks (tidak dieksekusi, tidak jadi elemen)',
      !executed && injected === 0 && literal, `executed=${executed}, img=${injected}, tampilSebagaiTeks=${literal}`);
    await context.close();
  }

    await browser.close();
    const bad = results.filter((r) => !r.ok);
    console.log(`\nRINGKASAN: ${results.length - bad.length}/${results.length} lulus, ${bad.length} gagal.`);
    process.exit(bad.length ? 1 : 0);
  }

  // ---------- Beranda publik (desktop)
  {
    const { context, page, consoleErrors } = await newPage(browser);
    const requests = [];
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));

    const t0 = Date.now();
    await page.goto(`${BASE}/publik`, { waitUntil: 'networkidle' });
    const loadMs = Date.now() - t0;
    await page.waitForSelector('path.leaflet-interactive');

    record('TC-UI-01', 'Beranda publik memuat disclaimer prototipe akademik',
      await page.getByText('Prototipe akademik.').first().isVisible());
    record('TC-UI-02', 'Label DATA SIMULASI tampil pada data demonstrasi',
      (await page.getByText('Data simulasi', { exact: true }).count()) > 0);
    record('TC-UI-03', 'Banner peringatan aktif tampil (2 peringatan)',
      (await page.locator('section[aria-label="Peringatan aktif"] article').count()) === 2);
    record('TC-UI-04', 'Panel kewaspadaan: Maros=Siaga, Gowa=Waspada',
      (await page.locator('section[aria-label="Kewaspadaan wilayah"]').innerText()).includes('Maros') &&
      (await page.locator('section[aria-label="Kewaspadaan wilayah"] >> text=Siaga').count()) >= 1 &&
      (await page.locator('section[aria-label="Kewaspadaan wilayah"] >> text=Waspada').count()) >= 1);

    await page.getByRole('button', { name: /wilayah berstatus Normal/ }).click();
    record('TC-UI-05', 'Perluas daftar wilayah Normal menampilkan 22 wilayah',
      (await page.locator('section[aria-label="Kewaspadaan wilayah"] li').count()) === 2 + 22);

    const n = await markers(page).count();
    record('TC-MAP-01', 'Jumlah marker peta publik = jumlah kejadian terpublikasi (4)', n === 4, `${n} marker`);
    record('TC-MAP-02', 'Peta publik tidak mengambil data hotspot/endpoint admin',
      !requests.some((p) => p.startsWith('/api/hotspots') || p.startsWith('/api/incidents') || p.startsWith('/api/alerts')));

    await markers(page).first().click({ force: true });
    await page.waitForSelector('.leaflet-popup-content');
    const popup = await page.locator('.leaflet-popup-content').innerText();
    record('TC-MAP-03', 'Popup kejadian memuat judul, tanggal, keparahan, status',
      /Tanggal/.test(popup) && /Keparahan/.test(popup) && /Status/.test(popup) && popup.length > 40);
    record('TC-MAP-04', 'Popup publik tidak memuat catatan internal / status terbit',
      !/CATATAN INTERNAL|Terbit/.test(popup));
    record('TC-PERF-02', 'Beranda publik siap (networkidle) < 3000 ms', loadMs < 3000, `${loadMs} ms`);
    record('TC-UI-06', 'Tidak ada error JavaScript di konsol (beranda)', consoleErrors.length === 0, consoleErrors.join(' | '));
    await context.close();
  }

  // ---------- Daftar & detail
  {
    const { context, page, consoleErrors } = await newPage(browser);
    await page.goto(`${BASE}/publik/kejadian`, { waitUntil: 'networkidle' });
    const cards = () => page.locator('main ul li a[href^="/publik/kejadian/"]');
    record('TC-LST-01', 'Daftar kejadian publik memuat 4 kartu', (await cards().count()) === 4);

    await page.selectOption('select[name="severity"]', 'Tinggi');
    await page.getByRole('button', { name: 'Terapkan' }).click();
    await page.waitForURL(/severity=Tinggi/);
    await page.waitForFunction(() => document.querySelectorAll('main ul li').length === 2);
    record('TC-LST-02', 'Filter keparahan=Tinggi menyisakan 2 kejadian dan URL ikut berubah', (await cards().count()) === 2);

    await page.getByRole('button', { name: 'Reset' }).click();
    await page.waitForFunction(() => document.querySelectorAll('main ul li').length === 4);
    record('TC-LST-03', 'Tombol Reset mengembalikan 4 kejadian', (await cards().count()) === 4);

    await cards().first().click();
    await page.waitForURL(/\/publik\/kejadian\/\d+/);
    await page.waitForSelector('article dl');
    await page.waitForSelector('path.leaflet-interactive');
    const dl = await page.locator('article dl').first().innerText();
    const coord = dl.match(/(-?\d+\.\d+), (-?\d+\.\d+)/);
    record('TC-LST-04', 'Detail kejadian tampil dengan peta satu marker',
      (await page.locator('h1:visible').count()) === 1 && (await markers(page).count()) === 1);
    record('TC-MAP-05', 'Koordinat publik dibulatkan maksimal 2 desimal',
      !!coord && coord[1].split('.')[1].length <= 2 && coord[2].split('.')[1].length <= 2, coord ? coord[0] : 'tidak ditemukan');
    record('TC-UI-07', 'Tidak ada error JavaScript di konsol (daftar/detail)', consoleErrors.length === 0, consoleErrors.join(' | '));
    await context.close();
  }

  // ---------- 404 kejadian belum terbit (ID 1 s.d. 12, ambil yang tidak ada di daftar publik)
  {
    const { context, page } = await newPage(browser);
    const pub = await (await context.request.get(`${BASE}/api/public/incidents?limit=100`)).json();
    const publishedIds = new Set(pub.data.map((i) => i.id));
    let hiddenId = 1;
    while (publishedIds.has(hiddenId)) hiddenId++;
    await page.goto(`${BASE}/publik/kejadian/${hiddenId}`, { waitUntil: 'networkidle' });
    record('TC-LST-05', `Detail kejadian belum terbit (#${hiddenId}) menampilkan "tidak ditemukan"`,
      await page.getByText('Kejadian tidak ditemukan atau tidak dipublikasikan.').isVisible());
    await context.close();
  }

  // ---------- Responsif (mobile 390px)
  {
    for (const path of ['/publik', '/publik/kejadian']) {
      const { context, page } = await newPage(browser, { width: 390, height: 800 });
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      record('TC-RSP-01', `Tanpa scroll horizontal di mobile 390px: ${path}`, overflow <= 0, `selisih ${overflow}px`);
      await context.close();
    }
  }

  // ---------- Peta internal
  if (EMAIL && PASSWORD) {
    {
      const { context, page } = await newPage(browser);
      await page.goto(`${BASE}/admin/peta`, { waitUntil: 'networkidle' });
      record('TC-ADMMAP-01', 'Peta internal tanpa login menampilkan pesan sesi tidak valid dan tanpa marker',
        (await page.getByText('Sesi tidak valid').isVisible()) && (await markers(page).count()) === 0);
      await context.close();
    }
    {
      const { context, page, consoleErrors } = await newPage(browser);
      const login = await context.request.post(`${BASE}/api/auth/login`, {
        data: { email: EMAIL, password: PASSWORD },
        headers: { Origin: BASE },
      });
      record('TC-ADMMAP-02', 'Login petugas untuk uji peta internal', login.status() === 200, `status ${login.status()}`);

      await page.goto(`${BASE}/admin/peta`, { waitUntil: 'networkidle' });
      await page.waitForSelector('path.leaflet-interactive');
      const dashed = await page.locator('path.leaflet-interactive[stroke-dasharray]').count();
      const total = await markers(page).count();
      record('TC-ADMMAP-03', 'Peta internal menampilkan 12 hotspot (putus-putus) dan 8 kejadian',
        dashed === 12 && total - dashed === 8, `hotspot ${dashed}, kejadian ${total - dashed}`);

      await page.locator('path.leaflet-interactive[stroke-dasharray]').first().click({ force: true });
      await page.waitForSelector('.leaflet-popup-content');
      const hp = await page.locator('.leaflet-popup-content').innerText();
      record('TC-ADMMAP-04', 'Popup hotspot memuat waktu deteksi, confidence, sumber, koordinat',
        /Terdeteksi/.test(hp) && /Confidence/.test(hp) && /Sumber/.test(hp) && /Koordinat/.test(hp));

      await page.selectOption('select >> nth=1', 'incident');
      await page.waitForFunction(() => document.querySelectorAll('path.leaflet-interactive').length === 8);
      record('TC-ADMMAP-05', 'Filter "Hanya kejadian" menyembunyikan hotspot',
        (await page.locator('path.leaflet-interactive[stroke-dasharray]').count()) === 0 && (await markers(page).count()) === 8);

      await page.selectOption('select >> nth=1', 'all');
      await page.selectOption('select >> nth=0', { label: 'Gowa' });
      // Seed demo: Gowa = 2 hotspot + 1 kejadian = 3 marker.
      await page.waitForFunction(() => document.querySelectorAll('path.leaflet-interactive').length === 3, null, { timeout: 10000 }).catch(() => {});
      const gowa = await markers(page).count();
      record('TC-ADMMAP-06', 'Filter wilayah Gowa menampilkan 2 hotspot + 1 kejadian (3 marker)', gowa === 3, `${gowa} marker`);

      await markers(page).last().click({ force: true });
      record('TC-UI-08', 'Tidak ada error JavaScript di konsol (peta internal)', consoleErrors.length === 0, consoleErrors.join(' | '));
      await context.close();
    }
  } else {
    console.log('SKIP  uji peta internal (TEST_EMAIL/TEST_PASSWORD tidak diisi)');
  }

  await browser.close();
  const failed = results.filter((r) => !r.ok);
  console.log(`\nRINGKASAN: ${results.length - failed.length}/${results.length} lulus, ${failed.length} gagal.`);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
