import { ALERT_LEVEL_STYLES } from '@/lib/map-utils';

export function SimulationBadge() {
  return (
    <span className="inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
      Data simulasi
    </span>
  );
}

export function LevelBadge({ level }) {
  return (
    <span
      className={`inline-block rounded border px-2 py-0.5 text-xs font-semibold ${
        ALERT_LEVEL_STYLES[level] ?? ALERT_LEVEL_STYLES.Normal
      }`}
    >
      {level}
    </span>
  );
}

const SEVERITY_BADGE = {
  Rendah: 'bg-green-100 text-green-900',
  Sedang: 'bg-amber-100 text-amber-900',
  Tinggi: 'bg-red-100 text-red-900',
};

export function SeverityBadge({ severity }) {
  return (
    <span
      className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${
        SEVERITY_BADGE[severity] ?? 'bg-zinc-100 text-zinc-800'
      }`}
    >
      {severity}
    </span>
  );
}

export function StatusBadge({ status }) {
  return (
    <span className="inline-block rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-900">
      {status}
    </span>
  );
}

export function LoadingBox({ children = 'Memuat data…' }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-600" role="status">
      {children}
    </div>
  );
}

export function ErrorBox({ error }) {
  return (
    <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900" role="alert">
      {error?.message || 'Terjadi kesalahan.'}
    </div>
  );
}

export function EmptyBox({ children }) {
  return (
    <div className="rounded-lg border border-dashed border-zinc-300 p-6 text-center text-sm text-zinc-600">
      {children}
    </div>
  );
}
