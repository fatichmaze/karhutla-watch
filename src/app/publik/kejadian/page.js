import { Suspense } from 'react';
import IncidentListPage from '@/components/publik/IncidentListPage';

export const metadata = { title: 'Daftar Kejadian – KARHUTLA WATCH' };

export default function KejadianPage() {
  // Suspense dibutuhkan karena komponen client memakai useSearchParams.
  return (
    <Suspense fallback={<p className="text-sm text-zinc-600">Memuat…</p>}>
      <IncidentListPage />
    </Suspense>
  );
}
