// Utilitas peta & tampilan (Anggota 4 - GIS). Tanpa dependensi server.

// Pusat dan batas Sulawesi Selatan (sama dengan validasi server: lat -8.0..-1.5, lon 116.5..123.5).
export const SULSEL_CENTER = [-3.8, 120.0];
export const SULSEL_BOUNDS = [
  [-8.0, 116.5],
  [-1.5, 123.5],
];

export const SEVERITY_COLORS = {
  Rendah: '#16a34a',
  Sedang: '#d97706',
  Tinggi: '#dc2626',
};

export const ALERT_LEVEL_STYLES = {
  Siaga: 'bg-red-100 text-red-900 border-red-300',
  Waspada: 'bg-amber-100 text-amber-900 border-amber-300',
  Normal: 'bg-emerald-50 text-emerald-900 border-emerald-200',
};

export const LEVEL_RANK = { Normal: 0, Waspada: 1, Siaga: 2 };

// Peta publik: koordinat dibulatkan 2 desimal (~1 km) sesuai dokumen acuan 6.4.
export function roundCoord(value) {
  return Math.round(Number(value) * 100) / 100;
}

export function formatDate(value) {
  if (!value) return '-';
  // incident_date dikirim sebagai tengah malam UTC -> tampilkan sebagai tanggal kalender.
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

export function formatDateTime(value) {
  if (!value) return '-';
  return (
    new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Makassar',
    }).format(new Date(value)) + ' WITA'
  );
}

// Level kewaspadaan tiap wilayah = level tertinggi dari peringatan aktif (BR-12).
export function computeRegionLevels(regions, alerts) {
  const levels = new Map();
  for (const region of regions) {
    levels.set(region.id, { region, level: 'Normal', alerts: [] });
  }
  for (const alert of alerts) {
    const entry = levels.get(alert.region_id);
    if (!entry) continue;
    entry.alerts.push(alert);
    if (LEVEL_RANK[alert.level] > LEVEL_RANK[entry.level]) {
      entry.level = alert.level;
    }
  }
  return [...levels.values()].sort(
    (a, b) =>
      LEVEL_RANK[b.level] - LEVEL_RANK[a.level] ||
      a.region.name.localeCompare(b.region.name)
  );
}
