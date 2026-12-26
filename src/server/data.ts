import { gunzipSync, gzipSync } from 'node:zlib';
import type { PoolClient, Pool } from 'pg';
import { db, transaksi } from './db';
import { Galat, type Pengguna } from './auth';
import { FIELDS, FIELD_ANGKA, KOLOM_DANA, NAMA_DANA, PUSAT, SHEETS, danaDisetujui, hariIni, isSheet, statusDana, tanggalSah, terisi, type Baris, type Field, type JenisDana, type SheetId } from '@/lib/rumus';

const AMBIL = `id, pos, md, tanggal, nama, stok_awal, isi, jrg, harga, cash, transfer, giro, sisa_lama, hapus, ${KOLOM_DANA.join(', ')},
  to_char(dibuat at time zone 'Asia/Jakarta','YYYY-MM-DD') as dibuat, rev`;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const kunci = (c: PoolClient, s: string) => c.query('select pg_advisory_xact_lock(hashtext($1))', ['aj:' + s]);

export async function ambilBaris(q: Pool | PoolClient, sheet: SheetId, sejak = 0): Promise<Baris[]> {
  const r = sejak > 0
    ? await q.query(`select ${AMBIL} from baris where sheet=$1 and rev>$2 order by pos, id`, [sheet, sejak])
    : await q.query(`select ${AMBIL} from baris where sheet=$1 and not hapus order by pos, id`, [sheet]);
  return r.rows;
}
export async function info(q: Pool | PoolClient, sheet: SheetId) {
  const r = await q.query(`select (select coalesce(max(rev),0) from baris where sheet=$1) as rev,
    (select nilai from modal where sheet=$1) as modal, (select nilai from meta where kunci='basis') as basis`, [sheet]);
  return r.rows[0] as { rev: number; modal: number | null; basis: string };
}

export interface Op { baris: string; pos?: number; hapus?: boolean; isi?: Partial<Record<Field, unknown>> }
export interface Kiriman { id: string; sheet: string; ops: Op[] }

function periksa(op: Op) {
  if (!op || typeof op !== 'object' || !UUID.test(op.baris)) throw new Galat(400, 'Baris tidak dikenal.');
  if (op.pos !== undefined && !Number.isFinite(op.pos)) throw new Galat(400, 'Posisi baris tidak sah.');
  if (op.hapus !== undefined && typeof op.hapus !== 'boolean') throw new Galat(400, 'Perintah tidak sah.');
  for (const [k, v] of Object.entries(op.isi ?? {})) {
    if (!(FIELDS as readonly string[]).includes(k)) throw new Galat(400, `Kolom ${k} tidak bisa diisi.`);
    if (v === null) continue;
    if (k === 'nama') { if (typeof v !== 'string' || v.length > 200) throw new Galat(400, 'Nama tidak sah.'); }
    else if (k === 'tanggal') { if (typeof v !== 'string' || !tanggalSah(v)) throw new Galat(400, 'Tanggal tidak sah.'); }
    else if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) >= 1e13) throw new Galat(400, 'Angka tidak sah.');
  }
}

type Catat = { sheet: string; baris: string | null; pengguna: string; aksi: string; nama: string | null; rincian: object };
export async function catat(c: PoolClient, daftar: Catat[]) {
  if (!daftar.length) return;
  await c.query(`insert into riwayat (sheet,baris,pengguna,aksi,nama,rincian)
    select sheet,baris,pengguna,aksi,nama,rincian from jsonb_to_recordset($1::jsonb)
    as x(sheet text, baris uuid, pengguna text, aksi text, nama text, rincian jsonb)`, [JSON.stringify(daftar)]);
}

