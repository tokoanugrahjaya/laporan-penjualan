'use client';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowDownAZ, ArrowUpAZ, BadgeCheck, BarChart3, ChevronDown, ChevronUp, CircleCheck, CloudOff, FileSpreadsheet, FilterX, History, LogOut, Minus, Plus, Printer, Redo2, RefreshCw, Search, Trash2, Undo2, UserRound, Wallet, X } from 'lucide-react';
import { namaSheet, PUSAT, type SheetId } from '@/lib/rumus';
import { GalatApi, Gudang, minta, type Pengguna } from '@/lib/gudang';
import { Lembar, type Kendali } from './Lembar';
import { Masuk } from './Masuk';
import { Dialog, Menu } from './Ui';
import { Rekap } from './Rekap';
import { daftarDana, Persetujuan } from './Persetujuan';
import { PanelBantuan, PanelCadangan, PanelLaporan, PanelModal, PanelPengguna, PanelRiwayat, PanelSandi } from './Panel';

const simpanan = {
  ambil: (k: string) => { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } },
  isi: (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* abaikan */ } },
};

export default function Aplikasi() {
  const [t, setT] = useState<{ s: 'muat' | 'setup' | 'masuk' | 'galat'; m?: string } | { s: 'buka'; p: Pengguna }>({ s: 'muat' });
  const cek = useCallback(async () => {
    setT({ s: 'muat' });
    try {
      const r = await minta('/api/sesi');
      if (r.pengguna) { simpanan.isi('aj:saya', r.pengguna); setT({ s: 'buka', p: r.pengguna }); }
      else setT({ s: r.setup ? 'setup' : 'masuk' });
    } catch (e) {
      const saya = simpanan.ambil('aj:saya');
      // Offline: buka data terakhir di perangkat ini, perubahan dikirim saat internet kembali.
      if (e instanceof GalatApi && e.status === 0 && saya) setT({ s: 'buka', p: saya });
      else setT({ s: 'galat', m: (e as Error).message });
    }
  }, []);
  useEffect(() => {
    cek();
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, [cek]);
  if (t.s === 'buka') return <Ruang key={t.p.id} p={t.p} keluar={() => { simpanan.isi('aj:saya', null); setT({ s: 'masuk' }); }} />;
  if (t.s === 'masuk' || t.s === 'setup') return <Masuk setup={t.s === 'setup'} selesai={(p) => { simpanan.isi('aj:saya', p); setT({ s: 'buka', p }); }} />;
  return <main className="masuk"><div className="tunggu"><img src="/logo.png" alt="ANUGRAH JAYA 22" width={170} />{t.s === 'muat' ? <p>Membuka...</p> : <><div className="galat">{'m' in t && t.m}</div><button className="utama" onClick={cek}>Coba lagi</button></>}</div></main>;
}

type Panel = { j: 'laporan'; awal?: [string, string] } | { j: 'riwayat'; baris?: string } | { j: 'modal' | 'pengguna' | 'cadangan' | 'sandi' | 'bantuan' };

function Ruang({ p, keluar }: { p: Pengguna; keluar(): void }) {
  const [g] = useState(() => new Gudang(p));
  const versi = useSyncExternalStore(g.langganan, g.ambilVersi, g.ambilVersi);
  const kunciUi = `aj:ui:${p.id}`;
  const [ui, setUi] = useState(() => ({ tab: p.sheets[0] as SheetId | 'rekap' | 'dana', zoom: 1, beku: true, lewati: false, ...(simpanan.ambil(kunciUi) ?? {}) }));
  const adaDana = p.sheets.some((s) => s !== PUSAT);
  const tab: SheetId | 'rekap' | 'dana' = ui.tab === 'rekap' || (ui.tab === 'dana' && adaDana) || p.sheets.includes(ui.tab) ? ui.tab : p.sheets[0];
  const ubahUi = (o: Partial<typeof ui>) => setUi((u: typeof ui) => { const n = { ...u, ...o }; simpanan.isi(kunciUi, n); return n; });
  const [panel, setPanel] = useState<Panel | null>(null);
  const [menu, setMenu] = useState('');
  const [cari, setCari] = useState(''), [temu, setTemu] = useState({ ada: 0, ke: 0 });
  const [pesan, setPesan] = useState<{ m: string; n: number } | null>(null);
  const k = useRef<Kendali>(null), kotakCari = useRef<HTMLInputElement>(null);
  const beri = useCallback((m: string) => setPesan((l) => ({ m, n: (l?.n ?? 0) + 1 })), []);
  const admin = p.peran === 'admin', ubah = p.peran !== 'lihat', lembar = tab !== 'rekap' && tab !== 'dana';

  useEffect(() => { g.onPesan = beri; g.mulai(); return () => g.berhenti(); }, [g, beri]);
  useEffect(() => { for (const s of lembar && !admin ? [tab as SheetId] : p.sheets) g.buka(s).catch(() => {}); }, [tab, g]);
  // Admin melihat jumlah yang menunggu; cabang melihat jumlah yang ditolak dan harus diperbaiki.
  const dana = useMemo(() => (adaDana ? daftarDana(g).filter((x) => x.d.s === (admin ? 'menunggu' : 'tolak')).length : 0), [versi]);
  useEffect(() => { document.title = `${dana ? `(${dana}) ` : ''}ANUGRAH JAYA – Laporan Penjualan`; }, [dana]);
  useEffect(() => { if (!pesan) return; const i = setTimeout(() => setPesan(null), 5000); return () => clearTimeout(i); }, [pesan]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog')) return;
      if (e.key.toLowerCase() === 'f' && lembar) { e.preventDefault(); kotakCari.current?.focus(); kotakCari.current?.select(); }
      if (e.key.toLowerCase() === 'p') { e.preventDefault(); setPanel({ j: 'laporan' }); }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [lembar]);

  const tutup = () => { setPanel(null); setTimeout(() => k.current?.fokus(), 0); };
  const [yakinKeluar, setYakinKeluar] = useState(false);
  const logout = async (paksa = false) => {
    setYakinKeluar(false);
    if (g.antre.length) await g.kirim();
    if (g.antre.length && !paksa) return setYakinKeluar(true);
    try { await minta('/api/sesi', { method: 'DELETE' }); }
    catch (e: any) { if (e.status === 0) return beri('Tidak ada koneksi. Sambungkan internet dulu untuk keluar dengan aman.'); }
    g.berhenti(); await g.bersihkan(); keluar();
  };
  const lakukan = (f: (k: Kendali) => void) => () => { if (k.current) { f(k.current); k.current.fokus(); } };
  const cariLagi = (d: 1 | -1) => dispatchEvent(new CustomEvent('aj-cari', { detail: d }));
  const setZoom = (z: number) => ubahUi({ zoom: Math.max(0.6, Math.min(1.6, Math.round(z * 10) / 10)) });
  const M = (id: string) => ({ buka: menu === id, setBuka: (b: boolean) => setMenu(b ? id : '') });
  const jam = g.terakhir && new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(g.terakhir);

  return (
    <div className="ruang">
      <header className="atas">
        <div className="merek"><img src="/mark.png" alt="" height={34} /><div><img src="/wordmark.png" alt="ANUGRAH JAYA 22" height={15} /><small>Sistem Informasi Laporan Penjualan</small></div></div>
        <div className="cari" hidden={!lembar}><Search size={16} /><input ref={kotakCari} placeholder="Cari nama pelanggan" title="Ctrl+F" aria-label="Cari nama pelanggan" value={cari} onChange={(e) => setCari(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); cariLagi(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') { setCari(''); k.current?.fokus(); } }} />
          {cari && <><small>{temu.ada ? `${temu.ke}/${temu.ada}` : 'Tidak ada'}</small><button aria-label="Sebelumnya" onClick={() => cariLagi(-1)}><ChevronUp size={16} /></button><button aria-label="Berikutnya" onClick={() => cariLagi(1)}><ChevronDown size={16} /></button><button aria-label="Hapus pencarian" onClick={() => { setCari(''); k.current?.fokus(); }}><X size={15} /></button></>}</div>
        <div className={'status ' + g.status} role="status">
          {g.status === 'tersimpan' ? <CircleCheck size={19} /> : g.status === 'menyimpan' ? <RefreshCw size={17} className="putar" /> : <CloudOff size={18} />}
          <div><b>{g.status === 'tersimpan' ? 'Tersimpan' : g.status === 'menyimpan' ? 'Menyimpan...' : g.status === 'sesi' ? 'Perlu masuk lagi' : 'Offline'}</b><small>{g.status === 'offline' ? (g.antre.length ? `${g.antre.length} perubahan aman di perangkat` : 'Menunggu koneksi') : jam ? `Terakhir ${jam}` : 'Otomatis'}</small></div>
        </div>
        <Menu {...M('akun')} kanan label={<><UserRound size={18} /><span className="hp0">{p.nama}</span><ChevronDown size={14} /></>}>
          <div className="menukepala">{p.nama}<small>{p.peran === 'admin' ? 'Admin' : p.peran === 'operator' ? 'Operator' : 'Pengamat'}</small></div>
          {admin && <button onClick={() => setPanel({ j: 'pengguna' })}>Kelola pengguna</button>}
          <button onClick={() => setPanel({ j: 'sandi' })}>Ganti password</button><hr /><button onClick={() => logout()}>Keluar</button>
        </Menu>
        <button className="keluar hp0" onClick={() => logout()}><LogOut size={16} /> Keluar</button>
      </header>

      <nav className="menubar">
        <Menu {...M('file')} label="File"><button onClick={() => setPanel({ j: 'laporan' })}>Unduh Excel / PDF</button><button onClick={() => setPanel({ j: 'laporan' })}>Cetak laporan<kbd>Ctrl+P</kbd></button>{admin && <><hr /><button onClick={() => setPanel({ j: 'cadangan' })}>Cadangan dan pemulihan</button></>}{lembar && <button onClick={() => setPanel({ j: 'riwayat' })}>Riwayat perubahan</button>}</Menu>
        {lembar && <>
          <Menu {...M('edit')} label="Edit">{ubah && <><button onClick={lakukan((k) => k.undo())}>Undo<kbd>Ctrl+Z</kbd></button><button onClick={lakukan((k) => k.redo())}>Redo<kbd>Ctrl+Y</kbd></button><hr /><button onClick={lakukan((k) => k.potong())}>Potong<kbd>Ctrl+X</kbd></button></>}<button onClick={lakukan((k) => k.salin())}>Salin<kbd>Ctrl+C</kbd></button>{ubah && <><button onClick={lakukan((k) => k.tempel())}>Tempel<kbd>Ctrl+V</kbd></button><button onClick={lakukan((k) => k.kosongkan())}>Kosongkan sel<kbd>Del</kbd></button></>}</Menu>
          {ubah && <Menu {...M('sisip')} label="Baris"><button onClick={lakukan((k) => k.sisip('atas'))}>Sisipkan di atas</button><button onClick={lakukan((k) => k.sisip('bawah'))}>Sisipkan di bawah</button><hr /><button onClick={lakukan((k) => k.hapusBaris())}>Hapus baris terpilih</button></Menu>}
          <Menu {...M('data')} label="Data"><button onClick={lakukan((k) => k.urutkan(true))}>Urutkan kolom ini naik</button><button onClick={lakukan((k) => k.urutkan(false))}>Urutkan kolom ini turun</button><button onClick={lakukan((k) => k.hapusTampilan())}>Hapus filter dan urutan</button>{admin && <><hr /><button onClick={() => setPanel({ j: 'modal' })}>Atur modal per Kg (Md)</button></>}</Menu>
          <Menu {...M('lihat')} label="Lihat"><button onClick={() => ubahUi({ beku: !ui.beku })}>{ui.beku ? '✓ ' : ''}Bekukan kolom No dan Nama</button><button onClick={() => ubahUi({ lewati: !ui.lewati })}>{ui.lewati ? '✓ ' : ''}Tab melewati kolom rumus</button><hr /><button onClick={() => setZoom(ui.zoom + 0.1)}>Perbesar</button><button onClick={() => setZoom(ui.zoom - 0.1)}>Perkecil</button><button onClick={() => setZoom(1)}>Ukuran normal (100%)</button></Menu>
        </>}
        <button className="menulabel" onClick={() => setPanel({ j: 'bantuan' })}>Bantuan</button>
      </nav>

      {lembar && <div className="alat" role="toolbar" aria-label="Alat">
        {ubah && <><button title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!g.isi[tab].undo.length} onClick={lakukan((k) => k.undo())}><Undo2 size={18} /></button><button title="Redo (Ctrl+Y)" aria-label="Redo" disabled={!g.isi[tab].redo.length} onClick={lakukan((k) => k.redo())}><Redo2 size={18} /></button></>}
        <button title="Cetak (Ctrl+P)" aria-label="Cetak" onClick={() => setPanel({ j: 'laporan' })}><Printer size={18} /></button><i />
        {ubah && <><button className="teks" onClick={lakukan((k) => k.sisip('bawah'))}><Plus size={17} /> Baris</button><button className="teks" onClick={lakukan((k) => k.hapusBaris())}><Trash2 size={16} /> Hapus baris</button><i /></>}
        <button title="Urutkan naik" aria-label="Urutkan naik" onClick={lakukan((k) => k.urutkan(true))}><ArrowDownAZ size={18} /></button><button title="Urutkan turun" aria-label="Urutkan turun" onClick={lakukan((k) => k.urutkan(false))}><ArrowUpAZ size={18} /></button><button title="Hapus filter dan urutan" aria-label="Hapus filter dan urutan" onClick={lakukan((k) => k.hapusTampilan())}><FilterX size={18} /></button><i />
        {admin && <button className="teks" onClick={() => setPanel({ j: 'modal' })}><Wallet size={17} /> Modal {g.isi[tab].modal === null ? 'belum diisi' : `Rp ${g.isi[tab].modal!.toLocaleString('id-ID')}`}</button>}
        <button className="teks" onClick={() => setPanel({ j: 'riwayat' })}><History size={17} /> Riwayat</button>
        <button className="teks" onClick={() => setPanel({ j: 'laporan' })}><FileSpreadsheet size={17} /> Laporan</button>
      </div>}

      {lembar ? <Lembar key={tab} ref={k} g={g} sheet={tab} zoom={ui.zoom} beku={ui.beku} lewati={ui.lewati} cari={cari} pesan={beri} onCari={setTemu} riwayatBaris={(id) => setPanel({ j: 'riwayat', baris: id })} />
        : tab === 'dana' ? <Persetujuan g={g} versi={versi} pesan={beri} /> : <Rekap g={g} versi={versi} laporan={(a, b) => setPanel({ j: 'laporan', awal: [a, b] })} />}

      <footer className="bawah">
        <div className="tabs" role="tablist">{p.sheets.map((s) => <button key={s} role="tab" aria-selected={tab === s} onClick={() => { setCari(''); ubahUi({ tab: s }); }}>{namaSheet(s)}</button>)}{adaDana && <button role="tab" aria-selected={tab === 'dana'} onClick={() => { setCari(''); ubahUi({ tab: 'dana' }); }}><BadgeCheck size={15} /> {admin ? 'Persetujuan' : 'Status Dana'}{dana > 0 && <span className="lencana">{dana}</span>}</button>}<button role="tab" aria-selected={tab === 'rekap'} onClick={() => { setCari(''); ubahUi({ tab: 'rekap' }); }}><BarChart3 size={15} /> Rekap</button></div>
        {lembar && <div className="zoom"><button aria-label="Perkecil" onClick={() => setZoom(ui.zoom - 0.1)}><Minus size={15} /></button><span>{Math.round(ui.zoom * 100)}%</span><button aria-label="Perbesar" onClick={() => setZoom(ui.zoom + 0.1)}><Plus size={15} /></button></div>}
      </footer>

      {pesan && <div className="pesan" role="alert" key={pesan.n}>{pesan.m}</div>}
      {yakinKeluar && <Dialog judul="Keluar sekarang?" lebar={440} tutup={() => setYakinKeluar(false)}><p>Masih ada perubahan yang belum terkirim ke server. Perubahan itu tetap tersimpan di perangkat ini dan dikirim saat Anda masuk lagi di sini.</p><div className="kaki"><button className="polos" onClick={() => setYakinKeluar(false)}>Batal</button><button className="utama merah" onClick={() => logout(true)}>Keluar</button></div></Dialog>}
      {panel?.j === 'laporan' && <PanelLaporan g={g} sheet={lembar ? tab : p.sheets.length > 1 ? 'gabungan' : p.sheets[0]} awal={panel.awal} tutup={tutup} pesan={beri} />}
      {panel?.j === 'riwayat' && lembar && <PanelRiwayat g={g} sheet={tab} baris={panel.baris} tutup={tutup} pesan={beri} />}
      {panel?.j === 'modal' && lembar && <PanelModal g={g} sheet={tab} tutup={tutup} pesan={beri} />}
      {panel?.j === 'pengguna' && <PanelPengguna g={g} tutup={tutup} pesan={beri} />}
      {panel?.j === 'cadangan' && <PanelCadangan g={g} tutup={tutup} pesan={beri} />}
      {panel?.j === 'sandi' && <PanelSandi g={g} tutup={tutup} pesan={beri} />}
      {panel?.j === 'bantuan' && <PanelBantuan tutup={tutup} />}
      {g.status === 'sesi' && <Masuk setup={false} ulang={p.username} selesai={(n) => { simpanan.isi('aj:saya', n); if (n.id !== p.id) location.reload(); else { g.status = 'menyimpan'; g.kirim(); } }} />}
    </div>
  );
}
