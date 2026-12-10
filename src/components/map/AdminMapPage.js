'use client';

// Peta monitoring INTERNAL (area petugas): hotspot + semua kejadian.
// Data diambil dari endpoint administratif; server tetap memeriksa sesi (BR-14),
// halaman ini hanya menampilkan pesan jika API menjawab 401.

import { useEffect, useState } from 'react';
import Link from 'next/link';
import KarhutlaMap from '@/components/map/MapLoader';
import MapLegend from '@/components/map/MapLegend';
import { fetchAllPages, fetchJson } from '@/lib/api-client';
import { useFetch } from '@/lib/use-fetch';
import { formatDateTime } from '@/lib/map-utils';

const selectClass = 'rounded border border-zinc-300 bg-white px-2 py-1.5 text-sm';

export default function AdminMapPage() {
  const [filters, setFilters] = useState({ region_id: '', layer: 'all', start_date: '', end_date: '' });
  const [state, setState] = useState({ key: null, incidents: [], hotspots: [], error: null });

  const regions = useFetch('/api/public/regions');
  const kabKota = (regions.data?.data ?? []).filter((r) => r.type !== 'provinsi');

  const key = JSON.stringify(filters);

  useEffect(() => {
    let cancelled = false;
    const f = JSON.parse(key);

    const qs = new URLSearchParams();
    if (f.region_id) qs.set('region_id', f.region_id);
    if (f.start_date) qs.set('start_date', f.start_date);
    if (f.end_date) qs.set('end_date', f.end_date);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';

    (async () => {
      try {
        // Cek sesi lebih dulu agar pesan 401 jelas.
        const me = await fetchJson('/api/auth/me');
        if (!me.authenticated) {
          const err = new Error('Anda belum login sebagai petugas.');
          err.status = 401;
          throw err;
        }
        const [incidents, hotspots] = await Promise.all([
          f.layer === 'hotspot' ? [] : fetchAllPages(`/api/incidents${suffix}`),
          f.layer === 'incident' ? [] : fetchAllPages(`/api/hotspots${suffix}`),
        ]);
        if (!cancelled) setState({ key, incidents, hotspots, error: null });
      } catch (error) {
        if (!cancelled) setState({ key, incidents: [], hotspots: [], error });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [key]);

  const loading = state.key !== key;
  const unauthorized = state.error?.status === 401;

  function update(name, value) {
    setFilters((prev) => ({ ...prev, [name]: value }));
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Peta Monitoring Internal</h1>
        <span className="rounded bg-zinc-800 px-2 py-1 text-xs font-semibold text-white">Khusus petugas</span>
      </div>

      <form className="grid gap-3 rounded-lg border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Filter peta">
        <label className="text-xs font-medium">
          Wilayah
          <select className={`${selectClass} mt-1 block w-full`} value={filters.region_id} onChange={(e) => update('region_id', e.target.value)}>
            <option value="">Semua wilayah</option>
            {kabKota.map((r) => (<option key={r.id} value={r.id}>{r.name}</option>))}
          </select>
        </label>
        <label className="text-xs font-medium">
          Jenis data
          <select className={`${selectClass} mt-1 block w-full`} value={filters.layer} onChange={(e) => update('layer', e.target.value)}>
            <option value="all">Hotspot dan kejadian</option>
            <option value="hotspot">Hanya hotspot</option>
            <option value="incident">Hanya kejadian</option>
          </select>
        </label>
        <label className="text-xs font-medium">
          Dari tanggal
          <input type="date" className={`${selectClass} mt-1 block w-full`} value={filters.start_date} onChange={(e) => update('start_date', e.target.value)} />
        </label>
        <label className="text-xs font-medium">
          Sampai tanggal
          <input type="date" className={`${selectClass} mt-1 block w-full`} value={filters.end_date} onChange={(e) => update('end_date', e.target.value)} />
        </label>
      </form>

      {unauthorized && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900" role="alert">
          Sesi tidak valid. Silakan{' '}
          <Link href="/admin/login" className="font-semibold underline">login sebagai petugas</Link>.
        </div>
      )}
      {state.error && !unauthorized && !loading && (
        <div className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900" role="alert">
          {state.error.message}
        </div>
      )}
      {loading && <p className="text-sm text-zinc-600" role="status">Memuat data peta…</p>}

      {/* Peta tetap tampil (data sebelumnya) selama filter baru dimuat, agar tidak berkedip. */}
      {state.key !== null && !state.error && (
        <>
          <KarhutlaMap mode="admin" incidents={state.incidents} hotspots={state.hotspots} height="32rem" />
          <MapLegend showHotspot />
          <p className="text-xs text-zinc-600">
            {state.hotspots.length} hotspot dan {state.incidents.length} kejadian ditampilkan
            {' '}(maks. 500 per jenis). Hotspot adalah indikasi panas, bukan bukti pasti kebakaran.
            Data diperbarui {formatDateTime(new Date())}.
          </p>
        </>
      )}
    </div>
  );
}
