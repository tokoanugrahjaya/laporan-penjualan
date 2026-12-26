import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hitung, rekap, statusDana, bacaAngka, bacaTanggal, KOLOM, type Baris } from '../src/lib/rumus.ts';
import { lunas, nomorKuitansi, terbilang } from '../src/lib/kuitansi.ts';

const b = (o: Partial<Baris>, i = 0): Baris => ({
  id: 'r' + i, pos: i, md: 17753, tanggal: '2026-12-22', nama: 'X', stok_awal: null, isi: 15, jrg: null, harga: null,
  cash: null, transfer: null, giro: null, sisa_lama: null, hapus: false, dibuat: '2026-12-22', rev: 0, ...o,
});

test('20 kolom sesuai urutan', () => {
  assert.deepEqual(KOLOM.map((k) => k.judul), ['Md', 'Fee', 'TTL Fee', 'Hari', 'Tanggal', 'No', 'Nama', 'Stok Awal', 'Isi/', 'Jrg', 'Kg', 'Stok Akhir', 'Harga', 'Harga Jual', 'Bayar/Cash', 'Transfert', 'Cek/Giro', 'Sisa Sekarang', 'Sisa Nota Lama', 'Total Sisa']);
});

// Angka pembanding diambil dari foto buku Excel CV Anugrah Jaya, baris 253-259.
test('rumus sama dengan buku Excel', () => {
  const buku = [
    ['Basreng Bandung', 35, 19600, 1847, 969675, 525, 10509, 10290000],
    ['Apip', 15, 19700, 1947, 438075, 225, 10284, 4432500],
    ['Ws', 10, 19700, 1947, 292050, 150, 10134, 2955000],
    ['Didin Leles', 20, 19700, 1947, 584100, 300, 9834, 5910000],
    ['Rois', 2, 19700, 1947, 58410, 30, 9804, 591000],
    ['Firman', 100, 19500, 1747, 2620500, 1500, 8304, 29250000],
    ['Pabrik Roti', 1, 19800, 2047, 30705, 15, 8289, 297000],
  ] as const;
  const h = hitung(buku.map((x, i) => b({ nama: x[0], jrg: x[1], harga: x[2], stok_awal: i ? null : 11034 }, i)));
  h.forEach((r, i) => {
    assert.deepEqual([r.fee, r.ttl_fee, r.kg, r.l, r.jual], buku[i].slice(3));
    assert.equal(r.no, i + 1);
    assert.equal(r.hari, 'Selasa');
  });
});

test('nomor mulai lagi tiap tanggal, stok diteruskan', () => {
  const h = hitung([b({ stok_awal: 100, jrg: 1 }, 0), b({ tanggal: '2026-12-23', jrg: 2 }, 1), b({ tanggal: '2026-12-23', stok_awal: 500, jrg: 1 }, 2)]);
  assert.deepEqual(h.map((x) => x.no), [1, 1, 2]);
  assert.deepEqual(h.map((x) => x.l), [85, 55, 485]);
});

test('sisa dan piutang tidak terhitung dua kali', () => {
  const h = hitung([
    b({ nama: 'Apip', jrg: 1, harga: 20000, cash: 100000 }, 0), // sisa 200.000
    b({ nama: ' apip ', jrg: 1, harga: 20000, transfer: 300000, sisa_lama: 200000 }, 1), // total 200.000
    b({ nama: 'Ws', jrg: 1, harga: 20000 }, 2), // 300.000
    b({ nama: 'Ws', jrg: 1, harga: 20000, cash: 300000 }, 3), // S kosong: hutang lama tetap
    b({ nama: 'Ws', isi: null, cash: 300000, sisa_lama: 300000 }, 4), // bayar hutang saja, lunas
  ]);
  assert.deepEqual(h.map((x) => x.sisa), [200000, 0, 300000, 0, -300000]);
  assert.equal(h[1].total, 200000);
  assert.equal(h[3].utang?.sisa, 300000);
  assert.equal(rekap('b', h.slice(0, 4)).rekap.piutang, 500000);
  assert.equal(rekap('b', h).rekap.piutang, 200000);
});