async function tulis(c: PoolClient, sheet: string, rows: Baris[], oleh: string) {
  if (!rows.length) return;
  const kol = ['pos', ...FIELDS, 'hapus', ...KOLOM_DANA];
  await c.query(`insert into baris (id, sheet, ${kol.join(',')}, diubah_oleh, rev)
    select x.id, $2, ${kol.map((k) => 'x.' + k).join(',')}, $3, nextval('rev_seq')
    from jsonb_to_recordset($1::jsonb) as x(id uuid, pos double precision, tanggal date, nama text,
      ${FIELD_ANGKA.map((f) => f + ' numeric').join(',')}, hapus boolean,
      ${KOLOM_DANA.map((k) => `${k} ${k.endsWith('nilai') ? 'numeric' : k.endsWith('waktu') ? 'timestamptz' : 'text'}`).join(',')})
    on conflict (id) do update set ${kol.map((k) => `${k}=excluded.${k}`).join(',')},
      diubah=now(), diubah_oleh=excluded.diubah_oleh, rev=excluded.rev`, [JSON.stringify(rows), sheet, oleh]);
}

/** Terapkan satu kiriman. Kiriman dengan id yang sama tidak pernah diterapkan dua kali. */
export async function terapkan(p: Pengguna, k: Kiriman): Promise<string | undefined> {
  if (!k || !UUID.test(k.id) || !Array.isArray(k.ops) || k.ops.length > 2000) throw new Galat(400, 'Kiriman tidak sah.');
  if (p.peran === 'lihat') throw new Galat(403, 'Akun ini hanya bisa melihat data.');
  if (!isSheet(k.sheet) || !p.sheets.includes(k.sheet)) throw new Galat(403, 'Anda tidak punya akses ke sheet ini.');
  const sheet = k.sheet;
  k.ops.forEach(periksa);
  let catatan: string | undefined;
  await transaksi(async (c) => {
    await kunci(c, sheet);
    const baru = await c.query('insert into kiriman (id, pengguna) values ($1,$2) on conflict do nothing', [k.id, p.id]);
    if (!baru.rowCount) return;
    await cadanganHarian(c);

    const ids = [...new Set(k.ops.map((o) => o.baris))];
    const lama = await c.query(`select ${AMBIL}, sheet from baris where id = any($1)`, [ids]);
    const asal = new Map<string, Baris>(), kini = new Map<string, Baris>();
    for (const r of lama.rows) {
      if (r.sheet !== sheet) throw new Galat(400, 'Baris milik sheet lain.');
      asal.set(r.id, r); kini.set(r.id, { ...r });
    }
    const modal = (await c.query('select nilai from modal where sheet=$1', [sheet])).rows[0]?.nilai ?? null;
    let ujung: number | null = null;
    for (const o of k.ops) {
      let b = kini.get(o.baris);
      if (!b) {
        ujung ??= (await c.query('select coalesce(max(pos),0) as m from baris where sheet=$1', [sheet])).rows[0].m as number;
        b = { id: o.baris, pos: o.pos ?? (ujung += 1024), hapus: false, dibuat: hariIni(), rev: 0 } as Baris;
        for (const f of FIELDS) (b as any)[f] = null;
        kini.set(o.baris, b);
      }
      const sebelumnya = terisi(b);
      if (o.pos !== undefined) b.pos = o.pos;
      const isi = { ...o.isi };
      let hapus = o.hapus;
      if (p.peran !== 'admin') {
        delete isi.md; // modal hanya milik admin
        // Dana yang sudah disetujui pusat terkunci bagi cabang.
        for (const j of ['transfer', 'giro'] as const) if (j in isi && isi[j] !== b[j] && statusDana(sheet, b, j)?.s === 'setuju') {
          delete isi[j]; catatan = `${NAMA_DANA[j]} ${b.nama ?? ''} sudah disetujui pusat, jadi tidak diubah.`;
        }
        if (hapus && danaDisetujui(sheet, b)) { hapus = undefined; catatan = `Baris ${b.nama ?? ''} berisi dana yang sudah disetujui pusat, jadi tidak dihapus.`; }
      }
      if (hapus !== undefined) b.hapus = hapus;
      Object.assign(b, isi);
      if (!sebelumnya && terisi(b) && b.md === null && !('md' in isi && isi.md === null)) b.md = modal;
    }
    await tulis(c, sheet, [...kini.values()], p.username);

    const log: Catat[] = [];
    for (const [id, b] of kini) {
      const a = asal.get(id);
      const rincian: Record<string, [unknown, unknown]> = {};
      for (const f of FIELDS) if ((a?.[f] ?? null) !== (b[f] ?? null)) rincian[f] = [a?.[f] ?? null, b[f]];
      const aksi = !a ? 'tambah' : a.hapus !== b.hapus ? (b.hapus ? 'hapus' : 'pulihkan') : 'ubah';
      if (aksi === 'ubah' && !Object.keys(rincian).length) continue;
      if (aksi === 'tambah' && !terisi(b) && !b.tanggal) continue; // baris kosong tidak perlu dicatat
      log.push({ sheet, baris: id, pengguna: p.username, aksi, nama: b.nama ?? a?.nama ?? null, rincian });
    }
    await catat(c, log);
  });
  return catatan;
}

