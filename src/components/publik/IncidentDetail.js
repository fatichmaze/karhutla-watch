'use client';

import { use } from 'react';
import Link from 'next/link';
import KarhutlaMap from '@/components/map/MapLoader';
import MapLegend from '@/components/map/MapLegend';
import { useFetch } from '@/lib/use-fetch';
import { formatDate, formatDateTime, roundCoord } from '@/lib/map-utils';
import { EmptyBox, ErrorBox, LoadingBox, SeverityBadge, SimulationBadge, StatusBadge } from './Common';

export default function IncidentDetail({ params }) {
  const { id } = use(params);
  const { data, error, loading } = useFetch(`/api/public/incidents/${encodeURIComponent(id)}`);

  return (
    <div className="space-y-5">
      <Link href="/publik/kejadian" className="inline-block text-sm font-medium text-blue-700 underline">
        ← Kembali ke daftar
      </Link>

      {loading && <LoadingBox />}

      {error && error.status === 404 && (
        <EmptyBox>Kejadian tidak ditemukan atau tidak dipublikasikan.</EmptyBox>
      )}
      {error && error.status !== 404 && <ErrorBox error={error} />}

      {data && (
        <article className="space-y-4">
          <header>
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={data.data.severity} />
              <StatusBadge status={data.data.status} />
              {data.data.is_simulation && <SimulationBadge />}
            </div>
            <h1 className="mt-2 text-2xl font-bold leading-tight">{data.data.title}</h1>
          </header>

          <dl className="grid gap-x-6 gap-y-2 rounded-lg border border-zinc-200 bg-white p-4 text-sm sm:grid-cols-2">
            <div><dt className="text-xs text-zinc-500">Lokasi</dt><dd>{data.data.location_name}</dd></div>
            <div><dt className="text-xs text-zinc-500">Wilayah</dt><dd>{data.data.region_name}</dd></div>
            <div><dt className="text-xs text-zinc-500">Tanggal kejadian</dt><dd>{formatDate(data.data.incident_date)}</dd></div>
            <div><dt className="text-xs text-zinc-500">Dipublikasikan</dt><dd>{formatDateTime(data.data.published_at)}</dd></div>
            <div>
              <dt className="text-xs text-zinc-500">Koordinat (dibulatkan)</dt>
              <dd>{roundCoord(data.data.latitude)}, {roundCoord(data.data.longitude)}</dd>
            </div>
            <div><dt className="text-xs text-zinc-500">Jenis</dt><dd>{data.data.disaster_type}</dd></div>
          </dl>

          <section>
            <h2 className="text-lg font-semibold">Ringkasan</h2>
            <p className="mt-1 text-sm text-zinc-800">
              {data.data.public_summary || 'Belum ada ringkasan publik untuk kejadian ini.'}
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-lg font-semibold">Lokasi pada Peta</h2>
            <KarhutlaMap mode="public" incidents={[data.data]} height="20rem" />
            <MapLegend />
          </section>
        </article>
      )}
    </div>
  );
}
