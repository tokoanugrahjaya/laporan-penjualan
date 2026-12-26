import { api, Galat, wajibMasuk } from '@/server/auth';
import { terapkan, type Kiriman } from '@/server/data';

export const maxDuration = 60;

/** Kiriman diterapkan berurutan. Kesalahan data (4xx) dilaporkan per kiriman; gangguan server menghentikan proses agar dicoba lagi. */
export const POST = api(async (req) => {
  const p = await wajibMasuk();
  const { kiriman } = (await req.json()) as { kiriman: Kiriman[] };
  if (!Array.isArray(kiriman) || kiriman.length > 500) throw new Galat(400, 'Kiriman tidak sah.');
  const hasil: { id: string; ok: boolean; error?: string; catatan?: string }[] = [];
  for (const k of kiriman) {
    try { const catatan = await terapkan(p, k); hasil.push({ id: k.id, ok: true, catatan }); }
    catch (e) {
      if (e instanceof Galat) hasil.push({ id: k?.id, ok: false, error: e.message });
      else { console.error(e); if (!hasil.length) throw e; break; }
    }
  }
  return Response.json({ hasil });
});
