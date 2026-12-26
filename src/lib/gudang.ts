// Penyimpanan di sisi pengguna: perubahan langsung tampil, ditulis ke antrean di perangkat,
// lalu dikirim ke server. Setiap kiriman punya id tetap sehingga aman dikirim ulang.
import { FIELDS, hariIni, hitung, terisi, type Baris, type Field, type Hitung, type Nilai, type SheetId } from './rumus';

export interface Op { baris: string; pos?: number; hapus?: boolean; isi?: Partial<Record<Field, Nilai>> }
interface Kiriman { id: string; sheet: SheetId; ops: Op[] }
interface Antre { kunci: string; k: Kiriman; memori?: boolean }
export interface Pengguna { id: string; username: string; nama: string; peran: 'admin' | 'operator' | 'lihat'; sheets: SheetId[] }
export type Status = 'tersimpan' | 'menyimpan' | 'offline' | 'sesi';
interface Isi {
  server: Map<string, Baris>; kini: Map<string, Baris>; rev: number; basis: string; modal: number | null;
  siap: boolean; data: Hitung[]; undo: { maju: Op[]; mundur: Op[] }[]; redo: { maju: Op[]; mundur: Op[] }[];
}

export class GalatApi extends Error { constructor(public status: number, m: string) { super(m); } }
/** status 0 = jaringan putus */
export async function minta<T = any>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, signal: AbortSignal.timeout(45_000), ...(init?.json !== undefined ? { method: init.method ?? 'POST', body: JSON.stringify(init.json), headers: { 'Content-Type': 'application/json' } } : {}) });
  } catch { throw new GalatApi(0, 'Tidak ada koneksi internet.'); }
  const j = await r.json().catch(() => null);
  if (!r.ok || j === null) throw new GalatApi(r.ok ? 502 : r.status, j?.error ?? 'Server sedang bermasalah. Coba lagi.');
  return j;
}

// ---------- IndexedDB: salinan sheet terakhir agar tetap terbuka saat offline ----------
function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  return new Promise((ok) => {
    try {
      const o = indexedDB.open('anugrah-jaya', 1);
      o.onupgradeneeded = () => o.result.createObjectStore('salinan');
      o.onerror = () => ok(undefined);
      o.onsuccess = () => {
        const t = o.result.transaction('salinan', mode), r = fn(t.objectStore('salinan'));
        t.oncomplete = () => { ok(r.result as T); o.result.close(); };
        t.onerror = t.onabort = () => { ok(undefined); o.result.close(); };
      };
    } catch { ok(undefined); }
  });
}

const samaHitung = (a: Hitung, b: Hitung) => {
  for (const k in b) {
    const x = (a as any)[k], y = (b as any)[k];
    if (x === y) continue;
    if (k === 'utang' && x && y && x.sisa === y.sisa && x.tanggal === y.tanggal) continue;
    if (k === 'rev') continue;
    return false;
  }
  return true;
};

export class Gudang {
  versi = 0;
  status: Status = 'tersimpan';
  terakhir: Date | null = null;
  antre: Antre[] = [];
  isi = {} as Record<SheetId, Isi>;
  onPesan: (m: string) => void = () => {};
  private dengar = new Set<() => void>();
  private sibuk = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private salin: Partial<Record<SheetId, ReturnType<typeof setTimeout>>> = {};
  private jam = 0;
  private bebas: (() => void)[] = [];

  constructor(public p: Pengguna) {
    for (const s of p.sheets) this.isi[s] = { server: new Map(), kini: new Map(), rev: 0, basis: '', modal: null, siap: false, data: [], undo: [], redo: [] };
    this.bacaAntrean();
  }
  get awalan() { return `aj:k:${this.p.id}:`; }
  langganan = (f: () => void) => { this.dengar.add(f); return () => { this.dengar.delete(f); }; };
  ambilVersi = () => this.versi;
  private kabar() { this.versi++; this.dengar.forEach((f) => f()); }
  private setStatus(s: Status) { if (s !== this.status) { this.status = s; this.kabar(); } }

  mulai() {
    const online = () => this.kirim();
    const lihat = () => { if (document.visibilityState === 'visible') this.segarkan(); };
    addEventListener('online', online);
    document.addEventListener('visibilitychange', lihat);
    const t = setInterval(lihat, 15_000);
    this.bebas = [() => removeEventListener('online', online), () => document.removeEventListener('visibilitychange', lihat), () => clearInterval(t), () => clearTimeout(this.timer)];
    if (this.antre.length) this.kirim();
  }
  berhenti() { this.bebas.forEach((f) => f()); }

