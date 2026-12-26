import { api, Galat, wajibAdmin, wajibSheet } from '@/server/auth';
import { ubahModal } from '@/server/data';
import { tanggalSah } from '@/lib/rumus';

export const POST = api(async (req) => {
  const p = await wajibAdmin();
  const b = await req.json();
  if (typeof b.nilai !== 'number' || !Number.isFinite(b.nilai) || b.nilai < 0 || b.nilai >= 1e9) throw new Galat(400, 'Modal per Kg tidak sah.');
  if (b.mulai && !(typeof b.mulai === 'string' && tanggalSah(b.mulai))) throw new Galat(400, 'Tanggal tidak sah.');
  if (!Array.isArray(b.sheets) || !b.sheets.length) throw new Galat(400, 'Pilih minimal satu cabang.');
  let diubah = 0;
  for (const s of new Set(b.sheets)) diubah += await ubahModal(p, wajibSheet(p, s), b.nilai, b.mulai || null);
  return Response.json({ diubah });
});
