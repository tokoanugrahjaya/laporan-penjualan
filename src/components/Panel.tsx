'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileSpreadsheet, FileText, Pencil, Printer, RotateCcw, UserPlus } from 'lucide-react';
import { angka, bacaAngka, format, hariIni, jumlahKolom, KOLOM, KOLOM_JUMLAH, LABEL_REKAP, NAMA_DANA, namaSheet, type JenisDana, SHEETS, susun, type SheetId } from '@/lib/rumus';
import { GalatApi, minta, type Gudang, type Pengguna } from '@/lib/gudang';
import { Dialog, Sandi } from './Ui';
import { PilihTanggal } from './Rekap';
import { Tanggal } from './Tanggal';

type Umum = { g: Gudang; tutup(): void; pesan(m: string): void };
const waktu = (s: string) => new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(s)).replace(',', '');

async function unduh(url: string, namaBawaan: string) {
  let r: Response;
  try { r = await fetch(url); } catch { throw new GalatApi(0, 'Tidak ada koneksi internet.'); }
  if (!r.ok) throw new GalatApi(r.status, (await r.json().catch(() => null))?.error ?? 'Gagal mengunduh.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = r.headers.get('content-disposition')?.match(/filename="(.+)"/)?.[1] ?? namaBawaan;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

// ---------- Laporan: Excel, PDF, cetak ----------
export function PanelLaporan({ g, sheet, awal, tutup, pesan }: Umum & { sheet: SheetId | 'gabungan'; awal?: [string, string] }) {
  const [mana, setMana] = useState<string>(sheet);
  const [t, setT] = useState<[string, string]>(awal ?? ['', '']);
  const [sibuk, setSibuk] = useState('');
  const [cetak, setCetak] = useState(false);
  const jalan = async (f: 'xlsx' | 'pdf') => {
    setSibuk(f);
    try {
      if (g.antre.length) await g.kirim();
      if (g.antre.length) throw new Error('Masih ada perubahan yang belum terkirim ke server. Tunggu tanda Tersimpan, lalu coba lagi.');
      await unduh(`/api/laporan?${new URLSearchParams({ sheet: mana, dari: t[0], sampai: t[1], format: f })}`, `laporan.${f}`);
    } catch (e: any) { pesan(e.message); }
    setSibuk('');
  };
  const mulaiCetak = async () => {
    setSibuk('cetak');
    const ids = mana === 'gabungan' ? g.p.sheets : [mana as SheetId];
    await Promise.all(ids.map((s) => (g.isi[s].siap ? null : g.buka(s).catch(() => {}))));
    setSibuk('');
    if (ids.some((s) => !g.isi[s].siap)) return pesan('Data cabang belum termuat. Periksa koneksi lalu coba lagi.');
    setCetak(true);
  };
  useEffect(() => {
    if (!cetak) return;
    const id = setTimeout(() => { window.print(); setCetak(false); }, 150);
    return () => clearTimeout(id);
  }, [cetak]);
  return (
    <Dialog judul="Unduh atau cetak laporan" lebar={560} tutup={tutup}>
      <div className="isian">Isi laporan<div className="keping">{[...g.p.sheets, ...(g.p.sheets.length > 1 ? ['gabungan'] : [])].map((s) => <button key={s} aria-pressed={mana === s} onClick={() => setMana(s)}>{s === 'gabungan' ? 'Gabungan' : namaSheet(s)}</button>)}</div></div>
      <div className="isian">Tanggal<PilihTanggal dari={t[0]} sampai={t[1]} ubah={(a, b) => setT([a, b])} /></div>
      <div className="tigatombol">
        <button disabled={!!sibuk} onClick={() => jalan('xlsx')}><FileSpreadsheet size={24} /> {sibuk === 'xlsx' ? 'Menyiapkan...' : 'Excel (.xlsx)'}</button>
        <button disabled={!!sibuk} onClick={() => jalan('pdf')}><FileText size={24} /> {sibuk === 'pdf' ? 'Menyiapkan...' : 'PDF'}</button>
        <button disabled={!!sibuk} onClick={mulaiCetak}><Printer size={24} /> Cetak</button>
      </div>
      {cetak && createPortal(<Cetakan g={g} mana={mana} dari={t[0]} sampai={t[1]} />, document.body)}
    </Dialog>
  );
}

function Cetakan({ g, mana, dari, sampai }: { g: Gudang; mana: string; dari: string; sampai: string }) {
  const ids = mana === 'gabungan' ? g.p.sheets : [mana as SheetId];
  const l = susun(ids.map((id) => ({ id, data: g.isi[id].data })), dari || null, sampai || null);
  const kop = (j: string) => <div className="ckop"><img src="/logo.png" alt="" /><div><b>{j}</b><br />Periode: {l.periode}</div></div>;
  return (
    <div className="cetakan">
      {l.bagian.map((b) => <section key={b.sheet}>{kop(`Laporan Penjualan ${b.nama}`)}
        <table><thead><tr>{KOLOM.map((k) => <th key={k.huruf}>{k.judul}</th>)}</tr></thead>
          <tbody>{b.baris.map((x) => <tr key={x.id}>{KOLOM.map((k) => <td key={k.huruf} className={k.jenis === 'teks' ? 'kiri' : ''}>{angka(x[k.key] as any, k.jenis)}</td>)}</tr>)}
            <tr className="jml">{KOLOM.map((k) => <td key={k.huruf}>{k.huruf === 'G' ? 'TOTAL' : KOLOM_JUMLAH.includes(k.key) ? angka(jumlahKolom(b.baris, k.key), k.jenis) : ''}</td>)}</tr></tbody></table></section>)}
      <section className="crekap">{kop('Rekapitulasi')}<table><thead><tr><th>Ringkasan</th>{l.bagian.map((b) => <th key={b.sheet}>{b.nama}</th>)}{ids.length > 1 && <th>Gabungan</th>}</tr></thead>
        <tbody>{LABEL_REKAP.map((k) => <tr key={k.key}><td className="kiri">{k.label}</td>{l.bagian.map((b) => <td key={b.sheet}>{format(b.rekap[k.key], k.jenis)}</td>)}{ids.length > 1 && <td><b>{format(l.total[k.key], k.jenis)}</b></td>}</tr>)}</tbody></table></section>
    </div>
  );
}

// ---------- Riwayat ----------
const AKSI: Record<string, string> = { tambah: 'Menambah', ubah: 'Mengubah', hapus: 'Menghapus', pulihkan: 'Mengembalikan', modal: 'Mengatur modal per Kg', cadangan: 'Memulihkan cadangan', 'dana-setuju': 'Menyetujui dana', 'dana-tolak': 'Menolak dana', 'dana-batal': 'Membatalkan keputusan dana' };
export function PanelRiwayat({ g, sheet, baris, tutup, pesan }: Umum & { sheet: SheetId; baris?: string }) {
  const [d, setD] = useState<any[] | null>(null), [habis, setHabis] = useState(false), [galat, setGalat] = useState('');
  const muat = async (sebelum?: number) => {
    try {
      const r = await minta(`/api/riwayat?sheet=${sheet}${baris ? `&baris=${baris}` : ''}${sebelum ? `&sebelum=${sebelum}` : ''}`);
      setD((l) => [...(sebelum ? l ?? [] : []), ...r.riwayat]); setHabis(r.riwayat.length < 100);
    } catch (e: any) { setGalat(e.message); }
  };
  useEffect(() => { muat(); }, []);
  const tampil = (f: string, v: any) => (v === null ? 'kosong' : format(v, KOLOM.find((k) => k.field === f)?.jenis ?? 'teks'));
  const kembalikan = (r: any) => {
    g.ubah(sheet, [{ baris: r.baris, hapus: false }], [{ baris: r.baris, hapus: true }]);
    setD((l) => l!.map((x) => (x.baris === r.baris ? { ...x, hapus: false } : x)));
    pesan(`Baris ${r.nama ?? ''} dikembalikan.`);
  };
  return (
    <Dialog judul={baris ? 'Riwayat baris' : `Riwayat perubahan ${namaSheet(sheet)}`} samping tutup={tutup}>
      {galat && <div className="galat">{galat}</div>}
      {!d && !galat && <p className="catatan">Memuat...</p>}
      {d?.length === 0 && <p className="catatan">Belum ada perubahan.</p>}
      <ol className="riwayat">{d?.map((r) => <li key={r.id}>
        <div><b>{AKSI[r.aksi] ?? r.aksi}{r.nama ? ` ${r.nama}` : ''}</b><small>{r.pengguna} · {waktu(r.waktu)}</small></div>
        {r.aksi === 'cadangan' ? <p>Data {waktu(r.rincian.waktu)}, {r.rincian.baris} baris</p> : r.aksi.startsWith('dana-') ? <p>{NAMA_DANA[r.rincian.jenis as JenisDana]} {format(r.rincian.nilai, 'rp')}{r.rincian.alasan ? `: ${r.rincian.alasan}` : ''}</p> : <ul>{Object.entries(r.rincian as Record<string, any>).filter(([, v]) => Array.isArray(v)).map(([f, [a, z]]) => <li key={f}>{KOLOM.find((k) => k.field === f)?.judul}: {r.aksi === 'tambah' ? tampil(f, z) : <><s>{tampil(f, a)}</s> → {tampil(f, z)}</>}</li>)}{r.rincian.mulai && <li>{r.rincian.baris} baris lama ikut diubah</li>}</ul>}
        {r.aksi === 'hapus' && r.hapus && g.p.peran !== 'lihat' && <button className="polos" onClick={() => kembalikan(r)}><RotateCcw size={14} /> Kembalikan baris</button>}
      </li>)}</ol>
      {d && !habis && <button className="polos" onClick={() => muat(d[d.length - 1].id)}>Muat lebih lama</button>}
    </Dialog>
  );
}

// ---------- Modal per Kg ----------
export function PanelModal({ g, sheet, tutup, pesan }: Umum & { sheet: SheetId }) {
  const [s, setS] = useState<SheetId[]>([sheet]);
  const [nilai, setNilai] = useState(g.isi[sheet].modal === null ? '' : String(g.isi[sheet].modal).replace('.', ','));
  const [ikut, setIkut] = useState(false), [mulai, setMulai] = useState(hariIni()), [sibuk, setSibuk] = useState(false), [galat, setGalat] = useState('');
  const simpan = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = bacaAngka(nilai);
    if (typeof n !== 'number' || n < 0) return setGalat('Isi modal per Kg dengan angka, misalnya 17.753');
    setSibuk(true); setGalat('');
    try {
      if (g.antre.length) await g.kirim();
      const r = await minta('/api/modal', { json: { sheets: s, nilai: n, mulai: ikut ? mulai : null } });
      await Promise.all(s.map((x) => g.tarik(x)));
      pesan(`Modal per Kg menjadi ${format(n, 'rp')}.${r.diubah ? ` ${r.diubah} baris ikut diperbarui.` : ''}`); tutup();
    } catch (x: any) { setGalat(x.message); setSibuk(false); }
  };
  return (
    <Dialog judul="Atur modal per Kg (Md)" tutup={tutup}><form onSubmit={simpan}>
      <div className="isian">Cabang<div className="keping">{g.p.sheets.map((x) => <button type="button" key={x} aria-pressed={s.includes(x)} onClick={() => setS(s.includes(x) ? s.filter((y) => y !== x) : [...s, x])}>{namaSheet(x)}</button>)}</div></div>
      <label className="isian">Modal per Kg (Rp)<input inputMode="decimal" value={nilai} onChange={(e) => setNilai(e.target.value)} autoFocus /></label>
      <p className="catatan">Dipakai otomatis untuk setiap baris baru. Baris lama tetap memakai modal saat transaksi itu dicatat.</p>
      <label className="cek"><input type="checkbox" checked={ikut} onChange={(e) => setIkut(e.target.checked)} /> Ubah juga baris yang sudah ada mulai tanggal</label>
      {ikut && <Tanggal label="Mulai tanggal" nilai={mulai} ubah={setMulai} wajib />}
      {galat && <div className="galat" role="alert">{galat}</div>}
      <div className="kaki"><button type="button" className="polos" onClick={tutup}>Batal</button><button className="utama" disabled={sibuk || !s.length}>{sibuk ? 'Menyimpan...' : 'Simpan modal'}</button></div>
    </form></Dialog>
  );
}

// ---------- Pengguna ----------
const PERAN = { admin: 'Admin pusat: semua cabang dan persetujuan dana', operator: 'Operator cabang: isi data cabangnya saja', lihat: 'Pengamat: hanya melihat' } as const;
type Akun = Pengguna & { aktif: boolean };
export function PanelPengguna({ g, tutup, pesan }: Umum) {
  const [d, setD] = useState<Akun[] | null>(null), [galat, setGalat] = useState(''), [sibuk, setSibuk] = useState(false);
  const [f, setF] = useState<(Partial<Akun> & { sandi: string }) | null>(null);
  useEffect(() => { minta('/api/pengguna').then((r) => setD(r.pengguna), (e) => setGalat(e.message)); }, []);
  const simpan = async (e: React.FormEvent) => {
    e.preventDefault(); setSibuk(true); setGalat('');
    try { const r = await minta('/api/pengguna', { json: f }); setD(r.pengguna); pesan(f!.id ? 'Perubahan akun tersimpan.' : `Akun ${f!.username} dibuat.`); setF(null); } catch (x: any) { setGalat(x.message); }
    setSibuk(false);
  };
  if (f) return (
    <Dialog judul={f.id ? `Ubah akun ${f.username}` : 'Tambah pengguna'} tutup={() => { setF(null); setGalat(''); }}><form onSubmit={simpan}>
      <label className="isian">Nama<input value={f.nama ?? ''} onChange={(e) => setF({ ...f, nama: e.target.value })} required /></label>
      <label className="isian">Username / Email<input value={f.username ?? ''} onChange={(e) => setF({ ...f, username: e.target.value })} required autoCapitalize="none" autoComplete="off" /></label>
      <div className="isian">Peran<div className="pilihan" role="radiogroup">{Object.entries(PERAN).map(([k, v]) => <button type="button" role="radio" aria-checked={f.peran === k} key={k} onClick={() => setF({ ...f, peran: k as Akun['peran'] })}><i />{v}</button>)}</div></div>
      {f.peran !== 'admin' && <div className="isian">Cabang yang boleh dibuka<div className="keping">{SHEETS.map((s) => <button type="button" key={s.id} aria-pressed={f.sheets!.includes(s.id)} onClick={() => setF({ ...f, sheets: f.sheets!.includes(s.id) ? f.sheets!.filter((x) => x !== s.id) : [...f.sheets!, s.id] })}>{s.nama}</button>)}</div></div>}
      {f.id ? <label className="isian">Password baru (kosongkan bila tidak diganti)<input type="text" value={f.sandi} minLength={8} onChange={(e) => setF({ ...f, sandi: e.target.value })} autoComplete="off" /></label> : <Sandi label="Password (minimal 8 karakter)" value={f.sandi} onChange={(v) => setF({ ...f, sandi: v })} baru />}
      {f.id && f.id !== g.p.id && <label className="cek"><input type="checkbox" checked={f.aktif} onChange={(e) => setF({ ...f, aktif: e.target.checked })} /> Akun aktif</label>}
      {galat && <div className="galat" role="alert">{galat}</div>}
      <div className="kaki"><button type="button" className="polos" onClick={() => { setF(null); setGalat(''); }}>Batal</button><button className="utama" disabled={sibuk}>Simpan</button></div>
    </form></Dialog>
  );
  return (
    <Dialog judul="Pengguna" lebar={620} tutup={tutup}>
      {galat && <div className="galat">{galat}</div>}
      <ul className="daftar">{d?.map((p) => <li key={p.id} className={p.aktif ? '' : 'mati'}><div><b>{p.nama}</b> <small>{p.username}</small><br /><small>{p.peran === 'admin' ? 'Admin, semua cabang' : `${p.peran === 'operator' ? 'Operator' : 'Pengamat'}, ${p.sheets.map(namaSheet).join(', ')}`}{p.aktif ? '' : ' (nonaktif)'}</small></div><button className="polos" onClick={() => setF({ ...p, sandi: '' })}><Pencil size={14} /> Ubah</button></li>)}</ul>
      <button className="utama" onClick={() => setF({ nama: '', username: '', peran: 'operator', sheets: [], sandi: '' })}><UserPlus size={16} /> Tambah pengguna</button>
    </Dialog>
  );
}

// ---------- Cadangan ----------
export function PanelCadangan({ g, tutup, pesan }: Umum) {
  const [d, setD] = useState<any[] | null>(null), [galat, setGalat] = useState(''), [sibuk, setSibuk] = useState('');
  const [yakin, setYakin] = useState<{ label: string; jalan(): Promise<any> } | null>(null);
  useEffect(() => { minta('/api/cadangan').then((r) => setD(r.cadangan), (e) => setGalat(e.message)); }, []);
  const kerja = async (nama: string, fn: () => Promise<any>) => {
    setSibuk(nama); setGalat('');
    try { const r = await fn(); if (r?.cadangan) setD(r.cadangan); if (r?.baris !== undefined) { await Promise.all(g.p.sheets.map((s) => g.tarik(s))); pesan(`${r.baris} baris dipulihkan.`); } } catch (e: any) { setGalat(e.message); }
    setSibuk(''); setYakin(null);
  };
  if (yakin) return (
    <Dialog judul="Pulihkan data?" tutup={() => setYakin(null)}>
      <p>Isi ketiga sheet akan diganti dengan <b>{yakin.label}</b>. Data yang sekarang disimpan dulu sebagai cadangan “sebelum pemulihan”, jadi langkah ini bisa dibatalkan.</p>
      <div className="kaki"><button className="polos" onClick={() => setYakin(null)}>Batal</button><button className="utama merah" disabled={!!sibuk} onClick={() => kerja('pulih', async () => { if (g.antre.length) await g.kirim(); if (g.antre.length) throw new Error('Masih ada perubahan yang belum terkirim. Tunggu tanda Tersimpan.'); return yakin.jalan(); })}>{sibuk ? 'Memulihkan...' : 'Pulihkan data'}</button></div>
    </Dialog>
  );
  return (
    <Dialog judul="Cadangan data" lebar={620} tutup={tutup}>
      <p className="catatan">Sistem membuat cadangan otomatis setiap hari sebelum perubahan pertama dan menyimpan 30 yang terakhir. Unduh salinannya sesekali dan simpan di luar server.</p>
      <div className="baristombol">
        <button className="utama" disabled={!!sibuk} onClick={() => kerja('buat', async () => { if (g.antre.length) await g.kirim(); return minta('/api/cadangan', { json: { aksi: 'buat' } }); })}>{sibuk === 'buat' ? 'Membuat...' : 'Buat cadangan sekarang'}</button>
        <label className="polos">Pulihkan dari file<input type="file" accept=".gz,application/gzip" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setYakin({ label: `file ${f.name}`, jalan: () => minta('/api/cadangan', { method: 'POST', body: f, headers: { 'Content-Type': 'application/gzip' } }) }); }} /></label>
      </div>
      {galat && <div className="galat" role="alert">{galat}</div>}
      {d?.length === 0 && <p className="catatan">Belum ada cadangan.</p>}
      <ul className="daftar">{d?.map((c) => <li key={c.id}><div><b>{waktu(c.waktu)}</b><br /><small>{c.jenis}, {c.jumlah} baris, oleh {c.pengguna}</small></div>
        <span className="baristombol"><button className="polos" onClick={() => unduh(`/api/cadangan?id=${c.id}`, 'cadangan.json.gz').catch((e) => setGalat(e.message))}><Download size={14} /> Unduh</button>
          <button className="polos" onClick={() => setYakin({ label: `cadangan ${waktu(c.waktu)}`, jalan: () => minta('/api/cadangan', { json: { aksi: 'pulihkan', id: c.id } }) })}><RotateCcw size={14} /> Pulihkan</button></span></li>)}</ul>
    </Dialog>
  );
}