/** Keputusan admin pusat atas satu transfer atau cek/giro cabang. */
export async function putuskan(p: Pengguna, id: unknown, jenis: JenisDana, nilai: unknown, status: 'setuju' | 'tolak' | 'batal', alasan: string | null) {
  if (typeof id !== 'string' || !UUID.test(id)) throw new Galat(400, 'Baris tidak dikenal.');
  const a = jenis === 'transfer' ? 'tf' : 'gr';
  return transaksi(async (c) => {
    const s = (await c.query('select sheet from baris where id=$1', [id])).rows[0]?.sheet as SheetId | undefined;
    if (!s) throw new Galat(404, 'Transaksi tidak ditemukan.');
    if (s === PUSAT) throw new Galat(400, 'Transaksi pusat tidak perlu persetujuan.');
    await kunci(c, s);
    await cadanganHarian(c);
    const b = (await c.query(`select ${AMBIL} from baris where id=$1`, [id])).rows[0] as Baris;
    if (b.hapus) throw new Galat(409, 'Baris ini sudah dihapus cabang.');
    if (!b[jenis] || b[jenis] !== nilai) throw new Galat(409, 'Nominalnya baru saja diubah cabang. Periksa lagi sebelum memutuskan.');
    const batal = status === 'batal';
    await c.query(`update baris set ${a}_nilai=$2, ${a}_status=$3, ${a}_oleh=$4, ${a}_waktu=case when $3::text is null then null else now() end, ${a}_catatan=$5,
      rev=nextval('rev_seq') where id=$1`, [id, batal ? null : nilai, batal ? null : status, batal ? null : p.nama, batal ? null : alasan]);
    await catat(c, [{ sheet: s, baris: id, pengguna: p.username, aksi: 'dana-' + status, nama: b.nama, rincian: { jenis, nilai, alasan } }]);
    return s;
  });
}

export async function ubahModal(p: Pengguna, sheet: SheetId, nilai: number, mulai: string | null) {
  return transaksi(async (c) => {
    await kunci(c, sheet);
    await cadanganHarian(c);
    const a = await c.query('select nilai from modal where sheet=$1', [sheet]);
    await c.query('update modal set nilai=$2, diubah=now() where sheet=$1', [sheet, nilai]);
    let n = 0;
    if (mulai) {
      const r = await c.query(`update baris set md=$2, rev=nextval('rev_seq'), diubah=now(), diubah_oleh=$4
        where sheet=$1 and not hapus and tanggal >= $3 and md is distinct from $2
        and (nama is not null or jrg is not null or harga is not null)`, [sheet, nilai, mulai, p.username]);
      n = r.rowCount ?? 0;
    }
    await catat(c, [{ sheet, baris: null, pengguna: p.username, aksi: 'modal', nama: null, rincian: { md: [a.rows[0]?.nilai ?? null, nilai], mulai, baris: n } }]);
    return n;
  });
}

// ---------- Cadangan ----------
interface Isi { app: 'anugrah-jaya'; versi: 1; waktu: string; modal: Record<string, number | null>; baris: Record<string, Baris[]> }

