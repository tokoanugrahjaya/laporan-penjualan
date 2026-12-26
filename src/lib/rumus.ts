// Mesin rumus ANUGRAH JAYA. Dipakai bersama oleh grid, dashboard, dan laporan
// sehingga angka di semua tempat selalu berasal dari perhitungan yang sama.

export const SHEETS = [
  { id: 'bandung', nama: 'Bandung' },
  { id: 'cikoneng', nama: 'Cikoneng' },
  { id: 'tasikmalaya', nama: 'Tasikmalaya' },
] as const;
export type SheetId = (typeof SHEETS)[number]['id'];
export const isSheet = (s: unknown): s is SheetId => SHEETS.some((x) => x.id === s);
export const namaSheet = (s: string) => SHEETS.find((x) => x.id === s)?.nama ?? s;

/** Kolom yang benar-benar disimpan. Kolom lain selalu dihitung. */
export const FIELD_ANGKA = ['md', 'stok_awal', 'isi', 'jrg', 'harga', 'cash', 'transfer', 'giro', 'sisa_lama'] as const;
export const FIELDS = ['tanggal', 'nama', ...FIELD_ANGKA] as const;
export type Field = (typeof FIELDS)[number];
export type Nilai = string | number | null;

export interface Baris {
  id: string;
  pos: number;
  md: number | null;
  tanggal: string | null; // YYYY-MM-DD
  nama: string | null;
  stok_awal: number | null; // null = otomatis dari Stok Akhir baris sebelumnya
  isi: number | null;
  jrg: number | null;
  harga: number | null;
  cash: number | null;
  transfer: number | null;
  giro: number | null;
  sisa_lama: number | null;
  // Persetujuan dana masuk. Berlaku hanya untuk nominal yang dicek (*_nilai), jadi gugur bila nominal diubah.
  tf_nilai?: number | null; tf_status?: 'setuju' | 'tolak' | null; tf_oleh?: string | null; tf_waktu?: string | null; tf_catatan?: string | null;
  gr_nilai?: number | null; gr_status?: 'setuju' | 'tolak' | null; gr_oleh?: string | null; gr_waktu?: string | null; gr_catatan?: string | null;
  hapus: boolean;
  dibuat: string; // YYYY-MM-DD (WIB)
  rev: number;
}

export interface Hitung extends Baris {
  terisi: boolean;
  hari: string | null;
  no: number | null;
  fee: number | null;
  ttl_fee: number | null;
  kg: number | null;
  h: number | null; // Stok Awal yang berlaku
  h_auto: number | null; // Stok Awal bila otomatis
  l: number | null;
  jual: number | null;
  sisa: number | null;
  total: number | null;
  utang: { sisa: number; tanggal: string | null } | null; // Total Sisa pada nota pelanggan sebelumnya
}

export type Jenis = 'rp' | 'angka' | 'desimal' | 'teks' | 'tanggal';
export interface Kolom {
  huruf: string;
  judul: string;
  key: keyof Hitung;
  field?: Field; // ada = bisa diisi
  jenis: Jenis;
  lebar: number;
  rumus?: (n: number) => string;
  ket?: string;
}

