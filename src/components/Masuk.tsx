'use client';
import { useState } from 'react';
import { minta, type Pengguna } from '@/lib/gudang';
import { Sandi } from './Ui';

export function Masuk({ setup, selesai, ulang }: { setup: boolean; selesai(p: Pengguna): void; ulang?: string }) {
  const [f, setF] = useState({ username: ulang ?? '', sandi: '', nama: '', kunci: '' });
  const [galat, setGalat] = useState(''), [sibuk, setSibuk] = useState(false);
  const isi = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const kirim = async (e: React.FormEvent) => {
    e.preventDefault(); setSibuk(true); setGalat('');
    try {
      if (setup) await minta('/api/setup', { json: f });
      const r = setup ? await minta('/api/sesi') : await minta('/api/sesi', { json: { username: f.username, sandi: f.sandi } });
      selesai(r.pengguna);
    } catch (x: any) { setGalat(x.message); setSibuk(false); }
  };
  return (
    <main className={ulang ? 'masuk ulang' : 'masuk'}>
      <form onSubmit={kirim}>
        <img src="/logo.png" alt="ANUGRAH JAYA 22" width={190} />
        <h1>{setup ? 'Buat akun admin pertama' : ulang ? 'Sesi berakhir, masuk lagi' : 'Masuk ke Anugrah Jaya'}</h1>
        <p>{ulang ? 'Perubahan yang belum terkirim tetap aman di perangkat ini.' : 'Sistem Informasi Laporan Penjualan'}</p>
        {setup && <><label className="isian">Kunci setup<input value={f.kunci} onChange={(e) => isi('kunci')(e.target.value)} required autoComplete="off" /></label>
          <label className="isian">Nama lengkap<input value={f.nama} onChange={(e) => isi('nama')(e.target.value)} autoComplete="name" /></label></>}
        <label className="isian">Username / Email<input value={f.username} onChange={(e) => isi('username')(e.target.value)} required autoCapitalize="none" autoComplete="username" autoFocus /></label>
        <Sandi label="Password" value={f.sandi} onChange={isi('sandi')} baru={setup} />
        {galat && <div className="galat" role="alert">{galat}</div>}
        <button className="utama merah" disabled={sibuk}>{sibuk ? 'Memproses...' : setup ? 'Buat akun' : 'Masuk'}</button>
      </form>
    </main>
  );
}
