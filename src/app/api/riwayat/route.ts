import { api, wajibMasuk, wajibSheet } from '@/server/auth';
import { db } from '@/server/db';

export const GET = api(async (req) => {
  const p = await wajibMasuk();
  const q = new URL(req.url).searchParams;
  const sheet = wajibSheet(p, q.get('sheet'));
  const baris = q.get('baris'), sebelum = Number(q.get('sebelum')) || null;
  if (baris && !/^[0-9a-f-]{36}$/.test(baris)) return Response.json({ riwayat: [] });
  const r = await (await db()).query(`select r.*, b.hapus from riwayat r left join baris b on b.id=r.baris
    where r.sheet=$1 and ($2::uuid is null or r.baris=$2) and ($3::bigint is null or r.id<$3) order by r.id desc limit 100`, [sheet, baris, sebelum]);
  return Response.json({ riwayat: r.rows });
});