export const KOLOM: Kolom[] = [
  { huruf: 'A', judul: 'Md', key: 'md', field: 'md', jenis: 'rp', lebar: 88, ket: 'Modal per Kg (diatur admin)' },
  { huruf: 'B', judul: 'Fee', key: 'fee', jenis: 'rp', lebar: 82, rumus: (n) => `=M${n}-A${n}` },
  { huruf: 'C', judul: 'TTL Fee', key: 'ttl_fee', jenis: 'rp', lebar: 108, rumus: (n) => `=B${n}*K${n}` },
  { huruf: 'D', judul: 'Hari', key: 'hari', jenis: 'teks', lebar: 62, rumus: (n) => `=HARI(E${n})` },
  { huruf: 'E', judul: 'Tanggal', key: 'tanggal', field: 'tanggal', jenis: 'tanggal', lebar: 90 },
  { huruf: 'F', judul: 'No', key: 'no', jenis: 'angka', lebar: 40, ket: 'Nomor urut otomatis, mulai dari 1 setiap tanggal' },
  { huruf: 'G', judul: 'Nama', key: 'nama', field: 'nama', jenis: 'teks', lebar: 168 },
  { huruf: 'H', judul: 'Stok Awal', key: 'h', field: 'stok_awal', jenis: 'desimal', lebar: 88, rumus: (n) => `=L${n - 1}` },
  { huruf: 'I', judul: 'Isi/', key: 'isi', field: 'isi', jenis: 'desimal', lebar: 56 },
  { huruf: 'J', judul: 'Jrg', key: 'jrg', field: 'jrg', jenis: 'angka', lebar: 56 },
  { huruf: 'K', judul: 'Kg', key: 'kg', jenis: 'desimal', lebar: 78, rumus: (n) => `=I${n}*J${n}` },
  { huruf: 'L', judul: 'Stok Akhir', key: 'l', jenis: 'desimal', lebar: 92, rumus: (n) => `=H${n}-K${n}` },
  { huruf: 'M', judul: 'Harga', key: 'harga', field: 'harga', jenis: 'rp', lebar: 88 },
  { huruf: 'N', judul: 'Harga Jual', key: 'jual', jenis: 'rp', lebar: 118, rumus: (n) => `=K${n}*M${n}` },
  { huruf: 'O', judul: 'Bayar/Cash', key: 'cash', field: 'cash', jenis: 'rp', lebar: 118 },
  { huruf: 'P', judul: 'Transfert', key: 'transfer', field: 'transfer', jenis: 'rp', lebar: 118 },
  { huruf: 'Q', judul: 'Cek/Giro', key: 'giro', field: 'giro', jenis: 'rp', lebar: 118 },
  { huruf: 'R', judul: 'Sisa Sekarang', key: 'sisa', jenis: 'rp', lebar: 122, rumus: (n) => `=N${n}-O${n}-P${n}-Q${n}` },
  { huruf: 'S', judul: 'Sisa Nota Lama', key: 'sisa_lama', field: 'sisa_lama', jenis: 'rp', lebar: 126 },
  { huruf: 'T', judul: 'Total Sisa', key: 'total', jenis: 'rp', lebar: 122, rumus: (n) => `=R${n}+S${n}` },
];

/** Baris data pertama ada di nomor 4 (1-2 kop, 3 judul kolom), sama seperti buku Excel. */
export const BARIS_AWAL = 4;

const bulat = (x: number) => Math.round((x + Number.EPSILON) * 1e4) / 1e4;
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const hariDari = (iso: string | null) => (iso ? HARI[new Date(iso + 'T00:00:00Z').getUTCDay()] : null);
export const hariIni = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
export const kunciNama = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Baris dianggap transaksi bila ada isian selain Md dan Tanggal. */
export const terisi = (b: Partial<Baris>) =>
  !!b.nama || FIELD_ANGKA.some((f) => f !== 'md' && b[f] !== null && b[f] !== undefined);

/** Hitung seluruh sheet. `baris` harus sudah urut posisi dan tanpa baris terhapus. */
export function hitung(baris: Baris[]): Hitung[] {
  const nomor = new Map<string, number>();
  const utang = new Map<string, { sisa: number; tanggal: string | null }>();
  let stok: number | null = null;
  return baris.map((b) => {
    const ada = terisi(b);
    const kosong = { fee: null, ttl_fee: null, kg: null, h: null, l: null, jual: null, sisa: null, total: null, no: null, utang: null };
    const hari = hariDari(b.tanggal);
    if (!ada) return { ...b, ...kosong, terisi: false, hari, h_auto: stok };

    const tgl = b.tanggal ?? '';
    const no = (nomor.get(tgl) ?? 0) + 1;
    nomor.set(tgl, no);

    const kg = b.isi !== null && b.jrg !== null ? bulat(b.isi * b.jrg) : null;
    const h_auto = stok;
    const h = b.stok_awal ?? h_auto;
    const l = h === null ? null : bulat(h - (kg ?? 0));
    if (l !== null) stok = l;
    const fee = b.harga !== null && b.md !== null ? bulat(b.harga - b.md) : null;
    const ttl_fee = fee !== null && kg !== null ? bulat(fee * kg) : null;
    const jual = kg !== null && b.harga !== null ? bulat(kg * b.harga) : null;
    const adaBayar = b.cash !== null || b.transfer !== null || b.giro !== null;
    const sisa = jual !== null || adaBayar ? bulat((jual ?? 0) - (b.cash ?? 0) - (b.transfer ?? 0) - (b.giro ?? 0)) : null;
    const total = sisa !== null || b.sisa_lama !== null ? bulat((sisa ?? 0) + (b.sisa_lama ?? 0)) : null;

    let lama = null;
    if (b.nama) {
      const k = kunciNama(b.nama);
      lama = utang.get(k) ?? null;
      // Sisa Nota Lama kosong = belum diisi, jadi hutang sebelumnya tetap diperhitungkan.
      // Isi 0 bila hutang lama sudah lunas.
      utang.set(k, { sisa: bulat((b.sisa_lama ?? lama?.sisa ?? 0) + (sisa ?? 0)), tanggal: b.tanggal });
    }
    return { ...b, terisi: true, hari, no, fee, ttl_fee, kg, h, h_auto, l, jual, sisa, total, utang: lama };
  });
}

