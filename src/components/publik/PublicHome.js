'use client';

import Link from 'next/link';
import KarhutlaMap from '@/components/map/MapLoader';
import MapLegend from '@/components/map/MapLegend';
import { useFetch } from '@/lib/use-fetch';
import AlertBanner from './AlertBanner';
import RegionAwarenessPanel from './RegionAwarenessPanel';
import IncidentCard from './IncidentCard';
import { ErrorBox, LoadingBox } from './Common';

export default function PublicHome() {
  const alerts = useFetch('/api/public/alerts');
  const regions = useFetch('/api/public/regions');
  const incidents = useFetch('/api/public/incidents?limit=100');

  const incidentList = incidents.data?.data ?? [];
  const latest = incidentList.slice(0, 4);

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-bold sm:text-3xl">Informasi Kebakaran Hutan dan Lahan</h1>
        <p className="mt-2 max-w-3xl text-sm text-zinc-700">
          KARHUTLA WATCH menyajikan kejadian dan peringatan kebakaran hutan dan lahan di Sulawesi
          Selatan yang telah diverifikasi dan dipublikasikan petugas. Titik koordinat pada peta
          dibulatkan agar tidak menunjukkan lokasi persis.
        </p>
      </section>

      <section aria-labelledby="h-peringatan" className="space-y-3">
        <h2 id="h-peringatan" className="text-lg font-semibold">Peringatan Aktif</h2>
        {alerts.loading && <LoadingBox />}
        {alerts.error && <ErrorBox error={alerts.error} />}
        {alerts.data && <AlertBanner alerts={alerts.data.data} />}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-labelledby="h-peta" className="space-y-2 lg:col-span-2">
          <h2 id="h-peta" className="text-lg font-semibold">Peta Kejadian Terpublikasi</h2>
          {incidents.loading && <LoadingBox>Memuat data peta…</LoadingBox>}
          {incidents.error && <ErrorBox error={incidents.error} />}
          {incidents.data && (
            <>
              <KarhutlaMap
                mode="public"
                incidents={incidentList}
                height="26rem"
                incidentHref={(i) => `/publik/kejadian/${i.id}`}
              />
              <MapLegend />
              <p className="text-xs text-zinc-600">
                {incidents.data.total} kejadian terpublikasi. Hanya kejadian yang telah diverifikasi
                dan dipublikasikan yang tampil; hotspot mentah tidak ditampilkan.
              </p>
            </>
          )}
        </section>

        <div>
          {(regions.loading || alerts.loading) && <LoadingBox />}
          {regions.error && <ErrorBox error={regions.error} />}
          {regions.data && alerts.data && (
            <RegionAwarenessPanel regions={regions.data.data} alerts={alerts.data.data} />
          )}
        </div>
      </div>

      <section aria-labelledby="h-terbaru" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 id="h-terbaru" className="text-lg font-semibold">Kejadian Terbaru</h2>
          <Link href="/publik/kejadian" className="text-sm font-medium text-blue-700 underline">
            Lihat semua
          </Link>
        </div>
        {incidents.data && latest.length === 0 && (
          <p className="text-sm text-zinc-600">Belum ada kejadian yang dipublikasikan.</p>
        )}
        <ul className="grid gap-3 sm:grid-cols-2">
          {latest.map((incident) => (
            <IncidentCard key={incident.id} incident={incident} />
          ))}
        </ul>
      </section>
    </div>
  );
}
