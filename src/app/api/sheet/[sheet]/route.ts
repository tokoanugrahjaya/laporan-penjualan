import { api, wajibMasuk, wajibSheet } from '@/server/auth';
import { ambilBaris, info } from '@/server/data';
import { transaksi } from '@/server/db';

export const GET = api(async (req, ctx) => {
  const p = await wajibMasuk();
  const sheet = wajibSheet(p, (await ctx.params).sheet);
  const u = new URL(req.url);
  return Response.json(await transaksi(async (c) => {
    await c.query('set transaction isolation level repeatable read, read only');
    const i = await info(c, sheet);
    const sejak = u.searchParams.get('basis') === i.basis ? Number(u.searchParams.get('sejak')) || 0 : 0;
    return { ...i, lengkap: !sejak, baris: await ambilBaris(c, sheet, sejak) };
  }));
});