/** Rekening dipegang pusat, jadi transfer dan cek/giro cabang harus disetujui admin pusat. */
export const PUSAT: SheetId = 'bandung';
export type JenisDana = 'transfer' | 'giro';
export const NAMA_DANA: Record<JenisDana, string> = { transfer: 'Transfert', giro: 'Cek/Giro' };
export interface StatusDana { s: 'menunggu' | 'setuju' | 'tolak'; oleh: string | null; waktu: string | null; catatan: string | null }
export const KOLOM_DANA = ['nilai', 'status', 'oleh', 'waktu', 'catatan'].flatMap((k) => ['tf_' + k, 'gr_' + k]);
export function statusDana(sheet: string, b: Partial<Baris>, jenis: JenisDana): StatusDana | null {
  if (sheet === PUSAT || !b[jenis]) return null;
  const a = jenis === 'transfer' ? 'tf' : 'gr';
  const s = b[`${a}_status`];
  if (!s || b[`${a}_nilai`] !== b[jenis]) return { s: 'menunggu', oleh: null, waktu: null, catatan: null };
  return { s, oleh: b[`${a}_oleh`] ?? null, waktu: b[`${a}_waktu`] ?? null, catatan: b[`${a}_catatan`] ?? null };
}
export const danaDisetujui = (sheet: string, b: Partial<Baris>) => statusDana(sheet, b, 'transfer')?.s === 'setuju' || statusDana(sheet, b, 'giro')?.s === 'setuju';

export interface Rekap {
  transaksi: number; jual: number; kg: number; cash: number; transfer: number; giro: number;
  piutang: number; fee: number; stok: number | null;
  tunggu: number; // transfer + cek/giro cabang yang belum disetujui pusat (termasuk yang ditolak)
}
export interface Piutang { sheet: string; nama: string; sisa: number; tanggal: string | null }

export const dalamRentang = (t: string | null, dari?: string | null, sampai?: string | null) =>
  (!dari && !sampai) || (!!t && (!dari || t >= dari) && (!sampai || t <= sampai));

/** Omzet dijumlah dalam rentang; piutang dan stok adalah posisi pada akhir rentang. */
export function rekap(sheet: string, data: Hitung[], dari?: string | null, sampai?: string | null) {
  const r: Rekap = { transaksi: 0, jual: 0, kg: 0, cash: 0, transfer: 0, giro: 0, piutang: 0, fee: 0, stok: null, tunggu: 0 };
  const p = new Map<string, Piutang>();
  for (const b of data) {
    if (!b.terisi) continue;
    if (dalamRentang(b.tanggal, null, sampai)) {
      if (b.l !== null) r.stok = b.l;
      const k = b.nama ? kunciNama(b.nama) : b.id;
      const sebelum = p.get(k)?.sisa ?? 0;
      p.set(k, { sheet, nama: b.nama ?? '(tanpa nama)', tanggal: b.tanggal, sisa: bulat((b.sisa_lama ?? sebelum) + (b.sisa ?? 0)) });
    }
    if (!dalamRentang(b.tanggal, dari, sampai)) continue;
    r.transaksi++;
    r.jual += b.jual ?? 0; r.kg += b.kg ?? 0; r.fee += b.ttl_fee ?? 0;
    r.cash += b.cash ?? 0; r.transfer += b.transfer ?? 0; r.giro += b.giro ?? 0;
    for (const j of ['transfer', 'giro'] as const) { const d = statusDana(sheet, b, j); if (d && d.s !== 'setuju') r.tunggu += b[j] ?? 0; }
  }
  for (const k of ['jual', 'kg', 'fee', 'cash', 'transfer', 'giro', 'tunggu'] as const) r[k] = bulat(r[k]);
  const piutang = [...p.values()].filter((x) => x.sisa !== 0).sort((a, b) => b.sisa - a.sisa);
  r.piutang = bulat(piutang.reduce((s, x) => s + x.sisa, 0));
  return { rekap: r, piutang };
}

