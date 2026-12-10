import { Suspense } from 'react';
import IncidentDetail from '@/components/publik/IncidentDetail';

export const metadata = { title: 'Detail Kejadian – KARHUTLA WATCH' };

export default function DetailPage({ params }) {
  // `params` adalah Promise (Next.js 16); diteruskan ke komponen client yang membacanya dengan use().
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Memuat…</p>}>
      <IncidentDetail params={params} />
    </Suspense>
  );
}
