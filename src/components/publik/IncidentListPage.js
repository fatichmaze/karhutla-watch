'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useFetch } from '@/lib/use-fetch';
import IncidentCard from './IncidentCard';
import { EmptyBox, ErrorBox, LoadingBox } from './Common';

const PAGE_SIZE = 10;
const FILTER_KEYS = ['region_id', 'status', 'severity', 'start_date', 'end_date'];

const inputClass =
  'w-full rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600';

export default function IncidentListPage() {
  const router = useRouter();
  const params = useSearchParams();

  const offset = Math.max(0, Number.parseInt(params.get('offset') ?? '0', 10) || 0);

  const query = new URLSearchParams();
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  query.set('limit', String(PAGE_SIZE));
  query.set('offset', String(offset));

  const regions = useFetch('/api/public/regions');
  const incidents = useFetch(`/api/public/incidents?${query.toString()}`);

  function applyFilters(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = new URLSearchParams();
    for (const key of FILTER_KEYS) {
      const value = form.get(key);
      if (value) next.set(key, String(value));
    }
    router.push(`/publik/kejadian?${next.toString()}`);
  }

  function goTo(newOffset) {
    const next = new URLSearchParams(params.toString());
    if (newOffset > 0) next.set('offset', String(newOffset));
    else next.delete('offset');
    router.push(`/publik/kejadian?${next.toString()}`);
  }

  const total = incidents.data?.total ?? 0;
  const kabKota = (regions.data?.data ?? []).filter((r) => r.type !== 'provinsi');

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Daftar Kejadian Terpublikasi</h1>

      {/* key = query string agar form ikut ter-reset saat URL berubah */}
      <form
        key={query.toString()}
        onSubmit={applyFilters}
        className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5"
        aria-label="Filter kejadian"
      >
        <label className="text-xs font-medium">
          Wilayah
          <select name="region_id" defaultValue={params.get('region_id') ?? ''} className={inputClass}>
            <option value="">Semua</option>
            {kabKota.map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium">
          Status
          <select name="status" defaultValue={params.get('status') ?? ''} className={inputClass}>
            <option value="">Semua</option>
            <option>Diverifikasi</option>
            <option>Dalam Penanganan</option>
            <option>Selesai</option>
          </select>
        </label>
        <label className="text-xs font-medium">
          Tingkat keparahan
          <select name="severity" defaultValue={params.get('severity') ?? ''} className={inputClass}>
            <option value="">Semua</option>
            <option>Rendah</option>
            <option>Sedang</option>
            <option>Tinggi</option>
          </select>
        </label>
        <label className="text-xs font-medium">
          Dari tanggal
          <input type="date" name="start_date" defaultValue={params.get('start_date') ?? ''} className={inputClass} />
        </label>
        <label className="text-xs font-medium">
          Sampai tanggal
          <input type="date" name="end_date" defaultValue={params.get('end_date') ?? ''} className={inputClass} />
        </label>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
          <button type="submit" className="rounded bg-red-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-red-800">
            Terapkan
          </button>
          <button
            type="button"
            onClick={() => router.push('/publik/kejadian')}
            className="rounded border border-zinc-300 bg-white px-4 py-1.5 text-sm hover:bg-zinc-100"
          >
            Reset
          </button>
        </div>
      </form>

      {incidents.loading && <LoadingBox />}
      {incidents.error && <ErrorBox error={incidents.error} />}

      {incidents.data && (
        <>
          <p className="text-sm text-zinc-600" aria-live="polite">{total} kejadian ditemukan.</p>
          {incidents.data.data.length === 0 ? (
            <EmptyBox>Tidak ada kejadian terpublikasi yang sesuai filter.</EmptyBox>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {incidents.data.data.map((incident) => (
                <IncidentCard key={incident.id} incident={incident} />
              ))}
            </ul>
          )}

          <nav className="flex items-center justify-between" aria-label="Halaman">
            <button
              type="button"
              disabled={offset === 0}
              onClick={() => goTo(Math.max(0, offset - PAGE_SIZE))}
              className="rounded border border-zinc-300 bg-white px-3 py-1.5 text-sm disabled:opacity-40"
            >
              ← Sebelumnya
            </button>
            <span className="text-xs text-zinc-600">
              Halaman {Math.floor(offset / PAGE_SIZE) + 1} dari {Math.max(1, Math.ceil(total / PAGE_SIZE))}
            </span>
            <button
              type="button"
              disabled={offset + PAGE_SIZE >= total}
              onClick={() => goTo(offset + PAGE_SIZE)}
              className="rounded border border-zinc-300 bg-white px-3 py-1.5 text-sm disabled:opacity-40"
            >
              Berikutnya →
            </button>
          </nav>
        </>
      )}
    </div>
  );
}