  // ---------- Antrean ----------
  private bacaAntrean() {
    const memori = this.antre.filter((a) => a.memori), kenal = new Map(this.antre.map((a) => [a.kunci, a]));
    const daftar: Antre[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const kunci = localStorage.key(i)!;
        if (!kunci.startsWith(this.awalan)) continue;
        try { daftar.push(kenal.get(kunci) ?? { kunci, k: JSON.parse(localStorage.getItem(kunci)!) }); } catch { /* rusak: lewati */ }
      }
    } catch { /* penyimpanan diblokir */ }
    this.antre = [...daftar, ...memori].sort((a, b) => (a.kunci < b.kunci ? -1 : 1));
  }
  private masukAntrean(sheet: SheetId, ops: Op[]) {
    this.jam = Math.max(Date.now(), this.jam + 1);
    const id = crypto.randomUUID();
    const a: Antre = { kunci: `${this.awalan}${this.jam}-${id}`, k: { id, sheet, ops } };
    try { localStorage.setItem(a.kunci, JSON.stringify(a.k)); }
    catch { a.memori = true; this.onPesan('Memori perangkat penuh. Jangan tutup halaman sampai muncul tanda Tersimpan.'); }
    this.antre.push(a);
  }
  private buang(a: Antre) {
    try { localStorage.removeItem(a.kunci); } catch { /* abaikan */ }
    this.antre = this.antre.filter((x) => x !== a);
  }

  // ---------- Perubahan lokal ----------
  private olah(b: Baris | undefined, o: Op, modal: number | null): Baris | undefined {
    if (!b) {
      if (o.pos === undefined) return undefined;
      b = { id: o.baris, pos: o.pos, hapus: false, dibuat: hariIni(), rev: 0 } as Baris;
      for (const f of FIELDS) (b as any)[f] = null;
    }
    const n = { ...b, ...o.isi } as Baris;
    if (o.pos !== undefined) n.pos = o.pos;
    if (o.hapus !== undefined) n.hapus = o.hapus;
    if (!terisi(b) && terisi(n) && n.md === null && !(o.isi && 'md' in o.isi)) n.md = modal;
    return n;
  }
  private hitungUlang(s: SheetId) {
    const x = this.isi[s];
    const lama = new Map(x.data.map((b) => [b.id, b]));
    const rows = [...x.kini.values()].filter((b) => !b.hapus).sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1));
    x.data = hitung(rows).map((b) => { const l = lama.get(b.id); return l && samaHitung(l, b) ? l : b; });
  }
  /** Tampilkan ulang baris: data server ditimpa perubahan yang belum terkirim. */
  private timpa(s: SheetId, ids?: Iterable<string>) {
    const x = this.isi[s], perBaris = new Map<string, Op[]>();
    for (const a of this.antre) if (a.k.sheet === s) for (const o of a.k.ops) { const l = perBaris.get(o.baris); if (l) l.push(o); else perBaris.set(o.baris, [o]); }
    if (!ids) x.kini = new Map();
    for (const id of ids ?? new Set([...x.server.keys(), ...perBaris.keys()])) {
      let b = x.server.get(id);
      for (const o of perBaris.get(id) ?? []) b = this.olah(b, o, x.modal);
      if (b) x.kini.set(id, b); else x.kini.delete(id);
    }
    this.hitungUlang(s);
  }
  private terapkan(s: SheetId, ops: Op[]) {
    const x = this.isi[s];
    for (const o of ops) { const b = this.olah(x.kini.get(o.baris), o, x.modal); if (b) x.kini.set(o.baris, b); }
    for (let i = 0; i < ops.length; i += 500) this.masukAntrean(s, ops.slice(i, i + 500));
    this.hitungUlang(s);
    if (this.status === 'tersimpan') this.status = 'menyimpan';
    this.kabar();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.kirim(), 350);
  }
  ubah(s: SheetId, maju: Op[], mundur: Op[]) {
    if (!maju.length) return;
    const x = this.isi[s];
    x.undo.push({ maju, mundur });
    if (x.undo.length > 200) x.undo.shift();
    x.redo = [];
    this.terapkan(s, maju);
  }
  undo(s: SheetId) { const x = this.isi[s], l = x.undo.pop(); if (l) { x.redo.push(l); this.terapkan(s, l.mundur); } return !!l; }
  redo(s: SheetId) { const x = this.isi[s], l = x.redo.pop(); if (l) { x.undo.push(l); this.terapkan(s, l.maju); } return !!l; }

  // ---------- Server ----------
  async buka(s: SheetId) {
    const x = this.isi[s];
    if (!x.siap) {
      const c = await idb<{ rows: Baris[]; rev: number; basis: string; modal: number | null }>('readonly', (o) => o.get(`${this.p.id}:${s}`));
      if (c && !x.siap) {
        x.server = new Map(c.rows.map((b) => [b.id, b])); x.rev = c.rev; x.basis = c.basis; x.modal = c.modal; x.siap = true;
        this.timpa(s); this.kabar();
      }
    }
    await this.tarik(s);
  }
  async tarik(s: SheetId) {
    const x = this.isi[s];
    let r: { rev: number; basis: string; modal: number | null; lengkap: boolean; baris: Baris[] };
    try { r = await minta(`/api/sheet/${s}?sejak=${x.rev}&basis=${x.basis}`); }
    catch (e) { this.gagal(e); throw e; }
    if (this.status === 'offline' && !this.antre.length) this.status = 'tersimpan';
    if (r.lengkap) {
      if (r.basis === x.basis && r.rev < x.rev) return;
      x.server = new Map(r.baris.map((b) => [b.id, b]));
      Object.assign(x, { rev: r.rev, basis: r.basis, modal: r.modal, siap: true });
      this.timpa(s);
    } else {
      const baru = r.baris.filter((b) => b.rev > (x.server.get(b.id)?.rev ?? 0));
      const modalSama = x.modal === r.modal;
      x.rev = Math.max(x.rev, r.rev); x.modal = r.modal;
      if (!baru.length && modalSama) { this.kabar(); return; }
      baru.forEach((b) => x.server.set(b.id, b));
      this.timpa(s, baru.map((b) => b.id));
    }
    this.kabar();
    clearTimeout(this.salin[s]);
    this.salin[s] = setTimeout(() => {
      idb('readwrite', (o) => o.put({ rows: [...x.server.values()].filter((b) => !b.hapus), rev: x.rev, basis: x.basis, modal: x.modal }, `${this.p.id}:${s}`));
    }, 800);
  }
  segarkan() {
    if (this.antre.length) { this.kirim(); return; }
    for (const s of this.p.sheets) if (this.isi[s].siap) this.tarik(s).catch(() => {});
  }
  private gagal(e: unknown) {
    if (e instanceof GalatApi && e.status === 401) this.setStatus('sesi');
    else if (this.status !== 'sesi') this.setStatus('offline');
  }

  /** Kirim antrean. Hanya satu tab yang mengirim pada satu waktu. */
  async kirim(): Promise<void> {
    if (this.sibuk) return;
    this.sibuk = true;
    clearTimeout(this.timer);
    try {
      if (navigator.locks) await navigator.locks.request(`aj-kirim-${this.p.id}`, () => this.habiskan());
      else await this.habiskan();
    } catch (e) {
      this.gagal(e);
      if (this.status !== 'sesi') this.timer = setTimeout(() => this.kirim(), 4000);
    } finally { this.sibuk = false; }
    if (this.antre.length && this.status === 'menyimpan') this.timer = setTimeout(() => this.kirim(), 50);
  }
  private async habiskan() {
    for (;;) {
      const sebelum = this.antre;
      this.bacaAntrean();
      const hilang = sebelum.filter((a) => !this.antre.includes(a)); // sudah dikirim tab lain
      for (const s of new Set(hilang.map((a) => a.k.sheet))) { await this.tarik(s); this.timpa(s); }
      if (!this.antre.length) {
        this.status = 'tersimpan';
        if (sebelum.length) this.terakhir = new Date();
        this.kabar();
        return;
      }
      if (this.status !== 'offline') this.setStatus('menyimpan');
      const kloter: Antre[] = [];
      let besar = 0;
      for (const a of this.antre) {
        besar += a.k.ops.length;
        if (kloter.length && (besar > 4000 || kloter.length >= 200)) break;
        kloter.push(a);
      }
      const { hasil } = await minta<{ hasil: { id: string; ok: boolean; error?: string; catatan?: string }[] }>('/api/simpan', { json: { kiriman: kloter.map((a) => a.k) } });
      const jawab = new Map(hasil.map((h) => [h.id, h]));
      const beres = kloter.filter((a) => jawab.has(a.k.id) && this.p.sheets.includes(a.k.sheet));
      const asing = kloter.filter((a) => !this.p.sheets.includes(a.k.sheet)); // akses sudah dicabut
      // Ambil hasil dari server dulu, baru lepas dari antrean, supaya tampilan tidak berkedip.
      for (const s of new Set(beres.map((a) => a.k.sheet))) await this.tarik(s).catch((e) => { if (e?.status !== 403) throw e; });
      for (const a of [...beres, ...asing]) this.buang(a);
      for (const s of new Set(beres.map((a) => a.k.sheet))) this.timpa(s, new Set(beres.filter((a) => a.k.sheet === s).flatMap((a) => a.k.ops.map((o) => o.baris))));
      const tolak = hasil.find((h) => !h.ok);
      if (tolak) this.onPesan(`Sebagian perubahan ditolak: ${tolak.error}`);
      const catatan = hasil.find((h) => h.catatan)?.catatan;
      if (catatan) this.onPesan(catatan);
      this.terakhir = new Date();
      this.kabar();
    }
  }

  async bersihkan() { for (const s of this.p.sheets) await idb('readwrite', (o) => o.delete(`${this.p.id}:${s}`)); }
}
