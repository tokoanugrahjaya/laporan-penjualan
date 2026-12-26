'use client';
import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { ArrowDownAZ, ArrowRight, ArrowUpAZ, Check, ChevronDown, Filter, Printer, Trash2, X } from 'lucide-react';
import { angka, baca, BARIS_AWAL, dalamRentang, FIELD_ANGKA, format, hariIni, hitung, KOLOM, kunciNama, mentah, danaDisetujui, namaSheet, statusDana, terisi, tgl, type Baris, type Field, type Hitung, type Nilai, type SheetId } from '@/lib/rumus';
import type { Gudang, Op } from '@/lib/gudang';
import { ketDana } from './Persetujuan';
import { bisaKuitansi, nomorKuitansi } from '@/lib/kuitansi';
import { Kalender, Tanggal } from './Tanggal';
import { PanelKuitansi } from './Kuitansi';
import { Dialog } from './Ui';

const T_HURUF = 24, T_KOP = 58, T_JUDUL = 30, LANGKAH = 1024;
const W_AKSI = 84;
/** Kolom yang perlu diisi pengguna. Md dan Stok Awal terisi sendiri, walau tetap bisa diketik. */
const DIISI = new Set(['E', 'G', 'I', 'J', 'M', 'O', 'P', 'Q', 'S']);
const KF = 5, KG = 6; // kolom No dan Nama yang dibekukan

export interface Saring { teks?: Set<string>; min?: number | null; maks?: number | null; dari?: string; sampai?: string }
export interface Tampilan { saring: Record<number, Saring>; urut: { k: number; naik: boolean } | null }
const KOSONG: Tampilan = { saring: {}, urut: null };

interface Pilih { r: number; c: number; r2: number; c2: number }
interface Edit { teks: string; cara: 'ketik' | 'ubah'; id: string | null; bar?: boolean }
export interface Kendali {
  undo(): void; redo(): void; salin(): void; potong(): void; tempel(): void; kosongkan(): void;
  sisip(arah: 'atas' | 'bawah'): void; hapusBaris(): void; urutkan(naik: boolean): void; hapusTampilan(): void; fokus(): void;
  barisAktif(): Hitung | undefined; keBaris(id: string): void;
}
interface Props {
  g: Gudang; sheet: SheetId; zoom: number; beku: boolean; lewati: boolean; cari: string; ref?: Ref<Kendali>;
  pesan(m: string): void; onCari(n: { ada: number; ke: number }): void; riwayatBaris(id: string): void;
}

const nilaiKolom = (b: Hitung | undefined, c: number) => (b ? (b[KOLOM[c].key] as Nilai) : null);
const kotak = (p: Pilih) => ({ r1: Math.min(p.r, p.r2), r2: Math.max(p.r, p.r2), c1: Math.min(p.c, p.c2), c2: Math.max(p.c, p.c2) });

// ---------- Satu baris ----------
interface PropsBaris {
  b: Hitung | undefined; r: number; no: number; atas: number; c1: number; c2: number; aktif: number; tepiAtas: boolean; tepiBawah: boolean;
  cocok: boolean; cocokIni: boolean; admin: boolean; sheet: SheetId; ubah: boolean; editor: ReactNode; aksi(j: 'cetak' | 'hapus', id: string): void;
}
const BarisGrid = memo(function BarisGrid({ b, r, no, atas, c1, c2, aktif, tepiAtas, tepiBawah, cocok, cocokIni, admin, sheet, ubah, editor, aksi }: PropsBaris) {
  return (
    <div className={editor ? 'brs edit' : 'brs'} style={{ transform: `translateY(${atas}px)` }} role="row" aria-rowindex={no}>
      <div className={'nob' + (c1 >= 0 ? ' pil' : '')} data-nob={r}>{no}</div>
      {KOLOM.map((k, c) => {
        const v = nilaiKolom(b, c), dalam = c >= c1 && c <= c2;
        const diisi = DIISI.has(k.huruf) || (k.huruf === 'H' && (b ? b.stok_awal !== null || b.h_auto === null : r === 0)); // stok awal pertama harus diketik
        let kl = `sel k${k.huruf} j-${k.jenis}${diisi ? '' : ' oto'}`;
        if (dalam) {
          kl += ' dlm';
          if (tepiAtas) kl += ' ta'; if (tepiBawah) kl += ' tb'; if (c === c1) kl += ' ti'; if (c === c2) kl += ' tn';
        }
        if (c === aktif) kl += ' aktif';
        if (typeof v === 'number' && v < 0) kl += ' neg';
        let judul: string | undefined;
        if (b?.terisi) {
          if (k.huruf === 'H' && b.stok_awal !== null) { kl += ' manual'; judul = 'Stok awal diketik manual. Hapus isinya agar kembali mengikuti Stok Akhir baris atas.'; }
          if (k.huruf === 'S' && b.sisa_lama === null && b.utang && b.utang.sisa !== 0) { kl += ' ingat'; judul = `${b.nama} masih punya sisa ${format(b.utang.sisa, 'rp')} dari nota ${tgl(b.utang.tanggal)}`; }
          const d = k.key === 'transfer' || k.key === 'giro' ? statusDana(sheet, b, k.key) : null;
          if (d) { kl += ' dana-' + d.s; judul = ketDana(d); }
          if (k.huruf === 'E' && !b.tanggal) { kl += ' salah'; judul = 'Tanggal kosong: baris ini tidak masuk laporan per tanggal.'; }
        }
        if (k.huruf === 'G' && cocok) kl += cocokIni ? ' cocok ini' : ' cocok';
        const s = angka(v, k.jenis);
        return (
          <div key={c} className={kl} data-r={r} data-c={c} title={judul} role="gridcell" aria-colindex={c + 1} aria-readonly={!k.field || (k.field === 'md' && !admin)}>
            {c === aktif && editor ? editor : k.jenis === 'rp' && s ? <><i>Rp</i><span>{s}</span></> : s}
          </div>
        );
      })}
      <div className="aksi">{b?.terisi && <><button tabIndex={-1} title="Cetak kuitansi" aria-label={`Cetak kuitansi ${b.nama ?? ''}`} onClick={() => aksi('cetak', b.id)}><Printer size={16} /></button>{ubah && <button tabIndex={-1} className="hps" title="Hapus baris" aria-label={`Hapus baris ${b.nama ?? ''}`} onClick={() => aksi('hapus', b.id)}><Trash2 size={16} /></button>}</>}</div>
    </div>
  );
});