export function gabung(semua: Rekap[]): Rekap {
  const g: Rekap = { transaksi: 0, jual: 0, kg: 0, cash: 0, transfer: 0, giro: 0, piutang: 0, fee: 0, stok: null, tunggu: 0 };
  for (const r of semua) {
    for (const k of ['transaksi', 'jual', 'kg', 'cash', 'transfer', 'giro', 'piutang', 'fee', 'tunggu'] as const) g[k] = bulat(g[k] + r[k]);
    if (r.stok !== null) g.stok = bulat((g.stok ?? 0) + r.stok);
  }
  return g;
}

export interface Harian { tanggal: string; sheet: string; transaksi: number; kg: number; jual: number; cash: number; transfer: number; giro: number; sisa: number; fee: number }

/** Kolom yang wajar dijumlahkan. S dan T tidak dijumlah karena hutang lama bisa muncul di beberapa nota. */
export const KOLOM_JUMLAH: (keyof Hitung)[] = ['ttl_fee', 'kg', 'jual', 'cash', 'transfer', 'giro', 'sisa'];
export const jumlahKolom = (b: Hitung[], key: keyof Hitung) => bulat(b.reduce((s, x) => s + (Number(x[key]) || 0), 0));

/** Susun laporan beberapa sheet untuk rentang tanggal. Dipakai dashboard, cetak, Excel, dan PDF. */
export function susun(sumber: { id: string; data: Hitung[] }[], dari: string | null, sampai: string | null) {
  const harian = new Map<string, Harian>();
  const bagian = sumber.map(({ id, data }) => {
    const penuh = data.filter((b) => b.terisi);
    const baris: Hitung[] = [];
    const nyambung = new Set<string>(); // Stok Awal mengikuti baris tepat di atasnya dalam laporan
    let akhir = -2;
    penuh.forEach((b, i) => {
      if (!dalamRentang(b.tanggal, dari, sampai)) return;
      if (akhir === i - 1 && b.stok_awal === null && penuh[i - 1].l !== null) nyambung.add(b.id);
      akhir = i;
      baris.push(b);
      if (!b.tanggal) return;
      const h = harian.get(b.tanggal + id) ?? { tanggal: b.tanggal, sheet: id, transaksi: 0, kg: 0, jual: 0, cash: 0, transfer: 0, giro: 0, sisa: 0, fee: 0 };
      h.transaksi++;
      h.kg = bulat(h.kg + (b.kg ?? 0)); h.jual = bulat(h.jual + (b.jual ?? 0)); h.cash = bulat(h.cash + (b.cash ?? 0));
      h.transfer = bulat(h.transfer + (b.transfer ?? 0)); h.giro = bulat(h.giro + (b.giro ?? 0));
      h.sisa = bulat(h.sisa + (b.sisa ?? 0)); h.fee = bulat(h.fee + (b.ttl_fee ?? 0));
      harian.set(b.tanggal + id, h);
    });
    return { sheet: id, nama: namaSheet(id), baris, nyambung, ...rekap(id, penuh, dari, sampai) };
  });
  return {
    bagian,
    total: gabung(bagian.map((b) => b.rekap)),
    harian: [...harian.values()].sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.sheet.localeCompare(b.sheet)),
    piutang: bagian.flatMap((b) => b.piutang).sort((a, b) => b.sisa - a.sisa),
    periode: !dari && !sampai ? 'Semua tanggal' : dari === sampai ? tgl(dari) : `${dari ? tgl(dari) : 'Awal'} s/d ${sampai ? tgl(sampai) : 'sekarang'}`,
  };
}

export const LABEL_REKAP: { key: keyof Rekap; label: string; jenis: Jenis }[] = [
  { key: 'jual', label: 'Total penjualan', jenis: 'rp' },
  { key: 'kg', label: 'Total Kg terjual', jenis: 'desimal' },
  { key: 'cash', label: 'Pembayaran tunai', jenis: 'rp' },
  { key: 'transfer', label: 'Total transfer', jenis: 'rp' },
  { key: 'giro', label: 'Total cek/giro', jenis: 'rp' },
  { key: 'piutang', label: 'Total piutang', jenis: 'rp' },
  { key: 'fee', label: 'Total fee', jenis: 'rp' },
  { key: 'stok', label: 'Stok akhir (Kg)', jenis: 'desimal' },
  { key: 'tunggu', label: 'Transfer/giro belum disetujui', jenis: 'rp' },
];

