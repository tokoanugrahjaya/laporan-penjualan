/** Skema dijalankan otomatis dan aman diulang. Naikkan VERSI bila menambah perubahan. */
export const VERSI = 2;
export const SKEMA = `
create table if not exists meta (kunci text primary key, nilai text not null);
insert into meta values ('basis', gen_random_uuid()::text) on conflict do nothing;

create table if not exists pengguna (
  id uuid primary key default gen_random_uuid(),
  username text not null,
  nama text not null,
  sandi text not null,
  peran text not null check (peran in ('admin','operator','lihat')),
  sheets text[] not null default '{}',
  aktif boolean not null default true,
  dibuat timestamptz not null default now()
);
create unique index if not exists pengguna_username on pengguna (lower(username));

create table if not exists sesi (
  token_hash text primary key,
  pengguna uuid not null references pengguna(id) on delete cascade,
  habis timestamptz not null,
  dibuat timestamptz not null default now()
);
create table if not exists login_gagal (kunci text not null, waktu timestamptz not null default now());
create index if not exists login_gagal_kunci on login_gagal (kunci, waktu);

create table if not exists modal (
  sheet text primary key check (sheet in ('bandung','cikoneng','tasikmalaya')),
  nilai numeric(18,4),
  diubah timestamptz not null default now()
);
insert into modal (sheet) values ('bandung'),('cikoneng'),('tasikmalaya') on conflict do nothing;

create sequence if not exists rev_seq;
create table if not exists baris (
  id uuid primary key,
  sheet text not null check (sheet in ('bandung','cikoneng','tasikmalaya')),
  pos double precision not null,
  md numeric(18,4), tanggal date, nama text, stok_awal numeric(18,4), isi numeric(18,4), jrg numeric(18,4),
  harga numeric(18,4), cash numeric(18,4), transfer numeric(18,4), giro numeric(18,4), sisa_lama numeric(18,4),
  hapus boolean not null default false,
  dibuat timestamptz not null default now(),
  diubah timestamptz not null default now(),
  diubah_oleh text,
  rev bigint not null
);
create index if not exists baris_rev on baris (sheet, rev);
create index if not exists baris_pos on baris (sheet, pos) where not hapus;

-- Versi 2: persetujuan transfer (tf_) dan cek/giro (gr_) cabang oleh admin pusat
alter table baris
  add column if not exists tf_nilai numeric(18,4), add column if not exists tf_status text check (tf_status in ('setuju','tolak')),
  add column if not exists tf_oleh text, add column if not exists tf_waktu timestamptz, add column if not exists tf_catatan text,
  add column if not exists gr_nilai numeric(18,4), add column if not exists gr_status text check (gr_status in ('setuju','tolak')),
  add column if not exists gr_oleh text, add column if not exists gr_waktu timestamptz, add column if not exists gr_catatan text;

create table if not exists kiriman (id uuid primary key, pengguna uuid, waktu timestamptz not null default now());

create table if not exists riwayat (
  id bigserial primary key,
  waktu timestamptz not null default now(),
  sheet text,
  baris uuid,
  pengguna text not null,
  aksi text not null,
  nama text,
  rincian jsonb not null default '{}'
);
create index if not exists riwayat_sheet on riwayat (sheet, id desc);
create index if not exists riwayat_baris on riwayat (baris, id desc);

create table if not exists cadangan (
  id bigserial primary key,
  waktu timestamptz not null default now(),
  jenis text not null,
  pengguna text not null,
  jumlah int not null,
  isi bytea not null
);

-- Supabase membuka tabel lewat API publik. RLS tanpa kebijakan menutupnya;
-- aplikasi ini terhubung sebagai pemilik tabel sehingga tetap bisa bekerja.
alter table meta enable row level security;
alter table pengguna enable row level security;
alter table sesi enable row level security;
alter table login_gagal enable row level security;
alter table modal enable row level security;
alter table baris enable row level security;
alter table kiriman enable row level security;
alter table riwayat enable row level security;
alter table cadangan enable row level security;
`;
