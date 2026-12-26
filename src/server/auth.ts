import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { db } from './db';
import { SHEETS, type SheetId } from '@/lib/rumus';

export interface Pengguna { id: string; username: string; nama: string; peran: 'admin' | 'operator' | 'lihat'; sheets: SheetId[] }

const COOKIE = 'aj_sesi';
const HARI_SESI = 7;
const N = 16384;

const turunkan = (sandi: string, garam: Buffer) => new Promise<Buffer>((ok, no) =>
  scrypt(sandi.normalize('NFKC'), garam, 64, { N, r: 8, p: 2, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
export async function hashSandi(sandi: string) {
  const garam = randomBytes(16);
  return `${garam.toString('hex')}:${(await turunkan(sandi, garam)).toString('hex')}`;
}
async function cocok(sandi: string, simpanan: string) {
  const [g, h] = simpanan.split(':');
  const k = await turunkan(sandi, Buffer.from(g, 'hex'));
  return timingSafeEqual(k, Buffer.from(h, 'hex'));
}
const sidik = (t: string) => createHash('sha256').update(t).digest('hex');
export const samaRahasia = (a: string, b: string) => timingSafeEqual(Buffer.from(sidik(a)), Buffer.from(sidik(b)));

export class Galat extends Error {
  constructor(public status: number, pesan: string) { super(pesan); }
}

const sebagaiPengguna = (r: any): Pengguna => ({
  id: r.id, username: r.username, nama: r.nama, peran: r.peran,
  sheets: r.peran === 'admin' ? SHEETS.map((s) => s.id) : SHEETS.map((s) => s.id).filter((s) => r.sheets.includes(s)),
});

async function alamatIp() {
  const h = await headers();
  return (h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0] ?? 'lokal').trim().slice(0, 64);
}
/** Batasi tebakan: 5 kali per akun+alamat dan 30 kali per alamat dalam 15 menit. */
export async function cekBatas(akun: string) {
  const d = await db(), ip = await alamatIp();
  const kunci = [`u:${akun.toLowerCase().slice(0, 100)}|${ip}`, `ip:${ip}`];
  const r = await d.query("select kunci, count(*) as n from login_gagal where kunci = any($1) and waktu > now() - interval '15 minutes' group by kunci", [kunci]);
  for (const x of r.rows) if (x.n >= (x.kunci.startsWith('u:') ? 5 : 30)) throw new Galat(429, 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.');
  return {
    gagal: () => d.query('insert into login_gagal (kunci) select unnest($1::text[])', [kunci]),
    berhasil: () => d.query("delete from login_gagal where kunci=$1 or waktu < now() - interval '1 day'", [kunci[0]]),
  };
}

export async function masuk(username: string, sandi: string): Promise<Pengguna> {
  const batas = await cekBatas(username);
  const d = await db();
  const r = await d.query('select * from pengguna where lower(username)=lower($1) and aktif', [username.trim()]);
  // Tetap menghitung hash walau akun tidak ada, supaya waktu jawab tidak membocorkan nama akun.
  const benar = await cocok(sandi, r.rows[0]?.sandi ?? `${'00'.repeat(16)}:${'00'.repeat(64)}`);
  if (!r.rows[0] || !benar) { await batas.gagal(); throw new Galat(401, 'Username atau password salah.'); }
  await batas.berhasil();
  await buatSesi(r.rows[0].id);
  return sebagaiPengguna(r.rows[0]);
}

export async function buatSesi(id: string) {
  const token = randomBytes(32).toString('base64url');
  const d = await db();
  await d.query('delete from sesi where habis < now()');
  await d.query("insert into sesi (token_hash, pengguna, habis) values ($1,$2, now() + make_interval(days => $3))", [sidik(token), id, HARI_SESI]);
  await pasang(token);
}
async function pasang(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: HARI_SESI * 86400 });
}

export async function keluar() {
  const c = await cookies(), t = c.get(COOKIE)?.value;
  if (t) await (await db()).query('delete from sesi where token_hash=$1', [sidik(t)]);
  c.delete(COOKIE);
}

export async function siapa(perpanjang = false): Promise<Pengguna | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const d = await db();
  const r = await d.query('select p.*, s.habis from sesi s join pengguna p on p.id=s.pengguna where s.token_hash=$1 and s.habis > now() and p.aktif', [sidik(t)]);
  if (!r.rows[0]) return null;
  if (perpanjang && +r.rows[0].habis - Date.now() < (HARI_SESI - 1) * 86400_000) {
    await d.query('update sesi set habis = now() + make_interval(days => $2) where token_hash=$1', [sidik(t), HARI_SESI]);
    await pasang(t);
  }
  return sebagaiPengguna(r.rows[0]);
}

export async function wajibMasuk(): Promise<Pengguna> {
  const p = await siapa();
  if (!p) throw new Galat(401, 'Sesi berakhir. Silakan masuk lagi.');
  return p;
}
export async function wajibAdmin() {
  const p = await wajibMasuk();
  if (p.peran !== 'admin') throw new Galat(403, 'Hanya admin yang boleh melakukan ini.');
  return p;
}
export function wajibSheet(p: Pengguna, s: unknown): SheetId {
  if (!p.sheets.includes(s as SheetId)) throw new Galat(403, 'Anda tidak punya akses ke sheet ini.');
  return s as SheetId;
}
export function cekSandi(s: unknown): string {
  if (typeof s !== 'string' || s.length < 8 || s.length > 200) throw new Galat(400, 'Password minimal 8 karakter.');
  return s;
}

/** Bungkus handler API: tangani galat dan tolak permintaan ubah data dari situs lain. */
export function api(fn: (req: Request, ctx: any) => Promise<Response>) {
  return async (req: Request, ctx: any) => {
    try {
      if (req.method !== 'GET') {
        const asal = req.headers.get('origin');
        const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
        if (!asal || new URL(asal).host !== host) throw new Galat(403, 'Asal permintaan tidak dikenal.');
      }
      return await fn(req, ctx);
    } catch (e: any) {
      if (e instanceof Galat) return Response.json({ error: e.message }, { status: e.status });
      if (e instanceof SyntaxError) return Response.json({ error: 'Permintaan tidak terbaca.' }, { status: 400 });
      console.error(e);
      const db = /DATABASE_URL/.test(e?.message) ? 'DATABASE_URL belum diisi di server.' : 'Server atau database sedang bermasalah. Coba lagi.';
      return Response.json({ error: db }, { status: 503 });
    }
  };
}