export function PanelSandi({ tutup, pesan }: Umum) {
  const [lama, setLama] = useState(''), [baru, setBaru] = useState(''), [galat, setGalat] = useState('');
  return (
    <Dialog judul="Ganti password" tutup={tutup}><form onSubmit={async (e) => { e.preventDefault(); try { await minta('/api/sandi', { json: { lama, baru } }); pesan('Password diganti. Perangkat lain otomatis keluar.'); tutup(); } catch (x: any) { setGalat(x.message); } }}>
      <Sandi label="Password sekarang" value={lama} onChange={setLama} /><Sandi label="Password baru (minimal 8 karakter)" value={baru} onChange={setBaru} baru />
      {galat && <div className="galat" role="alert">{galat}</div>}
      <div className="kaki"><button type="button" className="polos" onClick={tutup}>Batal</button><button className="utama">Ganti password</button></div>
    </form></Dialog>
  );
}

export function PanelBantuan({ tutup }: { tutup(): void }) {
  const p: [string, string][] = [['Klik dua kali / F2', 'Edit isi sel'], ['Langsung mengetik', 'Mengganti isi sel'], ['Enter', 'Simpan, pindah ke baris bawah'], ['Tab', 'Simpan, pindah ke kolom kanan'], ['Tab lalu Enter', 'Kembali ke kolom awal di baris berikutnya'], ['Tombol panah', 'Pindah sel'], ['Shift + panah', 'Memblok sel'], ['Ctrl + panah', 'Loncat ke ujung data'], ['Ctrl+C / X / V', 'Salin, potong, tempel (termasuk dari Excel)'], ['Ctrl+D', 'Isi dari sel di atasnya'], ['Ctrl+Z / Ctrl+Y', 'Undo / redo'], ['Ctrl+F', 'Cari nama pelanggan'], ['Delete', 'Kosongkan sel'], ['Klik kanan', 'Sisipkan, hapus baris, riwayat']];
  return (
    <Dialog judul="Bantuan" lebar={600} tutup={tutup}>
      <table className="pintasan"><tbody>{p.map(([a, b]) => <tr key={a}><th>{a}</th><td>{b}</td></tr>)}</tbody></table>
      <h3>Aturan perhitungan</h3>
      <ul className="aturan">
        <li>Kolom berjudul <b>kuning</b> dengan sel putih diisi sendiri. Kolom berjudul <b>biru tua</b> dengan sel abu-abu terisi otomatis.</li>
        <li>Ikon printer di kolom Aksi mencetak kuitansi baris itu. Blok beberapa baris dulu untuk mencetak semuanya. Nomor kuitansi bisa dicari atau dipindai barcodenya di kotak pencarian.</li>
        <li>Fee = Harga − Md. TTL Fee = Fee × Kg. Kg = Isi × Jrg. Stok Akhir = Stok Awal − Kg. Harga Jual = Kg × Harga.</li>
        <li>Stok Awal mengikuti Stok Akhir baris di atasnya. Bila ada stok masuk, ketik angka baru; sel menjadi putih dengan segitiga biru. Hapus isinya untuk kembali otomatis.</li>
        <li>Sisa Sekarang = Harga Jual − (Cash + Transfert + Cek/Giro). Total Sisa = Sisa Sekarang + Sisa Nota Lama.</li>
        <li>Tanda segitiga jingga di Sisa Nota Lama berarti pelanggan masih punya sisa dari nota sebelumnya. Selama kosong, sisa itu tetap dihitung sebagai piutang di Rekap. Isi 0 bila sudah lunas.</li>
        <li>Transfert dan Cek/Giro di Cikoneng dan Tasikmalaya menunggu persetujuan admin pusat: kuning = menunggu, hijau = disetujui dan terkunci bagi cabang, merah = ditolak. Bila nominalnya diubah, statusnya kembali menunggu.</li>
        <li>Angka boleh diketik 19700, 19.700, atau hitungan seperti =35*15.</li>
      </ul>
    </Dialog>
  );
}
