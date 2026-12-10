import { SEVERITY_COLORS } from '@/lib/map-utils';

export default function MapLegend({ showHotspot = false }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-700" aria-label="Legenda peta">
      {Object.entries(SEVERITY_COLORS).map(([label, color]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span
            className="inline-block h-3.5 w-3.5 rounded-full border-2 border-zinc-900"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
          Kejadian – {label}
        </li>
      ))}
      {showHotspot && (
        <li className="flex items-center gap-1.5">
          <span
            className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-orange-900 bg-orange-300"
            aria-hidden="true"
          />
          Hotspot
        </li>
      )}
    </ul>
  );
}
