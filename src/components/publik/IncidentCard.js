import Link from 'next/link';
import { formatDate } from '@/lib/map-utils';
import { SeverityBadge, SimulationBadge, StatusBadge } from './Common';

export default function IncidentCard({ incident }) {
  return (
    <li>
      <Link
        href={`/publik/kejadian/${incident.id}`}
        className="block rounded-lg border border-zinc-200 bg-white p-4 transition hover:border-zinc-400 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
      >
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={incident.severity} />
          <StatusBadge status={incident.status} />
          {incident.is_simulation && <SimulationBadge />}
        </div>
        <h3 className="mt-2 font-semibold leading-snug">{incident.title}</h3>
        <p className="mt-1 text-xs text-zinc-600">
          {incident.location_name} · {incident.region_name} · {formatDate(incident.incident_date)}
        </p>
        {incident.public_summary && (
          <p className="mt-2 line-clamp-2 text-sm text-zinc-700">{incident.public_summary}</p>
        )}
      </Link>
    </li>
  );
}
