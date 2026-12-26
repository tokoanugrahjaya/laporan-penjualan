import { PUSAT, statusDana, type Hitung } from './rumus.ts';

const KODE: Record<string, string> = { bandung: 'BDG', cikoneng: 'CKN', tasikmalaya: 'TSM' };
/** Nomor tetap: memakai id baris, jadi tidak berubah walau baris lain disisipkan atau dihapus. */
export const nomorKuitansi = (sheet: string, b: { id: string; tanggal: string | null }) =>
  `AJ-${KODE[sheet] ?? 'XXX'}-${(b.tanggal ?? '').slice(2).replace(/-/g, '') || '000000'}-${b.id.slice(0, 6).toUpperCase()}`;
export const namaToko = (sheet: string, nama: string) => `${sheet === PUSAT ? 'Toko Pusat' : 'Cabang'} ${nama}`;
export const bisaKuitansi = (b: Hitung) => b.terisi && !!b.nama && (b.jual !== null || !!(b.cash || b.transfer || b.giro));
/** Lunas hanya bila tidak ada sisa, tidak ada hutang lama yang belum diisi, dan semua dana sudah disetujui pusat. */
export function lunas(sheet: string, b: Hitung) {
  const tertahan = (['transfer', 'giro'] as const).some((j) => { const d = statusDana(sheet, b, j); return d && d.s !== 'setuju'; });
  return b.jual !== null && (b.total ?? 0) <= 0 && !(b.sisa_lama === null && (b.utang?.sisa ?? 0) > 0) && !tertahan;
}

const S = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
export function terbilang(x: number): string {
  let n = Math.round(Math.abs(x));
  if (n === 0) return 'nol rupiah';
  const t = (n: number): string => n < 12 ? S[n] : n < 20 ? `${S[n - 10]} belas` : n < 100 ? `${S[Math.floor(n / 10)]} puluh ${S[n % 10]}`
    : n < 200 ? `seratus ${t(n - 100)}` : n < 1000 ? `${S[Math.floor(n / 100)]} ratus ${t(n % 100)}` : n < 2000 ? `seribu ${t(n - 1000)}`
    : n < 1e6 ? `${t(Math.floor(n / 1e3))} ribu ${t(n % 1e3)}` : n < 1e9 ? `${t(Math.floor(n / 1e6))} juta ${t(n % 1e6)}`
    : n < 1e12 ? `${t(Math.floor(n / 1e9))} miliar ${t(n % 1e9)}` : `${t(Math.floor(n / 1e12))} triliun ${t(n % 1e12)}`;
  return `${x < 0 ? 'minus ' : ''}${t(n)} rupiah`.replace(/\s+/g, ' ').trim();
}
