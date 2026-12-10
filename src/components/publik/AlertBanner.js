'use client';

import { formatDateTime } from '@/lib/map-utils';
import { ALERT_LEVEL_STYLES } from '@/lib/map-utils';
import { SimulationBadge } from './Common';

// Banner peringatan aktif untuk pengunjung publik (BR-11, BR-13).
export default function AlertBanner({ alerts }) {
  if (!alerts || alerts.length === 0) {
    return (
      <div
        className={`rounded-lg border p-4 text-sm ${ALERT_LEVEL_STYLES.Normal}`}
        role="status"
      >
        <strong>Tidak ada peringatan aktif.</strong> Seluruh wilayah berstatus Normal.
      </div>
    );
  }

  return (
    <section aria-label="Peringatan aktif" className="space-y-3">
      {alerts.map((alert) => (
        <article
          key={alert.id}
          className={`rounded-lg border p-4 ${ALERT_LEVEL_STYLES[alert.level]}`}
          role="alert"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide">{alert.level}</span>
            <span className="text-sm font-semibold">{alert.region_name}</span>
            {alert.is_simulation && <SimulationBadge />}
          </div>
          <h3 className="mt-1 font-semibold">{alert.title}</h3>
          <p className="mt-1 text-sm">{alert.message}</p>
          <p className="mt-2 text-xs opacity-80">
            Berlaku hingga {formatDateTime(alert.end_at)}
          </p>
        </article>
      ))}
    </section>
  );
}
