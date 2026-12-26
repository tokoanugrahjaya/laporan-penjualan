import { api, buatSesi, cekSandi, hashSandi, masuk, wajibMasuk } from '@/server/auth';
import { db } from '@/server/db';

/** Ganti password sendiri; semua perangkat lain otomatis keluar. */
export const POST = api(async (req) => {
  const p = await wajibMasuk();
  const b = await req.json();
  const baru = cekSandi(b.baru);
  await masuk(p.username, String(b.lama ?? ''));
  const d = await db();
  await d.query('update pengguna set sandi=$2 where id=$1', [p.id, await hashSandi(baru)]);
  await d.query('delete from sesi where pengguna=$1', [p.id]);
  await buatSesi(p.id);
  return Response.json({ ok: true });
});
