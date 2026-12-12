import { ApiError } from '@/api/client'

/**
 * Indonesian text for failures. The admin never renders `err.message` or a raw
 * server string: server messages can be English (framework errors, D1), so
 * everything shown comes from this file or from the shared zod schemas, which
 * are written in Indonesian.
 */
export type ErrorContext = 'load' | 'save' | 'delete' | 'reorder' | 'upload'

export const GENERIC_FIELD_ERROR = 'Isian tidak valid'

/** Words of zod's default English messages ("Invalid input: expected string..."). */
const ENGLISH = /\b(invalid|expected|received|must|required|too|unrecognized|string|number|input|least|greater|less|than|error|failed|forbidden)\b/i

/** A per-field message that is safe to show: Indonesian as is, anything English replaced. */
export function fieldMessage(message: string): string {
  return ENGLISH.test(message) ? GENERIC_FIELD_ERROR : message
}

const UPLOAD_REASONS: Record<string, string> = {
  empty: 'Berkas kosong (0 byte).',
  too_large: 'Ukuran berkas melebihi 10 MB.',
  type_not_allowed: 'Jenis berkas tidak didukung. Gunakan gambar JPEG, PNG, atau WebP (SVG tidak diterima).',
  content_mismatch: 'Isi berkas tidak sesuai dengan jenisnya. Gunakan berkas gambar asli.',
  single_file_only: 'Unggah satu gambar saja pada satu waktu.',
  required: 'Pilih berkas gambar terlebih dahulu.',
}

export function uploadReasonText(reason: string | undefined): string {
  return (reason && UPLOAD_REASONS[reason]) || 'Berkas ditolak oleh server. Coba gambar lain.'
}

function waitText(seconds: number | undefined): string {
  if (!seconds) return 'beberapa saat lagi'
  return seconds >= 120 ? `${Math.ceil(seconds / 60)} menit lagi` : `${seconds} detik lagi`
}

export function describeError(err: unknown, context: ErrorContext): string {
  if (!(err instanceof ApiError)) return 'Terjadi kesalahan tak terduga. Coba lagi.'
  switch (err.status) {
    case 0:
      return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
    case 401:
      return 'Sesi berakhir. Masuk lagi untuk melanjutkan.'
    case 403:
      return 'Permintaan ditolak. Muat ulang halaman lalu coba lagi.'
    case 404:
      return context === 'delete'
        ? 'Item sudah tidak ada (mungkin sudah dihapus oleh admin lain). Daftar dimuat ulang.'
        : 'Data tidak ditemukan. Mungkin sudah dihapus.'
    case 409:
      return context === 'delete'
        ? 'Item tidak dapat dihapus karena sedang dipakai atau datanya sudah berubah. Muat ulang daftar lalu coba lagi.'
        : 'Data sudah berubah atau sedang dipakai. Muat ulang halaman lalu coba lagi.'
    case 413:
      return context === 'upload'
        ? 'Ukuran berkas terlalu besar (maksimal 10 MB).'
        : 'Isi terlalu besar untuk disimpan. Kurangi teks lalu coba lagi.'
    case 415:
      return 'Format permintaan tidak didukung. Muat ulang halaman lalu coba lagi.'
    case 422:
      if (context === 'upload') return uploadReasonText(err.fields?.file)
      if (context === 'reorder') return 'Daftar urutan sudah berubah di tempat lain. Daftar dimuat ulang, silakan atur urutan lagi.'
      return 'Periksa kembali isian yang ditandai.'
    case 429:
      return `Terlalu banyak permintaan. Coba lagi ${waitText(err.retryAfter)}.`
    default:
      if (err.status >= 500) return 'Server sedang bermasalah. Coba lagi beberapa saat lagi.'
      return 'Permintaan gagal. Coba lagi.'
  }
}