test('rekap per tanggal: penjualan dalam rentang, stok dan piutang per akhir rentang', () => {
  const h = hitung([b({ nama: 'A', stok_awal: 100, jrg: 1, harga: 1000 }, 0), b({ nama: 'B', tanggal: '2026-12-23', jrg: 2, harga: 1000, cash: 30000 }, 1), b({ nama: 'C', tanggal: '2026-12-24', jrg: 1, harga: 1000 }, 2)]);
  const { rekap: r } = rekap('b', h, '2026-12-23', '2026-12-23');
  assert.deepEqual([r.transaksi, r.jual, r.kg, r.cash, r.piutang, r.stok], [1, 30000, 30, 30000, 15000, 55]);
});

test('membaca angka format Indonesia dan Inggris', () => {
  const k: [string, number | null | undefined][] = [
    ['17753', 17753], ['Rp 17.753', 17753], ['Rp 17,753', 17753], ['Rp 10,290,000', 10290000], ['Rp10.290.000', 10290000],
    ['11034.0', 11034], ['11.034,0', 11034], ['11,034.0', 11034], ['15.0', 15], ['15,5', 15.5], ['0,125', 0.125], ['1.500', 1500],
    [' Rp - ', 0], ['-', 0], ['', null], ['(500)', -500], ['-500', -500], ['=35*15', 525], ['=2.000.000+500.000', 2500000], ['=(1+2)*3', 9],
    ['abc', undefined], ['1.2.3', undefined], ['=1/0', undefined], ['=A1', undefined], ['12a', undefined], ['1,23,456', undefined],
  ];
  for (const [t, n] of k) assert.equal(bacaAngka(t), n, JSON.stringify(t));
});

test('membaca tanggal', () => {
  assert.equal(bacaTanggal('22/12/26'), '2026-12-22');
  assert.equal(bacaTanggal('2/1/2027'), '2027-01-02');
  assert.equal(bacaTanggal('2026-12-22'), '2026-12-22');
  assert.equal(bacaTanggal('12/22/2026'), undefined);
  assert.equal(bacaTanggal('31/02/2026'), undefined);
});

test('persetujuan dana hanya untuk cabang dan gugur bila nominal berubah', () => {
  const x = b({ transfer: 500, tf_nilai: 500, tf_status: 'setuju' });
  assert.equal(statusDana('bandung', x, 'transfer'), null);
  assert.equal(statusDana('cikoneng', x, 'transfer')?.s, 'setuju');
  assert.equal(statusDana('cikoneng', { ...x, transfer: 600 }, 'transfer')?.s, 'menunggu');
  assert.equal(statusDana('cikoneng', { ...x, transfer: 0 }, 'transfer'), null);
  const h = hitung([x, b({ transfer: 100, giro: 50, gr_nilai: 50, gr_status: 'tolak' }, 1)]);
  assert.equal(rekap('cikoneng', h).rekap.tunggu, 150);
  assert.equal(rekap('bandung', h).rekap.tunggu, 0);
});

test('kuitansi: terbilang, nomor tetap, dan status lunas', () => {
  const t: [number, string][] = [[10290000, 'sepuluh juta dua ratus sembilan puluh ribu rupiah'], [4432500, 'empat juta empat ratus tiga puluh dua ribu lima ratus rupiah'], [1111, 'seribu seratus sebelas rupiah'], [15000, 'lima belas ribu rupiah'], [100000, 'seratus ribu rupiah'], [1000000, 'satu juta rupiah'], [0, 'nol rupiah'], [2000000017, 'dua miliar tujuh belas rupiah']];
  for (const [n, s] of t) assert.equal(terbilang(n), s);
  assert.equal(nomorKuitansi('cikoneng', { id: '3f9a2cde-0000', tanggal: '2026-12-22' }), 'AJ-CKN-261222-3F9A2C');
  const [a] = hitung([b({ jrg: 1, harga: 20000, transfer: 300000 })]);
  assert.equal(lunas('bandung', a), true);
  assert.equal(lunas('cikoneng', a), false); // transfer cabang belum disetujui
});
