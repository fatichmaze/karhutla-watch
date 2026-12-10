'use client';

// Komponen peta Leaflet yang dapat dipakai ulang untuk peta publik dan internal.
// Sumber data TIDAK ada di sini: komponen hanya menerima `incidents` dan
// `hotspots` lewat props, sehingga endpoint publik dan administratif tetap terpisah.
//
// Keamanan: semua teks dari petugas ditampilkan sebagai elemen React
// (di-escape otomatis), tidak pernah lewat innerHTML.

import 'leaflet/dist/leaflet.css';
import { useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import {
  SEVERITY_COLORS,
  SULSEL_BOUNDS,
  SULSEL_CENTER,
  formatDate,
  formatDateTime,
  roundCoord,
} from '@/lib/map-utils';

function FitToData({ points }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 0) {
      map.fitBounds(SULSEL_BOUNDS);
      return;
    }
    if (points.length === 1) {
      map.setView(points[0], 11);
      return;
    }
    map.fitBounds(points, { padding: [40, 40], maxZoom: 11 });
  }, [map, points]);

  return null;
}

function IncidentPopup({ incident, mode, detailHref }) {
  return (
    <div className="min-w-[200px] max-w-[260px] text-sm">
      <p className="font-semibold leading-snug">{incident.title}</p>
      <p className="mt-1 text-xs text-zinc-600">
        {incident.location_name} · {incident.region_name}
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
        <dt className="text-zinc-500">Tanggal</dt>
        <dd>{formatDate(incident.incident_date)}</dd>
        <dt className="text-zinc-500">Keparahan</dt>
        <dd>{incident.severity}</dd>
        <dt className="text-zinc-500">Status</dt>
        <dd>{incident.status}</dd>
        {mode === 'admin' && (
          <>
            <dt className="text-zinc-500">Terbit</dt>
            <dd>{incident.is_published ? 'Ya' : 'Belum'}</dd>
          </>
        )}
      </dl>
      {incident.public_summary && (
        <p className="mt-2 text-xs text-zinc-700">{incident.public_summary}</p>
      )}
      {incident.is_simulation && (
        <p className="mt-2 inline-block rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white">
          DATA SIMULASI
        </p>
      )}
      {detailHref && (
        <p className="mt-2">
          <a href={detailHref} className="text-xs font-medium text-blue-700 underline">
            Lihat detail
          </a>
        </p>
      )}
    </div>
  );
}

function HotspotPopup({ hotspot }) {
  return (
    <div className="min-w-[180px] text-sm">
      <p className="font-semibold">Hotspot #{hotspot.id}</p>
      <p className="text-xs text-zinc-600">{hotspot.region_name}</p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
        <dt className="text-zinc-500">Terdeteksi</dt>
        <dd>{formatDateTime(hotspot.detected_at)}</dd>
        <dt className="text-zinc-500">Confidence</dt>
        <dd>{hotspot.confidence ?? 'N/A'}</dd>
        <dt className="text-zinc-500">Sumber</dt>
        <dd>{hotspot.source}</dd>
        <dt className="text-zinc-500">Koordinat</dt>
        <dd>
          {Number(hotspot.latitude).toFixed(4)}, {Number(hotspot.longitude).toFixed(4)}
        </dd>
      </dl>
      <p className="mt-2 text-[11px] text-zinc-500">
        Hotspot adalah indikasi panas, bukan bukti pasti kebakaran.
      </p>
    </div>
  );
}

export default function KarhutlaMap({
  incidents = [],
  hotspots = [],
  mode = 'public', // 'public' | 'admin'
  height = '28rem',
  incidentHref, // (incident) => string | undefined
}) {
  const isPublic = mode === 'public';

  // Peta publik: koordinat dibulatkan 2 desimal; peta internal: koordinat asli.
  const toPoint = (item) =>
    isPublic
      ? [roundCoord(item.latitude), roundCoord(item.longitude)]
      : [Number(item.latitude), Number(item.longitude)];

  const incidentPoints = incidents.map((i) => ({ item: i, point: toPoint(i) }));
  const hotspotPoints = isPublic
    ? []
    : hotspots.map((h) => ({ item: h, point: toPoint(h) }));
  const allPoints = [...incidentPoints, ...hotspotPoints].map((p) => p.point);

  return (
    <div
      className="relative z-0 overflow-hidden rounded-lg border border-zinc-300"
      style={{ height }}
    >
      <MapContainer
        center={SULSEL_CENTER}
        zoom={8}
        minZoom={6}
        maxBounds={[
          [-9.5, 115.5],
          [0, 125],
        ]}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
        aria-label="Peta kejadian kebakaran hutan dan lahan Sulawesi Selatan"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <FitToData points={allPoints} />

        {hotspotPoints.map(({ item, point }) => (
          <CircleMarker
            key={`h-${item.id}`}
            center={point}
            radius={6}
            pathOptions={{
              color: '#7c2d12',
              weight: 2,
              dashArray: '3 3',
              fillColor: '#fdba74',
              fillOpacity: 0.55,
            }}
          >
            <Popup>
              <HotspotPopup hotspot={item} />
            </Popup>
          </CircleMarker>
        ))}

        {incidentPoints.map(({ item, point }) => (
          <CircleMarker
            key={`i-${item.id}`}
            center={point}
            radius={10}
            pathOptions={{
              color: '#111827',
              weight: 2,
              fillColor: SEVERITY_COLORS[item.severity] ?? '#6b7280',
              fillOpacity: 0.9,
            }}
          >
            <Popup>
              <IncidentPopup
                incident={item}
                mode={mode}
                detailHref={incidentHref ? incidentHref(item) : undefined}
              />
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