// ---------- Menu kolom (urut & filter) ----------
function MenuKolom({ c, data, nilai, x, y, tutup, urut, pakai }: { c: number; data: Hitung[]; nilai?: Saring; x: number; y: number; tutup(): void; urut(naik: boolean): void; pakai(s: Saring | null): void }) {
  const k = KOLOM[c];
  const daftar = useMemo(() => {
    if (k.jenis !== 'teks') return [];
    const m = new Map<string, { t: string; n: number }>();
    for (const b of data) if (b.terisi) { const t = String(b[k.key] ?? ''), q = kunciNama(t); const a = m.get(q); if (a) a.n++; else m.set(q, { t: t || '(kosong)', n: 1 }); }
    return [...m].sort((a, b) => a[1].t.localeCompare(b[1].t, 'id'));
  }, [data, k]);
  const [pilih, setPilih] = useState<Set<string>>(() => new Set(nilai?.teks ?? daftar.map((d) => d[0])));
  const [q, setQ] = useState('');
  const [a, setA] = useState(nilai?.min != null ? mentah(nilai.min, 'angka') : nilai?.dari ?? '');
  const [z, setZ] = useState(nilai?.maks != null ? mentah(nilai.maks, 'angka') : nilai?.sampai ?? '');
  const tampak = daftar.filter((d) => d[0].includes(kunciNama(q)));
  const simpan = () => {
    if (k.jenis === 'teks') {
      const s = q ? new Set(tampak.filter((d) => pilih.has(d[0])).map((d) => d[0])) : pilih;
      pakai(s.size === daftar.length ? null : { teks: s });
    } else if (k.jenis === 'tanggal') pakai(a || z ? { dari: a, sampai: z } : null);
    else {
      const m = a ? baca(a, k) : null, n = z ? baca(z, k) : null;
      if (m === undefined || n === undefined) return;
      pakai(m === null && n === null ? null : { min: m as number | null, maks: n as number | null });
    }
  };
  return (
    <>
      <div className="tirai" onPointerDown={tutup} />
      <div className="popmenu kolom" style={{ left: Math.max(8, Math.min(x, innerWidth - 268)), top: Math.min(y, innerHeight - 380) }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') tutup(); if (e.key === 'Enter') simpan(); }}>
        <button onClick={() => urut(true)}><ArrowDownAZ size={16} /> Urutkan {k.jenis === 'teks' ? 'A ke Z' : k.jenis === 'tanggal' ? 'terlama dulu' : 'kecil ke besar'}</button>
        <button onClick={() => urut(false)}><ArrowUpAZ size={16} /> Urutkan {k.jenis === 'teks' ? 'Z ke A' : k.jenis === 'tanggal' ? 'terbaru dulu' : 'besar ke kecil'}</button>
        <hr />
        <b>Filter {k.judul}</b>
        {k.jenis === 'teks' ? <>
          <input placeholder="Cari..." value={q} onChange={(e) => setQ(e.target.value)} autoFocus={matchMedia('(pointer:fine)').matches} />
          <div className="baristombol"><button className="tautan" onClick={() => setPilih(new Set(daftar.map((d) => d[0])))}>Pilih semua</button><button className="tautan" onClick={() => setPilih(new Set())}>Kosongkan</button></div>
          <div className="centang">{tampak.slice(0, 300).map(([id, d]) => <label key={id}><input type="checkbox" checked={pilih.has(id)} onChange={() => setPilih((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; })} /> <span>{d.t}</span> <small>{d.n}</small></label>)}</div>
        </> : <div className="rentang">
          <label>{k.jenis === 'tanggal' ? <>Dari<Tanggal label="Dari" nilai={a} maks={z || undefined} ubah={setA} /></> : <>Minimal<input inputMode="decimal" value={a} onChange={(e) => setA(e.target.value)} /></>}</label>
          <label>{k.jenis === 'tanggal' ? <>Sampai<Tanggal label="Sampai" nilai={z} min={a || undefined} ubah={setZ} /></> : <>Maksimal<input inputMode="decimal" value={z} onChange={(e) => setZ(e.target.value)} /></>}</label>
        </div>}
        <div className="kaki"><button className="polos" onClick={() => pakai(null)}>Hapus filter</button><button className="utama" onClick={simpan}>Terapkan</button></div>
      </div>
    </>
  );
}

// ---------- Lembar kerja ----------
export function Lembar({ g, sheet, zoom, beku, lewati, cari, ref, pesan, onCari, riwayatBaris }: Props) {
  const x = g.isi[sheet], data = x.data;
  const admin = g.p.peran === 'admin', bisaUbah = g.p.peran !== 'lihat';
  const T = Math.round(26 * zoom);
  const akar = useRef<HTMLDivElement>(null);
  const [gulir, setGulir] = useState({ atas: 0, tinggi: 700 });
  const [pilih, setPilihMentah] = useState<Pilih>({ r: 0, c: 4, r2: 0, c2: 4 });
  const [edit, setEditMentah] = useState<Edit | null>(null);
  const [tampilan, setTampilan] = useState<Tampilan>(KOSONG);
  const [ids, setIds] = useState<string[] | null>(null);
  const [menu, setMenu] = useState<{ c: number; x: number; y: number } | null>(null);
  const [konteks, setKonteks] = useState<{ x: number; y: number } | null>(null);
  const [saran, setSaran] = useState(-1);
  const [kuitansi, setKuitansi] = useState<Hitung[] | null>(null), [akanHapus, setAkanHapus] = useState<Hitung | null>(null);
  const [kal, setKal] = useState<{ x: number; y: number; atas: number } | null>(null), bukaKal = useRef(0);
  const pil = useRef(pilih), ed = useRef(edit), idAktif = useRef<string | null>(null), kolTab = useRef<number | null>(null);
  const setEdit = (e: Edit | null) => { ed.current = e; setEditMentah(e); setSaran(-1); if (!e) setKal(null); };

  // Lebar kolom tersimpan per pengguna
  const kunciLebar = `aj:lebar:${g.p.id}`;
  const [lebar, setLebar] = useState<number[]>(() => { try { const a = JSON.parse(localStorage.getItem(kunciLebar)!); if (Array.isArray(a) && a.length === 20) return a; } catch { /* bawaan */ } return KOLOM.map((k) => k.lebar); });
  const nobW = Math.round(44 * Math.min(1, zoom));
  const w = lebar.map((l) => Math.round(l * zoom));
  const kiri = useMemo(() => { const a = [nobW]; w.forEach((l) => a.push(a[a.length - 1] + l)); return a; }, [w.join(), nobW]);

  // Baris yang tampil
  const peta = useMemo(() => new Map(data.map((b, i) => [b.id, i])), [data]);
  const lihat = useMemo(() => (ids ? ids.filter((i) => peta.has(i)) : null), [ids, peta]);
  const total = lihat ? lihat.length : Math.max(100, data.length + 50);
  const idx = useCallback((r: number) => (lihat ? peta.get(lihat[r]) ?? -1 : r), [lihat, peta]);
  // Selalu baca data terbaru: dalam satu ketukan, baris bisa baru saja dibuat sebelum layar digambar ulang.
  const di = useCallback((r: number): Hitung | undefined => x.data[idx(r)], [x, data, idx]);
  const pasPilih = (p: Pilih): Pilih => ({ r: Math.max(0, Math.min(total - 1, p.r)), r2: Math.max(0, Math.min(total - 1, p.r2)), c: Math.max(0, Math.min(19, p.c)), c2: Math.max(0, Math.min(19, p.c2)) });

  // Bila pengguna lain menyisipkan/menghapus baris, pilihan tetap menempel pada baris yang sama.
  const dataLama = useRef(data);
  if (dataLama.current !== data) {
    dataLama.current = data;
    const id = idAktif.current;
    if (id && di(pil.current.r)?.id !== id) {
      const r = lihat ? lihat.indexOf(id) : peta.get(id) ?? -1;
      if (r >= 0) { const d = r - pil.current.r; pil.current = { ...pil.current, r, r2: Math.max(0, pil.current.r2 + d) }; setPilihMentah(pil.current); }
    }
  }
  idAktif.current = di(pil.current.r)?.id ?? null;

  const kelihatan = (r: number, c: number) => {
    const e = akar.current; if (!e) return;
    const y = T_HURUF + T_KOP + T_JUDUL + r * T, atas = T_HURUF + T_JUDUL;
    if (y - e.scrollTop < atas) e.scrollTop = r === 0 ? 0 : y - atas;
    else if (y + T > e.scrollTop + e.clientHeight - 2) e.scrollTop = y + T - e.clientHeight + 2;
    const lengket = innerWidth < 720 ? [KG] : [KF, KG];
    const lebarLihat = e.clientWidth - (innerWidth < 720 ? 0 : W_AKSI); // kolom Aksi menempel di kanan
    if (beku && lengket.includes(c)) { if (kiri[c + 1] > e.scrollLeft + lebarLihat) e.scrollLeft = kiri[c + 1] - lebarLihat + 2; return; }
    const tutup = nobW + (beku && c > KG ? lengket.reduce((s, k) => s + w[k], 0) : 0);
    if (kiri[c] - e.scrollLeft < tutup) e.scrollLeft = c === 0 ? 0 : kiri[c] - tutup;
    else if (kiri[c + 1] > e.scrollLeft + lebarLihat - 2) e.scrollLeft = kiri[c + 1] - lebarLihat + 2;
  };
  const setPilih = (p: Pilih, lihatkan: 'aktif' | 'ujung' | false = 'aktif') => {
    p = pasPilih(p);
    pil.current = p; idAktif.current = di(p.r)?.id ?? null;
    setPilihMentah(p);
    if (lihatkan) kelihatan(lihatkan === 'ujung' ? p.r2 : p.r, lihatkan === 'ujung' ? p.c2 : p.c);
  };
  const ke = (r: number, c: number) => setPilih({ r, c, r2: r, c2: c });
  const bolehIsi = (c: number) => bisaUbah && !!KOLOM[c].field && (KOLOM[c].field !== 'md' || admin);
  /** Transfer dan cek/giro yang sudah disetujui pusat terkunci bagi cabang. */
  const terkunci = (r: number, c: number) => { const f = KOLOM[c].field, b = di(r); return !admin && !!b && (f === 'transfer' || f === 'giro') && statusDana(sheet, b, f)?.s === 'setuju'; };
  const bolehSel = (r: number, c: number) => bolehIsi(c) && !terkunci(r, c);
  const alasan = (c: number, r: number) => terkunci(r, c) ? 'Dana ini sudah disetujui pusat. Hubungi admin pusat bila perlu diubah.' : !bisaUbah ? 'Akun ini hanya bisa melihat data.' : KOLOM[c].field === 'md' ? 'Md (modal per Kg) hanya bisa diubah admin.'
    : KOLOM[c].huruf === 'F' ? 'Nomor urut terisi otomatis.' : KOLOM[c].huruf === 'D' ? 'Hari terisi otomatis dari Tanggal.' : `${KOLOM[c].judul} dihitung otomatis: ${KOLOM[c].rumus?.(idx(r) + BARIS_AWAL) ?? ''}`;

  /** Tulis banyak sel sekaligus sebagai satu langkah undo. */
  const tulis = (ubahan: { r: number; f: Field; v: Nilai }[], tempelTanggal = false) => {
    const now = x.data;
    const per = new Map<number, Partial<Record<Field, Nilai>>>();
    for (const u of ubahan) { const i = idx(u.r); if (i < 0) continue; const a = per.get(i) ?? {}; a[u.f] = u.v; per.set(i, a); }
    if (!per.size) return;
    const baru: Baris[] = now.slice();
    const maks = Math.max(...per.keys());
    const ujung = now.length ? now[now.length - 1].pos : 0;
    // Baris kosong di antaranya ikut dibuat supaya data tetap berada di nomor baris tempat ia diketik.
    for (let i = now.length; i <= maks; i++) {
      const b = { id: crypto.randomUUID(), pos: ujung + LANGKAH * (i - now.length + 1), hapus: false, dibuat: hariIni(), rev: 0, nama: null, tanggal: null } as Baris;
      for (const f of FIELD_ANGKA) b[f] = null;
      baru.push(b);
    }
    const urut = [...per.keys()].sort((a, b) => a - b);
    let adaStok = false;
    for (const i of urut) {
      const isi = per.get(i)!, lama = baru[i], n = { ...lama, ...isi } as Baris;
      if (!terisi(lama) && terisi(n)) {
        if (!n.tanggal) {
          let j = i - 1;
          while (j >= 0 && !baru[j].tanggal) j--;
          const a = baru[j];
          // Baris baru memakai tanggal baris atas bila baris itu juga diinput hari ini, selain itu tanggal hari ini.
          n.tanggal = isi.tanggal = a && (tempelTanggal || a.dibuat === hariIni()) ? a.tanggal : hariIni();
        }
        if (n.md === null && !('md' in isi && admin && isi.md !== null)) n.md = isi.md = x.modal;
      }
      if (typeof isi.stok_awal === 'number') adaStok = true;
      baru[i] = n;
    }
    if (adaStok) {
      const h = hitung(baru);
      for (const i of urut) { const isi = per.get(i)!; if (typeof isi.stok_awal === 'number' && h[i].h_auto === isi.stok_awal) isi.stok_awal = null; }
    }
    const maju: Op[] = [], mundur: Op[] = [];
    for (let i = now.length; i <= maks; i++) { maju.push({ baris: baru[i].id, pos: baru[i].pos, hapus: false, isi: per.get(i) ?? {} }); mundur.push({ baris: baru[i].id, hapus: true }); }
    for (const i of urut) {
      if (i >= now.length) continue;
      const a = now[i], isi: Partial<Record<Field, Nilai>> = {}, balik: Partial<Record<Field, Nilai>> = {};
      for (const [f, v] of Object.entries(per.get(i)!) as [Field, Nilai][]) if (a[f] !== v) { isi[f] = v; balik[f] = a[f]; }
      if (Object.keys(isi).length) { maju.push({ baris: a.id, isi }); mundur.push({ baris: a.id, isi: balik }); }
    }
    g.ubah(sheet, maju, mundur);
  };

  // ---------- Mode edit ----------
  const mulaiEdit = (cara: Edit['cara'], teks?: string, bar = false) => {
    const { r, c } = pil.current;
    if (!bolehSel(r, c)) { pesan(alasan(c, r)); return; }
    const b = di(r), f = KOLOM[c].field!;
    setPilih({ r, c, r2: r, c2: c });
    flushSync(() => setEdit({ cara, bar, id: b?.id ?? null, teks: teks ?? mentah(b ? (f === 'stok_awal' ? b.h : (b[f] as Nilai)) : null, KOLOM[c].jenis) }));
    if (!bar) { const i = akar.current?.querySelector<HTMLInputElement>('.editor'); i?.focus({ preventScroll: true }); i?.setSelectionRange(i.value.length, i.value.length); if (i && cara === 'ubah' && KOLOM[c].jenis === 'tanggal') { const z = i.getBoundingClientRect(); bukaKal.current = performance.now(); setKal({ x: z.left, y: z.bottom, atas: z.top }); } }
  };
  const fokus = () => akar.current?.focus({ preventScroll: true });
  /** true = tersimpan, false = isian tidak bisa dibaca dan mode edit dipertahankan */
  const selesai = (teks?: string): boolean => {
    const e = ed.current;
    if (!e) return true;
    const { r, c } = pil.current, k = KOLOM[c];
    const v = baca(teks ?? e.teks, k);
    if (v === undefined) { pesan(k.jenis === 'tanggal' ? 'Tanggal tidak terbaca. Contoh: 26/12/2026' : `"${e.teks}" bukan angka yang bisa dibaca.`); return false; }
    let baris = r;
    if (e.id === null && !lihat && terisi(x.data[r] ?? {})) baris = x.data.length; // baris kosong ini keburu diisi pengguna lain
    setEdit(null);
    const b = di(baris), lama = b ? (k.field === 'stok_awal' ? b.h : (b[k.field!] as Nilai)) : null;
    if (v !== lama || (k.field === 'stok_awal' && v === null && b?.stok_awal != null)) tulis([{ r: baris, f: k.field!, v }]);
    if (baris !== r) ke(baris, c);
    return true;
  };
  const batal = () => { setEdit(null); fokus(); };

  const geser = (dr: number, dc: number, perluas = false, loncat = false) => {
    const p = pil.current;
    let r = perluas ? p.r2 : p.r, c = perluas ? p.c2 : p.c;
    if (loncat) {
      const isi = (rr: number, cc: number) => nilaiKolom(di(rr), cc) !== null;
      const dlm = (rr: number, cc: number) => rr >= 0 && rr < total && cc >= 0 && cc < 20;
      const cari = !(dlm(r + dr, c + dc) && isi(r, c) && isi(r + dr, c + dc));
      if (cari) do { r += dr; c += dc; } while (dlm(r + dr, c + dc) && !isi(r, c));
      else while (dlm(r + dr, c + dc) && isi(r + dr, c + dc)) { r += dr; c += dc; }
      if (!dlm(r, c)) { r = Math.max(0, Math.min(total - 1, r)); c = Math.max(0, Math.min(19, c)); }
    } else { r += dr; c += dc; }
    if (perluas) setPilih({ ...p, r2: r, c2: c }, 'ujung'); else ke(r, c);
  };
  const tab = (mundur: boolean) => {
    const p = pil.current;
    if (kolTab.current === null) kolTab.current = p.c;
    let c = p.c + (mundur ? -1 : 1), r = p.r;
    if (lewati) while (c >= 0 && c < 20 && !bolehIsi(c)) c += mundur ? -1 : 1;
    if (c > 19) { c = lewati ? KOLOM.findIndex((_, i) => bolehIsi(i)) : 0; r++; kolTab.current = null; }
    if (c < 0) return;
    ke(r, c);
  };
  const enter = (naik: boolean) => {
    const p = pil.current, c = kolTab.current ?? p.c;
    kolTab.current = null;
    ke(p.r + (naik ? -1 : 1), naik ? p.c : c);
  };

  // ---------- Aksi ----------
  const barisPilihan = () => { const q = kotak(pil.current); const a: number[] = []; for (let r = q.r1; r <= q.r2; r++) a.push(r); return a; };
  const teksPilihan = () => { const q = kotak(pil.current); return barisPilihan().filter((r) => q.r2 - q.r1 < 200 || di(r)).map((r) => { const o: string[] = []; for (let c = q.c1; c <= q.c2; c++) o.push(mentah(nilaiKolom(di(r), c), KOLOM[c].jenis)); return o.join('\t'); }).join('\n'); };
  const kosongkan = () => {
    const q = kotak(pil.current), u: { r: number; f: Field; v: Nilai }[] = [];
    let kunci = '';
    for (let c = q.c1; c <= q.c2; c++) {
      if (!bolehIsi(c)) { kunci ||= alasan(c, q.r1); continue; }
      for (const r of barisPilihan()) if (di(r)) { if (bolehSel(r, c)) u.push({ r, f: KOLOM[c].field!, v: null }); else kunci ||= alasan(c, r); }
    }
    if (u.length) tulis(u); else if (kunci) pesan(kunci);
  };
  const tempelTeks = (teks: string) => {
    if (!bisaUbah) { pesan(alasan(0, 0)); return; }
    let m = uraiTsv(teks);
    if (!m.length) return;
    const q = kotak(pil.current);
    if (m.length === 1 && m[0].length === 1 && (q.r1 !== q.r2 || q.c1 !== q.c2)) m = barisPilihan().map(() => Array(q.c2 - q.c1 + 1).fill(m[0][0]));
    const kol = (huruf: string) => KOLOM.findIndex((k) => k.huruf === huruf) - q.c1;
    const iG = kol('G'), iJ = kol('J');
    const lebarM = Math.max(...m.map((b) => b.length));
    // Saat menempel ke area kosong: lewati baris judul dan baris total harian dari buku lama agar tidak terhitung dua kali.
    let judul = 0, jumlah = 0;
    const areaKosong = m.every((_, i) => !di(q.r1 + i)?.terisi);
    if (areaKosong && iG >= 0 && iG < lebarM) {
      m = m.filter((b) => {
        if (b[iG]?.trim().toLowerCase() === 'nama') { judul++; return false; }
        if (iJ >= 0 && iJ < lebarM && !b[iG]?.trim() && !b[iJ]?.trim() && b.some((t, i) => i > 0 && /\d/.test(t) && KOLOM[q.c1 + i]?.jenis === 'rp' && KOLOM[q.c1 + i].huruf !== 'A')) { jumlah++; return false; }
        return true;
      });
    }
    const u: { r: number; f: Field; v: Nilai }[] = [];
    let gagal = 0, potong = false;
    m.forEach((b, i) => b.forEach((t, j) => {
      const c = q.c1 + j, r = q.r1 + i;
      if (c > 19 || (lihat && r >= total)) { if (t.trim()) potong = true; return; }
      if (!bolehSel(r, c)) return;
      const v = baca(t, KOLOM[c]);
      if (v === undefined) { gagal++; return; }
      if (v === null && !di(r)) return;
      u.push({ r, f: KOLOM[c].field!, v });
    }));
    if (u.length > 60000) { pesan('Data terlalu besar. Tempel maksimal sekitar 5.000 baris sekali jalan.'); return; }
    if (u.length) tulis(u, true);
    setPilih({ r: q.r1, c: q.c1, r2: q.r1 + m.length - 1, c2: q.c1 + lebarM - 1 }, false);
    const info = [
      jumlah && `${jumlah} baris total harian dilewati`, judul && 'baris judul dilewati',
      gagal && `${gagal} sel tidak terbaca dan tidak diisi`, potong && 'sebagian data di luar tabel tidak ditempel',
      !u.length && !gagal && 'tidak ada kolom isian pada data yang ditempel',
    ].filter(Boolean);
    if (info.length) pesan(info.join(', ') + '.');
  };
  const sisip = (arah: 'atas' | 'bawah') => {
    if (!bisaUbah) return pesan(alasan(0, 0));
    if (lihat) return pesan('Hapus filter dan urutan dulu untuk menyisipkan baris.');
    const q = kotak(pil.current), n = q.r2 - q.r1 + 1, d = x.data;
    if (q.r1 >= d.length) return pesan('Baris ini masih kosong, langsung saja diisi.');
    const i = arah === 'atas' ? q.r1 : Math.min(d.length, q.r2 + 1);
    let a = i > 0 ? d[i - 1].pos : d[0].pos - LANGKAH * (n + 1);
    const b = i < d.length ? d[i].pos : a + LANGKAH * (n + 1);
    const maju: Op[] = [], mundur: Op[] = [];
    let jarak = (b - a) / (n + 1);
    if (jarak < 1e-4) { // celah habis: nomori ulang posisi seluruh sheet
      d.forEach((r, k) => { maju.push({ baris: r.id, pos: (k < i ? k : k + n) * LANGKAH }); mundur.push({ baris: r.id, pos: r.pos }); });
      a = (i - 1) * LANGKAH; jarak = LANGKAH;
    }
    for (let k = 1; k <= n; k++) { const id = crypto.randomUUID(); maju.push({ baris: id, pos: a + jarak * k, hapus: false, isi: {} }); mundur.push({ baris: id, hapus: true }); }
    g.ubah(sheet, maju, mundur);
    idAktif.current = null;
    setPilih({ r: i, c: q.c1, r2: i + n - 1, c2: q.c1 });
  };
  const hapusBaris = () => {
    if (!bisaUbah) return pesan(alasan(0, 0));
    const rows = barisPilihan().map(di).filter((b): b is Hitung => !!b);
    if (!rows.length) return pesan('Tidak ada data di baris yang dipilih.');
    if (!admin && rows.some((b) => danaDisetujui(sheet, b))) return pesan('Ada baris dengan dana yang sudah disetujui pusat, jadi tidak bisa dihapus. Hubungi admin pusat.');
    const n = rows.filter((b) => b.terisi).length;
    idAktif.current = null;
    g.ubah(sheet, rows.map((b) => ({ baris: b.id, hapus: true })), rows.map((b) => ({ baris: b.id, hapus: false })));
    const q = kotak(pil.current);
    setPilih({ r: q.r1, c: q.c1, r2: q.r1, c2: q.c1 }, false);
    if (n) pesan(`${n} baris dihapus. Tekan Ctrl+Z untuk mengembalikan.`);
  };
  const cetakKuitansi = (rows: Hitung[]) => {
    const a = rows.filter(bisaKuitansi);
    if (!a.length) return pesan('Lengkapi Nama, Isi, Jrg, dan Harga dulu sebelum mencetak kuitansi.');
    if (a.length > 300) return pesan('Pilih maksimal 300 baris sekali cetak.');
    setKuitansi(a);
  };
  const hapusSatu = (b: Hitung) => {
    setAkanHapus(null);
    if (!x.kini.has(b.id) || x.kini.get(b.id)!.hapus) return;
    g.ubah(sheet, [{ baris: b.id, hapus: true }], [{ baris: b.id, hapus: false }]);
    pesan('Baris dihapus. Tekan Undo (Ctrl+Z) untuk mengembalikan.');
  };
  const jalankanAksi = (j: 'cetak' | 'hapus', id: string) => {
    if (ed.current && !selesai()) return;
    const b = x.data.find((r) => r.id === id); if (!b) return;
    if (j === 'cetak') {
      const p = kotak(pil.current), blok = barisPilihan().map(di).filter((r): r is Hitung => !!r);
      cetakKuitansi(p.r1 !== p.r2 && blok.some((r) => r.id === id) ? blok : [b]);
    } else if (!admin && danaDisetujui(sheet, b)) pesan('Baris ini berisi dana yang sudah disetujui pusat, jadi tidak bisa dihapus. Hubungi admin pusat.');
    else setAkanHapus(b);
  };
  const refAksi = useRef(jalankanAksi); refAksi.current = jalankanAksi;
  const aksi = useCallback((j: 'cetak' | 'hapus', id: string) => refAksi.current(j, id), []);
  const terapkanTampilan = (t: Tampilan) => {
    setTampilan(t); setMenu(null);
    const aktif = Object.keys(t.saring).length || t.urut;
    if (!aktif) setIds(null);
    else {
      let a = x.data.filter((b) => b.terisi && Object.entries(t.saring).every(([c, s]) => {
        const v = nilaiKolom(b, +c);
        if (s.teks) return s.teks.has(kunciNama(String(v ?? '')));
        if (KOLOM[+c].jenis === 'tanggal') return dalamRentang(v as string | null, s.dari, s.sampai);
        return v !== null && (s.min == null || (v as number) >= s.min) && (s.maks == null || (v as number) <= s.maks);
      }));
      if (t.urut) {
        const { k, naik } = t.urut;
        a = a.map((b, i) => ({ b, i })).sort((p, q) => {
          const m = nilaiKolom(p.b, k), n = nilaiKolom(q.b, k);
          if (m === n) return p.i - q.i; if (m === null) return 1; if (n === null) return -1;
          const s = typeof m === 'number' ? m - (n as number) : String(m).localeCompare(String(n), 'id');
          return (naik ? s : -s) || p.i - q.i;
        }).map((o) => o.b);
      }
      setIds(a.map((b) => b.id));
    }
    idAktif.current = null;
    const p = { r: 0, c: pil.current.c, r2: 0, c2: pil.current.c };
    pil.current = p; setPilihMentah(p);
    if (akar.current) akar.current.scrollTop = 0;
    fokus();
  };
  const salinPapan = async (hapus: boolean) => { try { await navigator.clipboard.writeText(teksPilihan()); if (hapus) kosongkan(); } catch { pesan('Gunakan Ctrl+C untuk menyalin.'); } };

  // ---------- Pencarian ----------
  const cocok = useMemo(() => { const q = kunciNama(cari); if (!q) return [] as number[]; const a: number[] = []; for (let r = 0; r < (lihat ? lihat.length : data.length); r++) { const b = di(r), n = b?.nama; if (n && (kunciNama(n).includes(q) || (q.startsWith('aj-') && nomorKuitansi(sheet, b).toLowerCase().includes(q)))) a.push(r); } return a; }, [cari, data, lihat, di]);
  const setCocok = useMemo(() => new Set(cocok), [cocok]);
  useEffect(() => { if (cari && cocok.length) { const n = cocok.find((r) => r >= pil.current.r) ?? cocok[0]; ke(n, KG); onCari({ ada: cocok.length, ke: cocok.indexOf(n) + 1 }); } else onCari({ ada: cocok.length, ke: 0 }); }, [cari]);
  const cariLagi = (arah: 1 | -1) => { if (!cocok.length) return; const r = pil.current.r; const n = arah > 0 ? cocok.find((i) => i > r) ?? cocok[0] : [...cocok].reverse().find((i) => i < r) ?? cocok[cocok.length - 1]; ke(n, KG); onCari({ ada: cocok.length, ke: cocok.indexOf(n) + 1 }); };
  useEffect(() => { const f = (e: Event) => cariLagi((e as CustomEvent).detail); addEventListener('aj-cari', f); return () => removeEventListener('aj-cari', f); });

  useImperativeHandle(ref, () => ({
    undo: () => { if (!g.undo(sheet)) pesan('Tidak ada yang bisa dibatalkan.'); }, redo: () => { if (!g.redo(sheet)) pesan('Tidak ada yang bisa diulang.'); },
    salin: () => salinPapan(false), potong: () => salinPapan(true),
    tempel: async () => { try { tempelTeks(await navigator.clipboard.readText()); } catch { pesan('Browser tidak mengizinkan. Gunakan Ctrl+V untuk menempel.'); } },
    kosongkan, sisip, hapusBaris, urutkan: (naik) => terapkanTampilan({ ...tampilan, urut: { k: pil.current.c, naik } }), hapusTampilan: () => terapkanTampilan(KOSONG), fokus,
    barisAktif: () => di(pil.current.r),
    keBaris: (id) => { const r = lihat ? lihat.indexOf(id) : peta.get(id) ?? -1; if (r >= 0) ke(r, KG); else pesan('Baris itu tidak ada di tampilan sekarang.'); },
  }));

  // ---------- Papan ketik ----------
  const saranNama = useMemo(() => {
    if (!edit || pilih.c !== KG) return [];
    const q = kunciNama(edit.teks); if (!q) return [];
    const m = new Map<string, string>();
    for (let i = data.length - 1; i >= 0 && m.size < 6; i--) { const n = data[i].nama; if (n && data[i].id !== edit.id) { const k = kunciNama(n); if (k.startsWith(q) || k.includes(' ' + q)) m.has(k) || m.set(k, n); } }
    const a = [...m.values()];
    return a.length === 1 && a[0] === edit.teks ? [] : a;
  }, [edit, pilih.c, data]);

  const saatEdit = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.nativeEvent.isComposing) return;
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); batal(); return; }
    if (saranNama.length && (k === 'ArrowDown' || k === 'ArrowUp')) { e.preventDefault(); setSaran((s) => (k === 'ArrowDown' ? Math.min(saranNama.length - 1, s + 1) : Math.max(-1, s - 1))); return; }
    const teks = saran >= 0 ? saranNama[saran] : undefined;
    if (k === 'Enter') { e.preventDefault(); if (selesai(teks)) { fokus(); enter(e.shiftKey); } }
    else if (k === 'Tab') { e.preventDefault(); if (selesai(teks)) { fokus(); tab(e.shiftKey); } }
    else if (ed.current?.cara === 'ketik' && !ed.current.bar && k.startsWith('Arrow')) {
      e.preventDefault();
      if (selesai()) { fokus(); kolTab.current = null; geser(k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0, k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0); }
    }
  };
  const saatTombol = (e: KeyboardEvent) => {
    if (ed.current || e.nativeEvent.isComposing) return;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey, p = pil.current, hal = Math.max(1, Math.floor((gulir.tinggi - 80) / T));
    const ya = () => { e.preventDefault(); };
    if (k !== 'Tab' && k !== 'Enter' && k !== 'Shift' && (k.startsWith('Arrow') || k === 'Home')) kolTab.current = null;
    if (k.startsWith('Arrow')) { ya(); geser(k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0, k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0, e.shiftKey, ctrl); }
    else if (k === 'Tab') { ya(); tab(e.shiftKey); }
    else if (k === 'Enter') { ya(); enter(e.shiftKey); }
    else if (k === 'F2') { ya(); mulaiEdit('ubah'); }
    else if (k === 'Delete' || k === 'Backspace') { ya(); kosongkan(); }
    else if (k === 'Home') { ya(); ctrl ? ke(0, 0) : ke(p.r, 0); }
    else if (k === 'End') { ya(); ctrl ? ke(Math.max(0, (lihat ?? data).length - 1), 19) : ke(p.r, 19); }
    else if (k === 'PageDown') { ya(); geser(hal, 0, e.shiftKey); }
    else if (k === 'PageUp') { ya(); geser(-hal, 0, e.shiftKey); }
    else if (k === 'Escape') { ke(p.r, p.c); }
    else if (ctrl && !e.altKey) {
      const h = k.toLowerCase();
      if (h === 'z') { ya(); (e.shiftKey ? g.redo(sheet) : g.undo(sheet)) || pesan('Tidak ada perubahan lagi.'); }
      else if (h === 'y') { ya(); g.redo(sheet) || pesan('Tidak ada yang bisa diulang.'); }
      else if (h === 'a') { ya(); setPilih({ r: 0, c: 0, r2: Math.max(0, (lihat ?? data).length - 1), c2: 19 }, false); }
      else if (h === 'd') {
        ya();
        const q = kotak(p), u: { r: number; f: Field; v: Nilai }[] = [], asal = q.r1 === q.r2 ? q.r1 - 1 : q.r1;
        if (asal >= 0) for (let c = q.c1; c <= q.c2; c++) if (bolehIsi(c)) for (let r = asal + 1; r <= q.r2; r++) if (bolehSel(r, c)) u.push({ r, f: KOLOM[c].field!, v: (di(asal)?.[KOLOM[c].field!] as Nilai) ?? null });
        tulis(u);
      }
    } else if (k.length === 1 && !e.altKey) { ya(); mulaiEdit('ketik', k === ' ' ? '' : k); }
  };
  const papan = useRef({ teksPilihan, kosongkan, tempelTeks });
  papan.current = { teksPilihan, kosongkan, tempelTeks };
  useEffect(() => {
    const milik = () => document.activeElement === akar.current && !ed.current;
    const salin = (e: ClipboardEvent) => { if (!milik()) return; e.preventDefault(); e.clipboardData?.setData('text/plain', papan.current.teksPilihan()); if (e.type === 'cut') papan.current.kosongkan(); };
    const tempel = (e: ClipboardEvent) => { if (!milik()) return; e.preventDefault(); papan.current.tempelTeks(e.clipboardData?.getData('text/plain') ?? ''); };
    document.addEventListener('copy', salin); document.addEventListener('cut', salin); document.addEventListener('paste', tempel);
    return () => { document.removeEventListener('copy', salin); document.removeEventListener('cut', salin); document.removeEventListener('paste', tempel); };
  }, []);

  // ---------- Tetikus & sentuh ----------
  const seret = useRef<'sel' | 'baris' | null>(null), jenisTunjuk = useRef('mouse');
  const sasaran = (t: EventTarget | null) => {
    const e = (t as HTMLElement | null)?.closest?.<HTMLElement>('[data-c],[data-nob],[data-kol]');
    if (!e) return null;
    if (e.dataset.nob) return { nob: +e.dataset.nob };
    if (e.dataset.kol) return { kol: +e.dataset.kol };
    return { r: +e.dataset.r!, c: +e.dataset.c! };
  };
  const tekan = (e: React.PointerEvent) => {
    jenisTunjuk.current = e.pointerType;
    if (e.pointerType !== 'mouse' || (e.target as HTMLElement).closest('.editor,.saran,.tarik,.pilahan,.aksi')) return;
    const s = sasaran(e.target); if (!s) return;
    if (ed.current && !selesai()) { e.preventDefault(); return; }
    kolTab.current = null;
    const p = pil.current, q = kotak(p);
    if (e.button === 2) {
      if (s.r !== undefined && !(s.r >= q.r1 && s.r <= q.r2 && s.c! >= q.c1 && s.c! <= q.c2)) ke(s.r, s.c!);
      if (s.nob !== undefined && !(s.nob >= q.r1 && s.nob <= q.r2 && q.c1 === 0 && q.c2 === 19)) setPilih({ r: s.nob, c: 0, r2: s.nob, c2: 19 }, false);
      return;
    }
    if (e.button !== 0) return;
    if (s.nob !== undefined) { seret.current = 'baris'; setPilih(e.shiftKey ? { ...p, c: 0, r2: s.nob, c2: 19 } : { r: s.nob, c: 0, r2: s.nob, c2: 19 }, false); }
    else if (s.kol !== undefined) setPilih({ r: 0, c: s.kol, r2: Math.max(0, (lihat ?? data).length - 1), c2: s.kol }, false);
    else { seret.current = 'sel'; setPilih(e.shiftKey ? { ...p, r2: s.r!, c2: s.c! } : { r: s.r!, c: s.c!, r2: s.r!, c2: s.c! }, false); }
  };
  const lintas = (e: React.PointerEvent) => {
    if (!seret.current || !(e.buttons & 1)) { seret.current = null; return; }
    const el = akar.current!, b = el.getBoundingClientRect();
    if (e.clientY > b.bottom - 20) el.scrollTop += T; else if (e.clientY < b.top + T_HURUF + T_JUDUL) el.scrollTop -= T;
    if (e.clientX > b.right - 20) el.scrollLeft += 30; else if (e.clientX < b.left + nobW) el.scrollLeft -= 30;
    const s = sasaran(e.target), p = pil.current; if (!s) return;
    const r = s.nob ?? s.r; if (r === undefined) return;
    const c = seret.current === 'baris' ? 19 : s.c ?? p.c2;
    if (r !== p.r2 || c !== p.c2) setPilih({ ...p, r2: r, c2: c }, false);
  };
  const ketuk = (e: React.MouseEvent) => {
    if (jenisTunjuk.current === 'mouse' || (e.target as HTMLElement).closest('.editor,.saran,.pilahan,.aksi')) return;
    const s = sasaran(e.target); if (!s) return;
    if (ed.current && !selesai()) return;
    if (s.nob !== undefined) { fokus(); setPilih({ r: s.nob, c: 0, r2: s.nob, c2: 19 }, false); return; }
    if (s.r === undefined) return;
    const p = pil.current;
    if (p.r === s.r && p.c === s.c && p.r2 === p.r && p.c2 === p.c) mulaiEdit('ubah'); else { fokus(); ke(s.r, s.c!); }
  };
  const tarikLebar = (c: number) => (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    const x0 = e.clientX, l0 = lebar[c], el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    let a = lebar;
    const gerak = (v: PointerEvent) => { a = lebar.map((l, i) => (i === c ? Math.max(32, Math.min(500, Math.round(l0 + (v.clientX - x0) / zoom))) : l)); setLebar(a); };
    const lepas = () => { el.removeEventListener('pointermove', gerak); try { localStorage.setItem(kunciLebar, JSON.stringify(a)); } catch { /* abaikan */ } };
    el.addEventListener('pointermove', gerak); el.addEventListener('pointerup', lepas, { once: true }); el.addEventListener('pointercancel', lepas, { once: true });
  };

  useLayoutEffect(() => {
    const e = akar.current!;
    const ukur = () => setGulir((s) => (s.tinggi === e.clientHeight ? s : { ...s, tinggi: e.clientHeight }));
    const o = new ResizeObserver(ukur); o.observe(e); ukur();
    e.focus({ preventScroll: true });
    return () => o.disconnect();
  }, []);
  // Buka langsung di akhir data, tempat input berikutnya.
  const awalBuka = useRef(false);
  useEffect(() => { if (!awalBuka.current && x.siap) { awalBuka.current = true; if (data.length) ke(data.length, KG); if (innerWidth < 720 && akar.current) akar.current.scrollLeft = kiri[KG] - nobW; } }, [x.siap]);

  // ---------- Gambar ----------
  const q = kotak(pilih), b = di(pilih.r), k = KOLOM[pilih.c], nBaris = lihat ? idx(pilih.r) + BARIS_AWAL : pilih.r + BARIS_AWAL;
  const mulai = Math.max(0, Math.floor((gulir.atas - T_KOP) / T) - 6), akhir = Math.min(total, Math.ceil((gulir.atas + gulir.tinggi - T_HURUF - T_KOP) / T) + 6);
  const barisTampil: number[] = [];
  for (let r = mulai; r < akhir; r++) barisTampil.push(r);
  if (edit && (pilih.r < mulai || pilih.r >= akhir)) barisTampil.push(pilih.r);
  const gaya = { '--t': `${T}px`, '--z': zoom, '--nob': `${nobW}px`, '--lf': `${nobW}px`, '--lg': `${nobW + w[KF]}px`, ...Object.fromEntries(w.map((l, i) => [`--w${KOLOM[i].huruf}`, `${l}px`])) } as CSSProperties;
  const ketikan = (t: string, bar?: boolean) => { const e = ed.current; if (e) setEdit({ ...e, teks: t, bar: bar ?? e.bar }); };
  const editor = edit && !edit.bar ? <>
    <input className="editor" value={edit.teks} onChange={(e) => { setKal(null); ketikan(e.target.value); }} onKeyDown={saatEdit} inputMode={k.jenis === 'teks' ? 'text' : k.jenis === 'tanggal' ? 'text' : 'decimal'} enterKeyHint="next" autoComplete="off" autoCapitalize="words" spellCheck={false} aria-label={`${k.judul} baris ${nBaris}`} />
    {saranNama.length > 0 && <div className={'saran' + (T_HURUF + T_KOP + T_JUDUL + (pilih.r + 1) * T - (akar.current?.scrollTop ?? 0) + 180 > gulir.tinggi && pilih.r > 5 ? ' naik' : '')} role="listbox">{saranNama.map((n, i) => <button key={n} role="option" aria-selected={i === saran} className={i === saran ? 'on' : ''} onPointerDown={(e) => { e.preventDefault(); if (selesai(n)) { fokus(); tab(false); } }}>{n}</button>)}</div>}
  </> : edit ? <span className="editor bayang">{edit.teks}</span> : null;

  const jumlah = useMemo(() => {
    let s = 0, n = 0, isi = 0;
    if (q.r1 !== q.r2 || q.c1 !== q.c2) for (let r = q.r1; r <= Math.min(q.r2, (lihat ?? data).length - 1); r++) for (let c = q.c1; c <= q.c2; c++) { const v = nilaiKolom(di(r), c); if (v !== null) isi++; if (typeof v === 'number' && c !== KF) { s += v; n++; } }
    return { s: Math.round(s * 1e4) / 1e4, n, isi, uang: KOLOM.slice(q.c1, q.c2 + 1).every((c) => c.jenis === 'rp') };
  }, [pilih, data, lihat]);
  const adaTampilan = !!lihat;
  const isiBar = b ? (k.field === 'stok_awal' ? (b.stok_awal === null ? (b.terisi && b.h !== null ? k.rumus!(nBaris) : '') : mentah(b.stok_awal, k.jenis)) : k.field ? mentah(b[k.field] as Nilai, k.jenis) : b.terisi || (k.huruf === 'D' && b.tanggal) ? k.rumus?.(nBaris) ?? mentah(nilaiKolom(b, pilih.c), k.jenis) : '') : '';
  const ingat = k.huruf === 'S' && b?.terisi && b.sisa_lama === null && b.utang && b.utang.sisa !== 0 ? b.utang : null;

  const dana = b && (k.key === 'transfer' || k.key === 'giro') ? statusDana(sheet, b, k.key) : null;

  return (
    <div className="lembar">
      <div className="barrumus">
        <span className="alamat">{q.r1 !== q.r2 || q.c1 !== q.c2 ? `${KOLOM[q.c1].huruf}${q.r1 + BARIS_AWAL}:${KOLOM[q.c2].huruf}${q.r2 + BARIS_AWAL}` : `${k.huruf}${nBaris}`}</span>
        <span className="fx">fx</span>
        <input className="isirumus" aria-label="Isi sel" value={edit ? edit.teks : isiBar} readOnly={!bolehSel(pilih.r, pilih.c)} spellCheck={false} autoComplete="off" inputMode={k.jenis === 'teks' || k.jenis === 'tanggal' ? 'text' : 'decimal'} enterKeyHint="next"
          onFocus={() => { if (!ed.current && bolehSel(pil.current.r, pil.current.c)) mulaiEdit('ubah', undefined, true); else if (ed.current) setEdit({ ...ed.current, bar: true }); }}
          onChange={(e) => ketikan(e.target.value, true)} onKeyDown={saatEdit}
          onBlur={() => { if (ed.current?.bar) setTimeout(() => { if (ed.current?.bar && document.activeElement?.className !== 'isirumus' && !selesai()) setEdit(null); }, 0); }} />
        {edit && <span className="aksiedit">
          <button title="Batal" aria-label="Batal" onPointerDown={(e) => { e.preventDefault(); batal(); }}><X size={18} /></button>
          <button title="Simpan" aria-label="Simpan" onPointerDown={(e) => { e.preventDefault(); if (selesai()) { fokus(); } }}><Check size={18} /></button>
          <button className="lanjut" title="Simpan dan lanjut ke kolom berikutnya" aria-label="Lanjut" onPointerDown={(e) => { e.preventDefault(); if (selesai()) { let c = pil.current.c + 1; while (c < 20 && !bolehIsi(c)) c++; fokus(); if (c < 20) { ke(pil.current.r, c); mulaiEdit('ubah'); } else ke(pil.current.r + 1, KG); } }}><ArrowRight size={18} /></button>
        </span>}
        {!edit && dana && <span className={'cipdana ' + dana.s}>{ketDana(dana)}</span>}
        {!edit && ingat && bisaUbah && <button className="pakai" onClick={() => { tulis([{ r: pil.current.r, f: 'sisa_lama', v: ingat.sisa }]); fokus(); }}>Pakai sisa nota {tgl(ingat.tanggal)}: {format(ingat.sisa, 'rp')}</button>}
      </div>
      {adaTampilan && <div className="infofilter"><Filter size={14} /> Menampilkan {lihat!.length} dari {data.filter((d) => d.terisi).length} baris. Urutan asli dan stok tidak berubah.<button onClick={() => terapkanTampilan(KOSONG)}>Hapus filter & urutan</button></div>}
      <div className={'grid' + (beku ? ' beku' : '')} ref={akar} tabIndex={0} role="grid" aria-label={`Lembar ${namaSheet(sheet)}`} aria-rowcount={total + 3} aria-colcount={20} style={gaya}
        onScroll={(e) => { if (kal && performance.now() - bukaKal.current > 250) setKal(null); // geseran karena sel dibuat terlihat tidak menutup kalender
          const y = e.currentTarget.scrollTop; if (Math.abs(y - gulir.atas) >= T || y === 0) setGulir((s) => ({ ...s, atas: y })); }}
        onKeyDown={saatTombol} onPointerDown={tekan} onPointerMove={lintas} onPointerUp={() => { seret.current = null; }} onClick={ketuk}
        onDoubleClick={(e) => { const s = sasaran(e.target); if (s?.r !== undefined && jenisTunjuk.current === 'mouse' && !ed.current) mulaiEdit('ubah'); }}
        onContextMenu={(e) => { if ((e.target as HTMLElement).closest('.editor')) return; e.preventDefault(); if (sasaran(e.target)) setKonteks({ x: e.clientX, y: e.clientY }); }}
        onBlur={(e) => { if (ed.current && !ed.current.bar && !e.currentTarget.contains(e.relatedTarget) && !(e.relatedTarget as HTMLElement | null)?.classList?.contains('isirumus')) { if (document.hasFocus() && !selesai()) setEdit(null); } }}>
        <div className="isi" style={{ width: kiri[20] + W_AKSI, height: T_HURUF + T_KOP + T_JUDUL + total * T }}>
          <div className="huruf" style={{ height: T_HURUF }}>
            <div className="nob pojok" />
            {KOLOM.map((c, i) => <div key={i} data-kol={i} className={`hrf k${c.huruf}` + (i >= q.c1 && i <= q.c2 ? ' pil' : '')}>{c.huruf}<span className="tarik" onPointerDown={tarikLebar(i)} onDoubleClick={(e) => { e.stopPropagation(); const a = lebar.map((l, j) => (j === i ? KOLOM[i].lebar : l)); setLebar(a); localStorage.setItem(kunciLebar, JSON.stringify(a)); }} /></div>)}
            <div className="hrf aksi" />
          </div>
          <div className="kop" style={{ height: T_KOP }}>
            <div className="nob ganda"><span>1</span><span>2</span></div>
            <div className="kopisi"><img src="/mark.png" alt="" height={38} /><img src="/wordmark.png" alt="ANUGRAH JAYA 22" height={18} /><span className="garis" /><div><b>Laporan Penjualan {namaSheet(sheet)}</b><small>Distributor Minyak Kelapa</small></div><div className="petunjuk"><span><i className="isi1" /> Diisi</span><span><i className="oto1" /> Otomatis</span></div></div>
          </div>
          <div className="judul" style={{ height: T_JUDUL, top: T_HURUF }}>
            <div className="nob">3</div>
            {KOLOM.map((c, i) => <div key={i} className={`jdl k${c.huruf}${DIISI.has(c.huruf) ? '' : ' oto'}`} title={c.ket ?? (c.rumus ? `Otomatis: ${c.rumus(4)}` : undefined)}><span>{c.judul}</span>
              <button className={'pilahan' + (tampilan.saring[i] || tampilan.urut?.k === i ? ' on' : '')} aria-label={`Urutkan atau filter ${c.judul}`} onClick={(e) => { if (ed.current && !selesai()) return; const z = e.currentTarget.getBoundingClientRect(); setMenu({ c: i, x: z.left - 100, y: z.bottom + 4 }); }}>{tampilan.saring[i] ? <Filter size={12} /> : tampilan.urut?.k === i ? (tampilan.urut.naik ? <ArrowDownAZ size={13} /> : <ArrowUpAZ size={13} />) : <ChevronDown size={13} />}</button></div>)}
            <div className="jdl aksi">Aksi</div>
          </div>
          <div className="badan">
            {barisTampil.map((r) => {
              const ada = r >= q.r1 && r <= q.r2, ini = r === pilih.r;
              return <BarisGrid key={r} b={di(r)} r={r} no={idx(r) + BARIS_AWAL} atas={r * T} c1={ada ? q.c1 : -1} c2={ada ? q.c2 : -2} aktif={ini ? pilih.c : -1} tepiAtas={r === q.r1} tepiBawah={r === q.r2} cocok={setCocok.has(r)} cocokIni={ini} admin={admin} sheet={sheet} ubah={bisaUbah} aksi={aksi} editor={ini ? editor : null} />;
            })}
          </div>
        </div>
        {!x.siap && <div className="memuat">{g.status === 'offline' ? 'Tidak ada koneksi. Data akan dimuat begitu internet kembali.' : 'Memuat data...'}</div>}
      </div>
      <div className="infosel" aria-live="polite">{jumlah.n > 0 ? <><span>Jumlah: <b>{format(jumlah.s, jumlah.uang ? 'rp' : 'angka')}</b></span><span className="hp0">Rata-rata: <b>{format(Math.round((jumlah.s / jumlah.n) * 100) / 100, jumlah.uang ? 'rp' : 'angka')}</b></span><span className="hp0">Banyak: <b>{jumlah.isi}</b></span></> : <span className="hp0">{data.filter((d) => d.terisi).length} transaksi</span>}</div>

      {kal && edit && k.jenis === 'tanggal' && <Kalender {...kal} nilai={b?.tanggal ?? ''} pilih={(t) => { if (selesai(tgl(t))) { fokus(); tab(false); } }} />}
      {kuitansi && <PanelKuitansi rows={kuitansi} sheet={sheet} tutup={() => { setKuitansi(null); fokus(); }} />}
      {akanHapus && <Dialog judul="Hapus baris ini?" lebar={420} tutup={() => { setAkanHapus(null); fokus(); }}><p><b>{akanHapus.nama ?? '(tanpa nama)'}</b>{akanHapus.tanggal ? `, ${tgl(akanHapus.tanggal)}` : ''}{akanHapus.jual !== null ? `, ${format(akanHapus.jual, 'rp')}` : ''}</p><p className="catatan">Stok dan rekap akan dihitung ulang. Baris masih bisa dikembalikan lewat Undo atau Riwayat.</p><div className="kaki"><button className="polos" onClick={() => { setAkanHapus(null); fokus(); }}>Batal</button><button className="utama merah" autoFocus onClick={() => { hapusSatu(akanHapus); fokus(); }}>Hapus baris</button></div></Dialog>}
      {menu && <MenuKolom {...menu} data={data} nilai={tampilan.saring[menu.c]} tutup={() => { setMenu(null); fokus(); }} urut={(naik) => terapkanTampilan({ ...tampilan, urut: { k: menu.c, naik } })}
        pakai={(s) => { const f = { ...tampilan.saring }; if (s) f[menu.c] = s; else delete f[menu.c]; terapkanTampilan({ ...tampilan, saring: f }); }} />}
      {konteks && <><div className="tirai" onPointerDown={() => setKonteks(null)} onContextMenu={(e) => { e.preventDefault(); setKonteks(null); }} />
        <div className="popmenu" style={{ left: Math.min(konteks.x, innerWidth - 240), top: Math.min(konteks.y, innerHeight - 340) }} onClick={() => setKonteks(null)}>
          <button onClick={() => { fokus(); salinPapan(false); }}>Salin<kbd>Ctrl+C</kbd></button>
          {bisaUbah && <><button onClick={() => { fokus(); salinPapan(true); }}>Potong<kbd>Ctrl+X</kbd></button>
            <button onClick={async () => { fokus(); try { tempelTeks(await navigator.clipboard.readText()); } catch { pesan('Browser tidak mengizinkan. Gunakan Ctrl+V untuk menempel.'); } }}>Tempel<kbd>Ctrl+V</kbd></button><hr />
            <button onClick={() => { sisip('atas'); fokus(); }}>Sisipkan {q.r2 - q.r1 + 1} baris di atas</button>
            <button onClick={() => { sisip('bawah'); fokus(); }}>Sisipkan {q.r2 - q.r1 + 1} baris di bawah</button>
            <button onClick={() => { hapusBaris(); fokus(); }}>Hapus {q.r2 - q.r1 + 1} baris</button>
            <button onClick={() => { kosongkan(); fokus(); }}>Kosongkan isi sel<kbd>Del</kbd></button></>}
          {b?.terisi && <><hr /><button onClick={() => cetakKuitansi(barisPilihan().map(di).filter((r): r is Hitung => !!r))}>Cetak kuitansi</button></>}
          {b && <><hr /><button onClick={() => riwayatBaris(b.id)}>Riwayat baris ini</button></>}
        </div></>}
    </div>
  );
}

/** Urai teks tab-separated dari Excel/Sheets, termasuk sel berkutip yang berisi baris baru. */
function uraiTsv(t: string): string[][] {
  t = t.replace(/\r\n?/g, '\n').replace(/\n$/, '');
  if (!t) return [];
  const m: string[][] = [[]];
  let s = '', kutip = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (kutip) { if (c === '"') { if (t[i + 1] === '"') { s += '"'; i++; } else kutip = false; } else s += c; }
    else if (c === '"' && s === '') kutip = true;
    else if (c === '\t') { m[m.length - 1].push(s); s = ''; }
    else if (c === '\n') { m[m.length - 1].push(s); s = ''; m.push([]); }
    else s += c;
  }
  m[m.length - 1].push(s);
  return m;
}