// ---------- Format ----------
const fmt0 = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const fmt1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
export const tgl = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
/** Angka tanpa awalan Rp; nol pada kolom uang ditulis "-" seperti di Excel. */
export function angka(v: Nilai, jenis: Jenis): string {
  if (v === null || v === undefined || v === '') return '';
  if (jenis === 'tanggal') return tgl(String(v));
  if (typeof v !== 'number') return String(v);
  if (jenis === 'rp') return v === 0 ? '-' : fmt0.format(v);
  return jenis === 'desimal' ? fmt1.format(v) : fmt0.format(v);
}
export function format(v: Nilai, jenis: Jenis): string {
  const s = angka(v, jenis);
  return jenis === 'rp' && s !== '' ? `Rp ${s}` : s;
}
/** Teks saat sel diedit atau disalin: angka polos dengan koma desimal. */
export function mentah(v: Nilai, jenis: Jenis): string {
  if (v === null || v === undefined) return '';
  if (jenis === 'tanggal') return tgl(String(v));
  return typeof v === 'number' ? String(v).replace('.', ',') : String(v);
}

// ---------- Baca isian ----------
/** undefined = tidak bisa dibaca. Menerima 17.753, 17,753, Rp 10,290,000, 15.0, 15,5, "-", (500). */
export function bacaAngka(teks: string): number | null | undefined {
  let s = teks.replace(/rp\.?/gi, '').replace(/[\s\u00a0']/g, '');
  if (s === '') return teks.trim() === '' ? null : undefined;
  if (/^[-–—]+$/.test(s)) return 0;
  if (s.startsWith('=')) return hitungEkspresi(s.slice(1));
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/^[-+]/.test(s)) { if (s[0] === '-') neg = !neg; s = s.slice(1); }
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return undefined;
  const titik = s.split('.').length - 1, koma = s.split(',').length - 1;
  let des = ''; // tanda desimal
  if (titik && koma) des = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
  else if (titik + koma === 1) {
    const [a, b] = s.split(/[.,]/);
    if (!(b.length === 3 && a.length >= 1 && a.length <= 3 && a !== '0')) des = titik ? '.' : ',';
  }
  if (des && s.split(des).length > 2) return undefined;
  const [utuh, pecah = ''] = des ? s.split(des) : [s];
  if (/[.,]/.test(utuh) && !/^\d{1,3}([.,]\d{3})+$/.test(utuh)) return undefined;
  if (/[.,]/.test(pecah)) return undefined;
  const n = Number(utuh.replace(/[.,]/g, '') + (pecah ? '.' + pecah : ''));
  if (!Number.isFinite(n) || Math.abs(n) >= 1e13) return undefined;
  return bulat(neg ? -n : n);
}

/** Hitungan sederhana di dalam sel, misalnya =35*15 atau =2.000.000+500.000 */
function hitungEkspresi(s: string): number | undefined {
  const t = s.match(/[\d.,]+|[-+*/()]/g);
  if (!t || t.join('') !== s) return undefined;
  let i = 0;
  const faktor = (): number => {
    const x = t[i++];
    if (x === '-') return -faktor();
    if (x === '(') { const v = tambah(); if (t[i++] !== ')') throw 0; return v; }
    const v = x === undefined ? undefined : bacaAngka(x);
    if (typeof v !== 'number') throw 0;
    return v;
  };
  const kali = (): number => { let v = faktor(); while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * faktor() : v / faktor(); return v; };
  const tambah = (): number => { let v = kali(); while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + kali() : v - kali(); return v; };
  try {
    const v = tambah();
    return i === t.length && Number.isFinite(v) && Math.abs(v) < 1e13 ? bulat(v) : undefined;
  } catch { return undefined; }
}

export function tanggalSah(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = new Date(iso + 'T00:00:00Z');
  return !isNaN(+d) && d.toISOString().slice(0, 10) === iso && iso >= '2000-01-01' && iso < '2100-01-01';
}
/** DD/MM/YYYY, D/M/YY, DD-MM-YYYY, DD/MM (tahun berjalan), atau YYYY-MM-DD. */
export function bacaTanggal(teks: string): string | null | undefined {
  const s = teks.trim();
  if (!s) return null;
  let y: string, m: string, d: string;
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) [, y, m, d] = iso;
  else {
    const x = s.match(/^(\d{1,2})[/.\- ](\d{1,2})(?:[/.\- ](\d{2}|\d{4}))?$/);
    if (!x) return undefined;
    [, d, m, y] = x;
    y = y ? (y.length === 2 ? '20' + y : y) : hariIni().slice(0, 4);
  }
  const hasil = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return tanggalSah(hasil) ? hasil : undefined;
}
export function baca(teks: string, k: Kolom): Nilai | undefined {
  if (k.jenis === 'tanggal') return bacaTanggal(teks);
  if (k.jenis === 'teks') return teks.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 200) || null;
  return bacaAngka(teks);
}
