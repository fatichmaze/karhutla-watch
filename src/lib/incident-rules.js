import { PUBLISHABLE_STATUSES } from '@/lib/validators';

// Perubahan status yang diizinkan: status sekarang -> daftar status tujuan.
export const TRANSITION_RULES = {
  Dilaporkan: ['Diverifikasi', 'Ditolak'],
  Diverifikasi: ['Dalam Penanganan', 'Selesai', 'Dilaporkan', 'Ditolak'],
  'Dalam Penanganan': ['Selesai'],
  Selesai: [],
  Ditolak: ['Dilaporkan'],
};

// Status tujuan yang mewajibkan catatan (alasan penolakan / pengembalian).
export function requiresNote(newStatus) {
  return newStatus === 'Ditolak' || newStatus === 'Dilaporkan';
}

// Status tujuan yang otomatis mencabut publikasi.
export function forcesUnpublish(newStatus) {
  return newStatus === 'Ditolak' || newStatus === 'Dilaporkan';
}

export function isPublishableStatus(status) {
  return PUBLISHABLE_STATUSES.includes(status);
}
