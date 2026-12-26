import { api, Galat, wajibAdmin } from '@/server/auth';
import { putuskan } from '@/server/data';

/** Admin pusat menyetujui, menolak, atau membatalkan keputusan dana masuk cabang. */
export const POST = api(async (req) => {
  const p = await wajibAdmin();
  const b = await req.json();
  if (b.jenis !== 'transfer' && b.jenis !== 'giro') throw new Galat(400, 'Jenis dana tidak sah.');
  if (!['setuju', 'tolak', 'batal'].includes(b.status)) throw new Galat(400, 'Keputusan tidak sah.');
  const alasan = String(b.alasan ?? '').trim().slice(0, 300) || null;
  if (b.status === 'tolak' && !alasan) throw new Galat(400, 'Isi alasan penolakan supaya cabang tahu yang harus diperbaiki.');
  return Response.json({ sheet: await putuskan(p, b.baris, b.jenis, b.nilai, b.status, alasan) });
});
