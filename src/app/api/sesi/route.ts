import { api, keluar, masuk, siapa } from '@/server/auth';
import { db } from '@/server/db';

export const GET = api(async () => {
  const pengguna = await siapa(true);
  if (pengguna) return Response.json({ pengguna });
  const r = await (await db()).query('select 1 from pengguna limit 1');
  return Response.json({ pengguna: null, setup: !r.rowCount });
});
export const POST = api(async (req) => {
  const b = await req.json();
  return Response.json({ pengguna: await masuk(String(b.username ?? ''), String(b.sandi ?? '')) });
});
export const DELETE = api(async () => { await keluar(); return Response.json({ ok: true }); });