async function potret(c: PoolClient): Promise<{ isi: Buffer; jumlah: number }> {
  const baris: Record<string, Baris[]> = {}, modal: Record<string, number | null> = {};
  let jumlah = 0;
  for (const s of SHEETS) {
    baris[s.id] = await ambilBaris(c, s.id);
    jumlah += baris[s.id].length;
    modal[s.id] = (await c.query('select nilai from modal where sheet=$1', [s.id])).rows[0]?.nilai ?? null;
  }
  const isi: Isi = { app: 'anugrah-jaya', versi: 1, waktu: new Date().toISOString(), modal, baris };
  return { isi: gzipSync(JSON.stringify(isi)), jumlah };
}
export async function simpanCadangan(c: PoolClient, jenis: string, oleh: string) {
  const { isi, jumlah } = await potret(c);
  await c.query('insert into cadangan (jenis, pengguna, jumlah, isi) values ($1,$2,$3,$4)', [jenis, oleh, jumlah, isi]);
  await c.query("delete from cadangan where jenis='harian' and id not in (select id from cadangan where jenis='harian' order by id desc limit 30)");
}
/** Sekali sehari, tepat sebelum perubahan pertama hari itu. */
async function cadanganHarian(c: PoolClient) {
  const HARI = `(now() at time zone 'Asia/Jakarta')::date`;
  const ada = `select 1 from cadangan where jenis='harian' and (waktu at time zone 'Asia/Jakarta')::date = ${HARI}`;
  if ((await c.query(ada)).rowCount) return;
  await kunci(c, 'cadangan');
  if ((await c.query(ada)).rowCount) return;
  if (!(await c.query('select 1 from baris limit 1')).rowCount) return;
  await simpanCadangan(c, 'harian', 'sistem');
  await c.query("delete from kiriman where waktu < now() - interval '90 days'");
}

export async function pulihkan(p: Pengguna, gz: Buffer) {
  let d: Isi;
  try {
    d = JSON.parse(gunzipSync(gz, { maxOutputLength: 200 * 1024 * 1024 }).toString());
    if (d.app !== 'anugrah-jaya' || d.versi !== 1) throw 0;
    for (const s of SHEETS) {
      if (!Array.isArray(d.baris[s.id])) throw 0;
      for (const b of d.baris[s.id]) {
        if (!Number.isFinite(b.pos)) throw 0;
        periksa({ baris: b.id, isi: Object.fromEntries(FIELDS.map((f) => [f, b[f] ?? null])) });
        for (const s of [b.tf_status, b.gr_status]) if (s != null && s !== 'setuju' && s !== 'tolak') throw 0;
      }
    }
  } catch { throw new Galat(400, 'File ini bukan cadangan ANUGRAH JAYA yang sah.'); }
  return transaksi(async (c) => {
    for (const s of SHEETS) await kunci(c, s.id);
    await simpanCadangan(c, 'sebelum pemulihan', p.username);
    let n = 0;
    for (const s of SHEETS) {
      const rows = d.baris[s.id].map((b) => ({ ...b, hapus: false }));
      const ids = rows.map((r) => r.id);
      const bentrok = await c.query('select 1 from baris where id = any($1) and sheet<>$2 limit 1', [ids, s.id]);
      if (bentrok.rowCount) throw new Galat(400, 'Isi cadangan tidak cocok dengan database ini.');
      await c.query("update baris set hapus=true, rev=nextval('rev_seq'), diubah=now(), diubah_oleh=$3 where sheet=$1 and not hapus and not (id = any($2))", [s.id, ids, p.username]);
      for (let i = 0; i < rows.length; i += 2000) await tulis(c, s.id, rows.slice(i, i + 2000), p.username);
      const m = d.modal?.[s.id];
      if (typeof m === 'number' && Number.isFinite(m)) await c.query('update modal set nilai=$2, diubah=now() where sheet=$1', [s.id, m]);
      await catat(c, [{ sheet: s.id, baris: null, pengguna: p.username, aksi: 'cadangan', nama: null, rincian: { waktu: d.waktu, baris: rows.length } }]);
      n += rows.length;
    }
    return n;
  });
}

export async function semuaBaris(sheets: readonly SheetId[]) {
  const d = await db();
  return Promise.all(sheets.map(async (id) => ({ id, baris: await ambilBaris(d, id) })));
}
