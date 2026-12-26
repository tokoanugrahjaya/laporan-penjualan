import { api, Galat, wajibMasuk } from '@/server/auth';
import { susunLaporan, keExcel, kePdf } from '@/server/laporan';

export const maxDuration = 60;

/** ?sheet=bandung|cikoneng|tasikmalaya|gabungan &dari= &sampai= &format=xlsx|pdf */
export const GET = api(async (req) => {
  const p = await wajibMasuk();
  const q = new URL(req.url).searchParams;
  const l = await susunLaporan(p, q);
  const f = q.get('format');
  if (f !== 'xlsx' && f !== 'pdf') throw new Galat(400, 'Format tidak dikenal.');
  const isi = f === 'xlsx' ? await keExcel(l) : await kePdf(l);
  return new Response(new Uint8Array(isi), { headers: {
    'Content-Type': f === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
    'Content-Disposition': `attachment; filename="${l.berkas}.${f}"`,
  } });
});
