'use client';
import { useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { bacaTanggal, hariIni, tgl } from '@/lib/rumus';

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);

/** Kalender pilihan tanggal. `x,y,atas` = tepi kiri, bawah, dan atas elemen pemicunya di layar. */
export function Kalender({ nilai, x, y, atas, min, maks, pilih, hapus }: { nilai: string; x: number; y: number; atas: number; min?: string; maks?: string; pilih(iso: string): void; hapus?(): void }) {
  const h = hariIni(), awal = nilai || h;
  const [b, setB] = useState({ y: +awal.slice(0, 4), m: +awal.slice(5, 7) - 1 });
  const geser = (n: number) => setB(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (m + n + 12) % 12 }));
  const mulai = (new Date(Date.UTC(b.y, b.m, 1)).getUTCDay() + 6) % 7; // Senin di kiri
  const T = 352;
  return (
    <div className="kalender" role="dialog" aria-label="Pilih tanggal" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }} onClick={(e) => e.stopPropagation()}
      style={{ left: Math.max(8, Math.min(x, innerWidth - 300)), top: y + T > innerHeight ? Math.max(8, atas - T) : y + 4 }}>
      <div className="kalatas"><button type="button" aria-label="Bulan sebelumnya" onClick={() => geser(-1)}><ChevronLeft size={19} /></button><b>{BULAN[b.m]} {b.y}</b><button type="button" aria-label="Bulan berikutnya" onClick={() => geser(1)}><ChevronRight size={19} /></button></div>
      <div className="kalgrid">{['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((n) => <small key={n}>{n}</small>)}
        {Array.from({ length: 42 }, (_, i) => { const t = iso(b.y, b.m, i - mulai + 1), luar = +t.slice(5, 7) - 1 !== b.m; return <button type="button" key={t} className={(t === nilai ? 'on' : '') + (t === h ? ' kini' : '') + (luar ? ' luar' : '')} aria-pressed={t === nilai} aria-label={tgl(t)} disabled={(!!min && t < min) || (!!maks && t > maks)} onClick={() => pilih(t)}>{+t.slice(8)}</button>; })}</div>
      <div className="kalbawah">{hapus ? <button type="button" onClick={hapus}>Kosongkan</button> : <span />}<button type="button" disabled={(!!min && h < min) || (!!maks && h > maks)} onClick={() => pilih(h)}>Hari ini</button></div>
    </div>
  );
}

/** Isian tanggal DD/MM/YYYY dengan kalender, pengganti isian tanggal bawaan browser. */
export function Tanggal({ nilai, ubah, min, maks, label, wajib }: { nilai: string; ubah(iso: string): void; min?: string; maks?: string; label?: string; wajib?: boolean }) {
  const [teks, setTeks] = useState<string | null>(null), [buka, setBuka] = useState<{ x: number; y: number; atas: number } | null>(null);
  const el = useRef<HTMLSpanElement>(null);
  const pakai = (v: string) => { setTeks(null); setBuka(null); ubah(v); };
  const simpan = () => { if (teks === null) return; const v = bacaTanggal(teks); if (v === undefined || (v && ((min && v < min) || (maks && v > maks))) || (!v && wajib)) setTeks(null); else pakai(v ?? ''); };
  const lihat = () => { const r = el.current!.getBoundingClientRect(); setBuka({ x: r.left, y: r.bottom, atas: r.top }); };
  return (
    <span className="tanggal" ref={el} onKeyDown={(e) => { if (buka && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setBuka(null); } }}>
      <input value={teks ?? tgl(nilai || null)} placeholder="HH/BB/TTTT" aria-label={label} inputMode="numeric" autoComplete="off" onChange={(e) => setTeks(e.target.value)} onBlur={simpan} onKeyDown={(e) => { if (e.key === 'Enter' && teks !== null) { e.preventDefault(); e.stopPropagation(); simpan(); } }} />
      <button type="button" aria-label={`Buka kalender ${label ?? ''}`} onClick={() => (buka ? setBuka(null) : lihat())}><CalendarDays size={17} /></button>
      {buka && <><div className="tirai kal" onPointerDown={() => setBuka(null)} /><Kalender {...buka} nilai={nilai} min={min} maks={maks} pilih={pakai} hapus={wajib ? undefined : () => pakai('')} /></>}
    </span>
  );
}
