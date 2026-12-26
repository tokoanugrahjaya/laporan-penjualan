'use client';
import { useMemo, useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { format, hariIni, LABEL_REKAP, namaSheet, susun, tgl } from '@/lib/rumus';
import type { Gudang } from '@/lib/gudang';
import { Tanggal } from './Tanggal';

export function PilihTanggal({ dari, sampai, ubah }: { dari: string; sampai: string; ubah(d: string, s: string): void }) {
  const h = hariIni(), cepat: [string, string, string][] = [['Hari ini', h, h], ['Bulan ini', h.slice(0, 8) + '01', h], ['Tahun ini', h.slice(0, 5) + '01-01', h], ['Semua', '', '']];
  return (
    <div className="pilihtgl">
      <div className="keping">{cepat.map(([l, a, b]) => <button type="button" key={l} aria-pressed={dari === a && sampai === b} onClick={() => ubah(a, b)}>{l}</button>)}</div>
      <div>Dari <Tanggal label="Dari" nilai={dari} maks={sampai || undefined} ubah={(v) => ubah(v, sampai)} /></div>
      <div>Sampai <Tanggal label="Sampai" nilai={sampai} min={dari || undefined} ubah={(v) => ubah(dari, v)} /></div>
    </div>
  );
}

export function Rekap({ g, versi, laporan }: { g: Gudang; versi: number; laporan(dari: string, sampai: string): void }) {
  const h = hariIni();
  const [t, setT] = useState<[string, string]>([h.slice(0, 8) + '01', h]);
  const siap = g.p.sheets.filter((s) => g.isi[s].siap);
  const l = useMemo(() => susun(siap.map((id) => ({ id, data: g.isi[id].data })), t[0] || null, t[1] || null), [versi, t]);
  const banyak = g.p.sheets.length > 1;
  return (
    <div className="rekap">
      <div className="rekapatas"><div><h1>Rekapitulasi {banyak ? 'gabungan' : namaSheet(g.p.sheets[0])}</h1><p>{l.periode} · {l.total.transaksi} transaksi. Piutang dan stok adalah posisi pada akhir periode.</p></div>
        <button className="utama" onClick={() => laporan(...t)}><FileSpreadsheet size={16} /> Unduh / cetak</button></div>
      <PilihTanggal dari={t[0]} sampai={t[1]} ubah={(a, b) => setT([a, b])} />
      {siap.length < g.p.sheets.length && <p className="catatan">Memuat data cabang...</p>}
      {l.total.tunggu > 0 && <p className="tunggu">{format(l.total.tunggu, 'rp')} dari transfer dan cek/giro cabang <b>belum disetujui pusat</b>. Nilai itu sudah ikut dihitung sebagai pembayaran di angka berikut.</p>}
      <dl className="kartu">{LABEL_REKAP.filter((k) => k.key !== 'tunggu').map((k) => <div key={k.key} className={k.key === 'piutang' ? 'merah' : k.key === 'jual' ? 'navy' : ''}><dt>{k.label}</dt><dd>{format(l.total[k.key], k.jenis) || '-'}</dd></div>)}</dl>
      {banyak && <section><h2>Per cabang</h2><div className="gulirx"><table><thead><tr><th>Ringkasan</th>{l.bagian.map((b) => <th key={b.sheet}>{b.nama}</th>)}<th>Gabungan</th></tr></thead>
        <tbody>{LABEL_REKAP.map((k) => <tr key={k.key}><th>{k.label}</th>{l.bagian.map((b) => <td key={b.sheet}>{format(b.rekap[k.key], k.jenis) || '-'}</td>)}<td><b>{format(l.total[k.key], k.jenis) || '-'}</b></td></tr>)}</tbody></table></div></section>}
      <div className="duakolom">
        <section><h2>Rekap harian</h2>{l.harian.length ? <div className="gulirx tinggi"><table><thead><tr><th>Tanggal</th>{banyak && <th>Cabang</th>}<th>Nota</th><th>Kg</th><th>Penjualan</th><th>Cash</th><th>Transfer</th><th>Cek/Giro</th><th>Fee</th></tr></thead>
          <tbody>{l.harian.map((d) => <tr key={d.tanggal + d.sheet}><th>{tgl(d.tanggal)}</th>{banyak && <td className="kiri">{namaSheet(d.sheet)}</td>}<td>{d.transaksi}</td><td>{format(d.kg, 'desimal')}</td><td>{format(d.jual, 'rp')}</td><td>{format(d.cash, 'rp')}</td><td>{format(d.transfer, 'rp')}</td><td>{format(d.giro, 'rp')}</td><td>{format(d.fee, 'rp')}</td></tr>)}</tbody></table></div> : <p className="catatan">Belum ada transaksi pada periode ini.</p>}</section>
        <section><h2>Piutang pelanggan</h2>{l.piutang.length ? <div className="gulirx tinggi"><table><thead><tr><th>Nama</th>{banyak && <th>Cabang</th>}<th>Nota terakhir</th><th>Sisa</th></tr></thead>
          <tbody>{l.piutang.map((p, i) => <tr key={i}><th>{p.nama}</th>{banyak && <td className="kiri">{namaSheet(p.sheet)}</td>}<td>{tgl(p.tanggal)}</td><td className={p.sisa < 0 ? 'neg' : ''}>{format(p.sisa, 'rp')}</td></tr>)}</tbody></table></div> : <p className="catatan">Tidak ada piutang.</p>}</section>
      </div>
    </div>
  );
}
