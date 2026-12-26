'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import JsBarcode from 'jsbarcode';
import { Printer } from 'lucide-react';
import { angka, format, namaSheet, statusDana, tgl, type Hitung, type SheetId } from '@/lib/rumus';
import { lunas, namaToko, nomorKuitansi, terbilang } from '@/lib/kuitansi';
import { Dialog } from './Ui';

function Barcode({ isi }: { isi: string }) {
  const s = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => { JsBarcode(s.current, isi, { format: 'CODE128', width: 1.4, height: 34, displayValue: false, margin: 0 }); }, [isi]);
  return <svg ref={s} role="img" aria-label={`Barcode ${isi}`} />;
}

/** Satu lembar kuitansi. Md, Fee, dan stok sengaja tidak ditampilkan karena ini untuk pelanggan. */
function Lembaran({ b, sheet }: { b: Hitung; sheet: SheetId }) {
  const no = nomorKuitansi(sheet, b);
  const ket = (j: 'transfer' | 'giro') => { const d = statusDana(sheet, b, j); return d?.s === 'menunggu' ? ' (menunggu verifikasi)' : d?.s === 'tolak' ? ' (belum diterima)' : ''; };
  const bayar = [['Cash', b.cash], ['Transfer' + ket('transfer'), b.transfer], ['Cek/Giro' + ket('giro'), b.giro]].filter((x) => x[1]) as [string, number][];
  return (
    <article className="ktn">
      <header><img src="/logo.png" alt="ANUGRAH JAYA 22" /><div><b>Distributor Minyak Kelapa</b><br />{namaToko(sheet, namaSheet(sheet))}</div>
        <div className="ktnno"><h3>KUITANSI</h3>{no}<br />Tanggal {tgl(b.tanggal) || '-'}</div></header>
      <p className="ktnnama">Pelanggan: <b>{b.nama}</b></p>
      {b.jual !== null && <table><thead><tr><th>Barang</th><th>Isi/Jrg (Kg)</th><th>Jrg</th><th>Total Kg</th><th>Harga/Kg</th><th>Jumlah</th></tr></thead>
        <tbody><tr><td>Minyak kelapa</td><td>{angka(b.isi, 'desimal')}</td><td>{angka(b.jrg, 'angka')}</td><td>{angka(b.kg, 'desimal')}</td><td>{format(b.harga, 'rp')}</td><td><b>{format(b.jual, 'rp')}</b></td></tr></tbody></table>}
      <div className="ktnbawah">
        <div><p className="ktnbilang">Terbilang: <i>{terbilang(b.jual ?? (b.cash ?? 0) + (b.transfer ?? 0) + (b.giro ?? 0))}</i></p>
          <div className="ktnkode"><Barcode isi={no} /><small>{no}</small></div></div>
        <dl>{bayar.length ? bayar.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{format(v, 'rp')}</dd></div>) : <div><dt>Pembayaran</dt><dd>Rp -</dd></div>}
          {b.sisa !== null && <div><dt>{b.sisa < 0 ? 'Kelebihan bayar' : 'Sisa nota ini'}</dt><dd>{format(Math.abs(b.sisa), 'rp')}</dd></div>}
          {b.sisa_lama !== null && <div><dt>Sisa nota lama</dt><dd>{format(b.sisa_lama, 'rp')}</dd></div>}
          <div className="ktntotal"><dt>Total sisa</dt><dd>{lunas(sheet, b) ? 'LUNAS' : format(b.total ?? 0, 'rp')}</dd></div></dl>
        <div className="ktnttd">Penerima<span /></div><div className="ktnttd">Hormat kami<span /></div>
      </div>
    </article>
  );
}

export function PanelKuitansi({ rows, sheet, tutup }: { rows: Hitung[]; sheet: SheetId; tutup(): void }) {
  const [salinan, setSalinan] = useState(1), [cetak, setCetak] = useState(false);
  const semua = rows.flatMap((b) => Array<Hitung>(salinan).fill(b));
  const halaman = Array.from({ length: Math.ceil(semua.length / 3) }, (_, i) => semua.slice(i * 3, i * 3 + 3));
  useEffect(() => {
    if (!cetak) return;
    let batal = false;
    (async () => {
      await Promise.all([...document.querySelectorAll<HTMLImageElement>('.cetakan img')].map((i) => i.decode().catch(() => {})));
      if (!batal) { window.print(); setCetak(false); }
    })();
    return () => { batal = true; };
  }, [cetak]);
  return (
    <Dialog judul={rows.length > 1 ? `Cetak ${rows.length} kuitansi` : `Kuitansi ${rows[0].nama}`} lebar={660} tutup={tutup}>
      <div className="pratinjau"><Lembaran b={rows[0]} sheet={sheet} /></div>
      {rows.length > 1 && <p className="catatan">Contoh di atas adalah kuitansi pertama dari {rows.length}.</p>}
      <div className="isian" style={{ marginTop: 14 }}>Salinan per transaksi<div className="keping">{[1, 2, 3].map((n) => <button key={n} aria-pressed={salinan === n} onClick={() => setSalinan(n)}>{n}</button>)}</div></div>
      <p className="catatan">Kertas A4, 3 kuitansi per lembar dengan garis potong. Terpakai {halaman.length} lembar.</p>
      <div className="kaki"><button className="polos" onClick={tutup}>Batal</button><button className="utama" disabled={cetak} onClick={() => setCetak(true)}><Printer size={17} /> Cetak</button></div>
      {cetak && createPortal(<div className="cetakan kuitansi"><style>{'@page{size:A4 portrait;margin:0}'}</style>{halaman.map((h, i) => <div className="ktnhal" key={i}>{h.map((b, j) => <Lembaran key={j} b={b} sheet={sheet} />)}</div>)}</div>, document.body)}
    </Dialog>
  );
}
