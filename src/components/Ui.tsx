'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';

export function Dialog({ judul, lebar = 480, samping, tutup, children }: { judul: string; lebar?: number; samping?: boolean; tutup(): void; children: ReactNode }) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => { d.current?.showModal(); }, []);
  return (
    <dialog ref={d} className={samping ? 'dialog samping' : 'dialog'} style={{ '--l': `${lebar}px` } as React.CSSProperties} onCancel={(e) => { e.preventDefault(); tutup(); }} onPointerDown={(e) => { if (e.target === d.current) tutup(); }}>
      <div className="dlgisi"><header><h2>{judul}</h2><button className="ikon" aria-label="Tutup" onClick={tutup}><X size={20} /></button></header>{children}</div>
    </dialog>
  );
}

export function Sandi({ label, value, onChange, baru }: { label: string; value: string; onChange(v: string): void; baru?: boolean }) {
  const [lihat, setLihat] = useState(false);
  return (
    <label className="isian">{label}
      <span className="sandi"><input type={lihat ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} required minLength={baru ? 8 : undefined} autoComplete={baru ? 'new-password' : 'current-password'} />
        <button type="button" aria-label={lihat ? 'Sembunyikan password' : 'Tampilkan password'} onClick={() => setLihat(!lihat)}>{lihat ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>
    </label>
  );
}

/** Menu tarik-turun sederhana untuk menubar. */
export function Menu({ label, buka, setBuka, kanan, children }: { label: ReactNode; buka: boolean; setBuka(b: boolean): void; kanan?: boolean; children: ReactNode }) {
  return (
    <div className="menu" onKeyDown={(e) => { if (e.key === 'Escape') setBuka(false); }}>
      <button className={'menulabel' + (buka ? ' on' : '')} aria-expanded={buka} aria-haspopup="menu" onClick={() => setBuka(!buka)}>{label}</button>
      {buka && <><div className="tirai" onPointerDown={() => setBuka(false)} /><div className={'popmenu' + (kanan ? ' kanan' : '')} role="menu" onClick={() => setBuka(false)}>{children}</div></>}
    </div>
  );
}
