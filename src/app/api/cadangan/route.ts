import { api, Galat, wajibAdmin } from '@/server/auth';
import { pulihkan, simpanCadangan } from '@/server/data';
import { db, transaksi } from '@/server/db';

export const maxDuration = 60;
const daftar = async () => (await (await db()).query('select id, waktu, jenis, pengguna, jumlah, length(isi) as ukuran from cadangan order by id desc limit 100')).rows;
const ambil = async (id: unknown) => {
  const r = await (await db()).query('select waktu, isi from cadangan where id=$1', [Number(id) || 0]);
  if (!r.rows[0]) throw new Galat(404, 'Cadangan tidak ditemukan.');
  return r.rows[0] as { waktu: Date; isi: Buffer };
};

export const GET = api(async (req) => {
  await wajibAdmin();
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return Response.json({ cadangan: await daftar() });
  const c = await ambil(id);
  const nama = `cadangan-anugrah-jaya-${c.waktu.toISOString().slice(0, 16).replace(/[T:]/g, '-')}.json.gz`;
  return new Response(new Uint8Array(c.isi), { headers: { 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="${nama}"` } });
});

/** Isi JSON {aksi:'buat'} / {aksi:'pulihkan', id}, atau file .json.gz untuk memulihkan dari unggahan. */
export const POST = api(async (req) => {
  const p = await wajibAdmin();
  if (req.headers.get('content-type') === 'application/gzip') return Response.json({ baris: await pulihkan(p, Buffer.from(await req.arrayBuffer())), cadangan: await daftar() });
  const b = await req.json();
  if (b.aksi === 'pulihkan') return Response.json({ baris: await pulihkan(p, (await ambil(b.id)).isi), cadangan: await daftar() });
  await transaksi(async (c) => {
    await c.query('set transaction isolation level repeatable read');
    await simpanCadangan(c, 'manual', p.username);
  });
  return Response.json({ cadangan: await daftar() });
});
