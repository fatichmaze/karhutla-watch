'use client';

import { useState } from 'react';
import { computeRegionLevels } from '@/lib/map-utils';
import { LevelBadge } from './Common';

// Panel kewaspadaan wilayah: level tertinggi dari peringatan aktif; default Normal (BR-12).
export default function RegionAwarenessPanel({ regions, alerts }) {
  const [showNormal, setShowNormal] = useState(false);

  const kabKota = regions.filter((r) => r.type !== 'provinsi');
  const entries = computeRegionLevels(kabKota, alerts);
  const elevated = entries.filter((e) => e.level !== 'Normal');
  const normal = entries.filter((e) => e.level === 'Normal');

  return (
    <section aria-label="Kewaspadaan wilayah" className="rounded-lg border border-zinc-200 bg-white p-4">
      <h2 className="text-lg font-semibold">Kewaspadaan Wilayah</h2>
      <p className="mt-1 text-xs text-zinc-600">
        {elevated.length} dari {entries.length} kabupaten/kota berstatus Waspada atau Siaga.
      </p>

      {elevated.length > 0 && (
        <ul className="mt-3 space-y-2">
          {elevated.map(({ region, level }) => (
            <li key={region.id} className="flex items-center justify-between gap-2 text-sm">
              <span>{region.name}</span>
              <LevelBadge level={level} />
            </li>
          ))}
        </ul>
      )}

      <button
        type="button"
        onClick={() => setShowNormal((v) => !v)}
        aria-expanded={showNormal}
        className="mt-3 text-xs font-medium text-blue-700 underline"
      >
        {showNormal ? 'Sembunyikan' : 'Tampilkan'} wilayah berstatus Normal ({normal.length})
      </button>

      {showNormal && (
        <ul className="mt-2 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
          {normal.map(({ region }) => (
            <li key={region.id} className="flex items-center justify-between gap-2 rounded bg-emerald-50 px-2 py-1">
              <span>{region.name}</span>
              <span className="text-xs text-emerald-900">Normal</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
