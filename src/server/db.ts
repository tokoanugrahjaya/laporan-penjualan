import { Pool, types, type PoolClient } from 'pg';
import { SKEMA, VERSI } from './skema';

types.setTypeParser(1700, Number); // numeric
types.setTypeParser(20, Number); // bigint
types.setTypeParser(1082, (s) => s); // date tetap YYYY-MM-DD

const g = globalThis as unknown as { ajPool?: Pool; ajSiap?: Promise<void> };

function pool(): Pool {
  if (g.ajPool) return g.ajPool;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL belum diisi');
  const u = new URL(url);
  const lokal = ['localhost', '127.0.0.1', '[::1]', ''].includes(u.hostname);
  u.searchParams.delete('sslmode');
  const ca = process.env.DATABASE_CA;
  g.ajPool = new Pool({
    connectionString: u.toString(),
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    // Selalu terenkripsi untuk server luar; identitas diverifikasi bila DATABASE_CA diisi.
    ssl: lokal ? undefined : ca ? { ca } : { rejectUnauthorized: false },
  });
  g.ajPool.on('error', (e) => console.error('pool', e.message));
  return g.ajPool;
}

async function siapkan() {
  const c = await pool().connect();
  try {
    const ada = await c.query("select to_regclass('public.meta') as t");
    if (ada.rows[0].t) {
      const v = await c.query("select nilai from meta where kunci='versi'");
      if (Number(v.rows[0]?.nilai) >= VERSI) return;
    }
    await c.query('begin');
    await c.query("select pg_advisory_xact_lock(hashtext('aj:skema'))");
    await c.query(SKEMA);
    await c.query("insert into meta values ('versi',$1) on conflict (kunci) do update set nilai=excluded.nilai", [String(VERSI)]);
    await c.query('commit');
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally { c.release(); }
}

export async function db(): Promise<Pool> {
  g.ajSiap ??= siapkan().catch((e) => { g.ajSiap = undefined; throw e; });
  await g.ajSiap;
  return pool();
}

export async function transaksi<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await (await db()).connect();
  try {
    await c.query('begin');
    const r = await fn(c);
    await c.query('commit');
    return r;
  } catch (e) {
    await c.query('rollback').catch(() => {});
    throw e;
  } finally { c.release(); }
}
