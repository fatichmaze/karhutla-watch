'use client';

// Leaflet membutuhkan `window`, sehingga dimuat hanya di browser (ssr: false).
import dynamic from 'next/dynamic';

const KarhutlaMap = dynamic(() => import('./KarhutlaMap'), {
  ssr: false,
  loading: () => (
    <div
      className="flex h-[28rem] items-center justify-center rounded-lg border border-zinc-300 bg-zinc-100 text-sm text-zinc-600"
      role="status"
    >
      Memuat peta…
    </div>
  ),
});

export default KarhutlaMap;
