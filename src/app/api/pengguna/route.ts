import { api, cekSandi, Galat, hashSandi, wajibAdmin } from '@/server/auth';
import { db, transaksi } from '@/server/db';
import { isSheet } from '@/lib/rumus';

const daftar = async () => (await (await db()).query('select id, username, nama, peran, sheets, aktif from pengguna order by aktif desc, dibuat')).rows;

export const GET = api(async () => { await wajibAdmin(); return Response.json({ pengguna: await daftar() }); });

/** Tambah (tanpa id) atau ubah (dengan id) pengguna. */
export const POST = api(async (req) => {
  await wajibAdmin();
  const b = await req.json();
  const username = String(b.username ?? '').trim(), nama = (String(b.nama ?? '').trim() || username).slice(0, 100);
  if (!/^[\w.@+-]{3,100}$/.test(username)) throw new Galat(400, 'Username minimal 3 karakter, tanpa spasi.');
  if (!['admin', 'operator', 'lihat'].includes(b.peran)) throw new Galat(400, 'Peran tidak sah.');
  const sheets = Array.isArray(b.sheets) ? b.sheets.filter(isSheet) : [];
  if (b.peran !== 'admin' && !sheets.length) throw new Galat(400, 'Pilih minimal satu cabang.');
  const aktif = b.aktif !== false;
  const sandi = b.sandi || !b.id ? await hashSandi(cekSandi(b.sandi)) : null;
  await transaksi(async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext('aj:pengguna'))");
    if ((await c.query('select 1 from pengguna where lower(username)=lower($1) and id is distinct from $2', [username, b.id || null])).rowCount) throw new Galat(409, 'Username sudah dipakai.');
    if (b.id) {
      const r = await c.query('update pengguna set username=$2,nama=$3,peran=$4,sheets=$5,aktif=$6,sandi=coalesce($7,sandi) where id=$1', [b.id, username, nama, b.peran, sheets, aktif, sandi]);
      if (!r.rowCount) throw new Galat(404, 'Pengguna tidak ditemukan.');
      if (sandi || !aktif) await c.query('delete from sesi where pengguna=$1', [b.id]);
    } else await c.query('insert into pengguna (username,nama,sandi,peran,sheets) values ($1,$2,$3,$4,$5)', [username, nama, sandi, b.peran, sheets]);
    if (!(await c.query("select 1 from pengguna where peran='admin' and aktif")).rowCount) throw new Galat(400, 'Harus ada minimal satu admin aktif.');
  });
  return Response.json({ pengguna: await daftar() });
});
