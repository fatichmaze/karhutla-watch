import Link from 'next/link';

export const metadata = {
  title: 'KARHUTLA WATCH – Informasi Kebakaran Hutan dan Lahan Sulsel',
  description:
    'Informasi kejadian dan peringatan kebakaran hutan dan lahan di Sulawesi Selatan. Prototipe akademik.',
};

export default function PublikLayout({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-50 text-zinc-900">
      <div className="bg-amber-100 px-4 py-2 text-center text-xs text-amber-950" role="note">
        <strong>Prototipe akademik.</strong> Bukan sumber peringatan resmi dan bukan prediksi kebakaran.
        Data demonstrasi diberi label <strong>DATA SIMULASI</strong>.
      </div>

      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href="/publik" className="text-lg font-bold tracking-tight text-red-700">
            KARHUTLA WATCH
          </Link>
          <nav aria-label="Navigasi utama" className="flex gap-4 text-sm font-medium">
            <Link href="/publik" className="hover:underline">Beranda</Link>
            <Link href="/publik/kejadian" className="hover:underline">Daftar Kejadian</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>

      <footer className="border-t border-zinc-200 bg-white px-4 py-4 text-center text-xs text-zinc-600">
        KARHUTLA WATCH · Proyek RPL 2026, Sistem Informasi Universitas Hasanuddin · Cakupan: Sulawesi Selatan.
        Prototipe akademik, bukan pengganti layanan resmi instansi kebencanaan.
      </footer>
    </div>
  );
}
