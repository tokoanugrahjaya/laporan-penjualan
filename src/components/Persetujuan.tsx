'use client';
import { useMemo, useState } from 'react';
import { Check, Clock, RotateCcw, X } from 'lucide-react';
import { format, NAMA_DANA, namaSheet, PUSAT, statusDana, tgl, type Hitung, type JenisDana, type SheetId, type StatusDana } from '@/lib/rumus';
import { minta, type Gudang } from '@/lib/gudang';
import { Dialog } from './Ui';

const waktu = (s: string | null) => (s ? new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(s)).replace(',', '') : '');
export const ketDana = (d: StatusDana) => d.s === 'menunggu' ? 'Menunggu persetujuan pusat' : d.s === 'setuju' ? `Disetujui ${d.oleh ?? ''} ${waktu(d.waktu)}` : `Ditolak: ${d.catatan ?? ''}`;

interface Dana { sheet: SheetId; b: Hitung; jenis: JenisDana; d: StatusDana }
export function daftarDana(g: Gudang): Dana[] {
  const a: Dana[] = [];
  for (const sheet of g.p.sheets) if (sheet !== PUSAT) for (const b of g.isi[sheet].data) for (const jenis of ['transfer', 'giro'] as const) { const d = statusDana(sheet, b, jenis); if (d) a.push({ sheet, b, jenis, d }); }
  return a;
}
const JUDUL = { menunggu: 'Menunggu', tolak: 'Ditolak', setuju: 'Disetujui' } as const;

/** Admin pusat memutuskan dana masuk; cabang hanya melihat statusnya. */
export function Persetujuan({ g, versi, pesan }: { g: Gudang; versi: number; pesan(m: string): void }) {
  const admin = g.p.peran === 'admin';
  const [s, setS] = useState<StatusDana['s']>('menunggu'), [sibuk, setSibuk] = useState(''), [tolak, setTolak] = useState<Dana | null>(null), [alasan, setAlasan] = useState('');
  const semua = useMemo(() => daftarDana(g), [versi]);
  const isi = semua.filter((x) => x.d.s === s).sort((a, b) => s === 'menunggu' ? (a.b.tanggal ?? '').localeCompare(b.b.tanggal ?? '') : (b.d.waktu ?? '').localeCompare(a.d.waktu ?? ''));
  const jumlah = isi.reduce((n, x) => n + (x.b[x.jenis] ?? 0), 0);
  const putus = async (x: Dana, status: 'setuju' | 'tolak' | 'batal') => {
    setSibuk(x.b.id + x.jenis);
    try {
      await minta('/api/persetujuan', { json: { baris: x.b.id, jenis: x.jenis, nilai: x.b[x.jenis], status, alasan: status === 'tolak' ? alasan : null } });
      pesan(`${NAMA_DANA[x.jenis]} ${x.b.nama ?? ''} ${format(x.b[x.jenis], 'rp')} ${status === 'setuju' ? 'disetujui' : status === 'tolak' ? 'ditolak' : 'kembali menunggu'}.`);
      setTolak(null); setAlasan('');
    } catch (e: any) { pesan(e.message); }
    await g.tarik(x.sheet).catch(() => {});
    setSibuk('');
  };
  return (
    <div className="rekap">
      <h1>{admin ? 'Persetujuan dana masuk' : 'Status transfer dan cek/giro'}</h1>
      <p>{admin ? 'Cocokkan setiap transaksi dengan mutasi rekening. Setujui hanya bila dananya sudah masuk.' : 'Admin pusat memeriksa rekening, lalu menyetujui atau menolak. Bila ditolak, perbaiki nominalnya di lembar cabang.'}</p>
      <div className="keping" style={{ margin: '16px 0' }}>{(['menunggu', 'tolak', 'setuju'] as const).map((k) => <button key={k} aria-pressed={s === k} onClick={() => setS(k)}>{JUDUL[k]} ({semua.filter((x) => x.d.s === k).length})</button>)}</div>
      {!isi.length ? <p className="catatan">{s === 'menunggu' ? 'Tidak ada yang menunggu persetujuan.' : 'Belum ada data.'}</p> : <>
        <p className="catatan">Jumlah: <b>{format(jumlah, 'rp')}</b></p>
        <ul className="dana">{isi.slice(0, 200).map((x) => <li key={x.b.id + x.jenis}>
          <div className="danainfo"><b>{x.b.nama ?? '(tanpa nama)'}</b><small>{namaSheet(x.sheet)}, {tgl(x.b.tanggal) || 'tanpa tanggal'}. Harga jual {format(x.b.jual, 'rp') || '-'}</small>{x.d.s !== 'menunggu' && <small className={x.d.s === 'tolak' ? 'neg' : ''}>{ketDana(x.d)}</small>}</div>
          <div className="dananilai"><small>{NAMA_DANA[x.jenis]}</small><b>{format(x.b[x.jenis], 'rp')}</b></div>
          {admin ? <div className="danaaksi">{x.d.s === 'menunggu' ? <><button className="utama hijau" disabled={!!sibuk} onClick={() => putus(x, 'setuju')}><Check size={17} /> {sibuk === x.b.id + x.jenis ? 'Memproses...' : 'Setujui'}</button><button className="polos" disabled={!!sibuk} onClick={() => setTolak(x)}><X size={16} /> Tolak</button></> : <button className="polos" disabled={!!sibuk} onClick={() => putus(x, 'batal')}><RotateCcw size={14} /> Batalkan keputusan</button>}</div>
            : x.d.s === 'menunggu' && <Clock size={18} aria-label="Menunggu" />}
        </li>)}</ul>{isi.length > 200 && <p className="catatan">Menampilkan 200 dari {isi.length}.</p>}</>}
      {tolak && <Dialog judul="Tolak dana ini?" tutup={() => setTolak(null)}><form onSubmit={(e) => { e.preventDefault(); putus(tolak, 'tolak'); }}>
        <p>{NAMA_DANA[tolak.jenis]} <b>{tolak.b.nama}</b> sebesar <b>{format(tolak.b[tolak.jenis], 'rp')}</b>, cabang {namaSheet(tolak.sheet)}.</p><br />
        <label className="isian">Alasan (dilihat cabang)<input value={alasan} onChange={(e) => setAlasan(e.target.value)} required maxLength={300} autoFocus placeholder="Contoh: dana belum masuk rekening" /></label>
        <div className="kaki"><button type="button" className="polos" onClick={() => setTolak(null)}>Batal</button><button className="utama merah" disabled={!!sibuk}>Tolak dana</button></div>
      </form></Dialog>}
    </div>
  );
}
