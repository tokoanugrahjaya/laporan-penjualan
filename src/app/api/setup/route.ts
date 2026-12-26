import { api, buatSesi, cekBatas, cekSandi, Galat, hashSandi, samaRahasia } from '@/server/auth';
import { transaksi } from '@/server/db';

/** Membuat admin pertama. Hanya bekerja selama belum ada pengguna dan SETUP_KEY cocok. */
export const POST = api(async (req) => {
  const b = await req.json();
  const kunci = process.env.SETUP_KEY ?? '';
  if (kunci.length < 12) throw new Galat(503, 'SETUP_KEY di server belum diisi (minimal 12 karakter).');
  const batas = await cekBatas('setup');
  if (!samaRahasia(String(b.kunci ?? ''), kunci)) { await batas.gagal(); throw new Galat(403, 'Kunci setup salah.'); }
  const username = String(b.username ?? '').trim(), nama = String(b.nama ?? '').trim() || username;
  if (!/^[\w.@+-]{3,100}$/.test(username)) throw new Galat(400, 'Username minimal 3 karakter, tanpa spasi.');
  const sandi = await hashSandi(cekSandi(b.sandi));
  const id = await transaksi(async (c) => {
    await c.query("select pg_advisory_xact_lock(hashtext('aj:setup'))");
    if ((await c.query('select 1 from pengguna limit 1')).rowCount) throw new Galat(409, 'Admin sudah pernah dibuat. Silakan masuk.');
    return (await c.query("insert into pengguna (username,nama,sandi,peran) values ($1,$2,$3,'admin') returning id", [username, nama.slice(0, 100), sandi])).rows[0].id;
  });
  await buatSesi(id);
  return Response.json({ ok: true });
});
