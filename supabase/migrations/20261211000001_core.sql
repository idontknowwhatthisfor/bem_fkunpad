-- Tahap 0: core schema for Persuratan Kema FK Unpad.
-- All workflow writes go through SECURITY DEFINER functions; RLS only grants reads
-- (plus admin/SAK maintenance of master data).

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.peran as enum (
  'pengaju', 'sak', 'sekjen', 'ketua_bem', 'pembina', 'sbk', 'sbrt',
  'admin', 'editor', 'advokasi'
);
create type public.jenis_organisasi as enum ('kema', 'ukmf', 'bem_hima', 'seksi');
create type public.kelompok_dokumen as enum ('tor', 'surat_sbk', 'surat_non_sbk', 'lpj', 'sertifikat', 'notula');
create type public.status_dokumen as enum (
  'draf', 'diajukan', 'dikembalikan', 'dinomori', 'proses_ttd',
  'langkah_eksternal', 'selesai', 'ditolak', 'dibatalkan'
);
create type public.status_langkah as enum ('menunggu', 'aktif', 'disetujui', 'dikembalikan', 'ditolak', 'dilewati');
create type public.tahap_file as enum (
  'draf', 'dinomori', 'ttd_bem', 'ttd_pembina', 'final', 'lampiran', 'bukti_eksternal'
);

-- ---------------------------------------------------------------------------
-- Master data
-- ---------------------------------------------------------------------------
create table public.periode (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,                      -- '2026/2027'
  mulai date not null,
  selesai date not null,
  aktif boolean not null default false,
  check (selesai > mulai)
);
create unique index periode_satu_aktif on public.periode (aktif) where aktif;

create table public.pengguna (
  id uuid primary key default gen_random_uuid(),
  auth_id uuid unique references auth.users (id) on delete set null,
  email text not null unique check (email = lower(email)),
  nama text not null,
  npm text,
  telepon text,
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.organisasi (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,                      -- nama lengkap, tidak disingkat
  singkatan text not null unique,
  jenis public.jenis_organisasi not null,
  induk_id uuid references public.organisasi (id),
  pembina_id uuid references public.pengguna (id),
  ditahan boolean not null default false,
  ditahan_alasan text,
  created_at timestamptz not null default now()
);

create table public.pengguna_peran (
  id uuid primary key default gen_random_uuid(),
  pengguna_id uuid not null references public.pengguna (id) on delete cascade,
  peran public.peran not null,
  organisasi_id uuid references public.organisasi (id),
  aktif_dari date not null default current_date,
  aktif_sampai date,
  check (peran <> 'pengaju' or organisasi_id is not null),
  check (aktif_sampai is null or aktif_sampai >= aktif_dari)
);
create index on public.pengguna_peran (pengguna_id);

create table public.kegiatan (
  id uuid primary key default gen_random_uuid(),
  organisasi_id uuid not null references public.organisasi (id),
  nama text not null,
  mulai date not null,
  selesai date not null,
  tempat text,
  didanai_siat boolean not null default false,
  eksternal boolean not null default false,       -- diserahkan ke pihak eksternal: tambah TTD Dekan
  dibuat_oleh uuid references public.pengguna (id),
  created_at timestamptz not null default now(),
  check (selesai >= mulai)
);
create index on public.kegiatan (organisasi_id);

create table public.jenis_dokumen (
  kode text primary key,                          -- 'TOR', 'SURAT-SBK', ...
  nama text not null,
  kelompok public.kelompok_dokumen not null,
  butuh_tor boolean not null default false,
  tenggat jsonb not null default '{}',            -- {"min_hari_sebelum":30,"tolak":false} | {"hari_setelah_kegiatan":10}
  rantai jsonb not null default '[]',             -- [{"peran":"sak","label":"...","tahap_unggah":"dinomori","eksternal":false,"kondisi":null}]
  lampiran_wajib text[] not null default '{}',
  aktif boolean not null default true
);

-- 4 jenis surat SBK + 13 Non-SBK; SAK fills in the full list.
create table public.jenis_surat (
  kode text primary key,
  jenis_dokumen_kode text not null references public.jenis_dokumen (kode),
  nama text not null,
  tenggat jsonb not null default '{}',            -- overrides jenis_dokumen.tenggat (e.g. sarpras H-7)
  sarpras boolean not null default false,         -- adds SBRT handover step
  aktif boolean not null default true
);

create table public.pengaturan (
  kunci text primary key,
  nilai jsonb not null,
  diubah_at timestamptz not null default now(),
  diubah_oleh uuid references public.pengguna (id)
);

-- ---------------------------------------------------------------------------
-- Documents
-- ---------------------------------------------------------------------------
create table public.dokumen (
  id uuid primary key default gen_random_uuid(),
  jenis_kode text not null references public.jenis_dokumen (kode),
  jenis_surat_kode text references public.jenis_surat (kode),
  kegiatan_id uuid references public.kegiatan (id),
  organisasi_id uuid not null references public.organisasi (id),
  induk_id uuid references public.dokumen (id),   -- LPJ -> TOR
  periode_id uuid not null references public.periode (id),
  judul text not null,
  tujuan text,
  nama_file text,
  nomor text,                                     -- typed in by SAK (manual numbering)
  dinomori_at timestamptz,
  dinomori_oleh uuid references public.pengguna (id),
  status public.status_dokumen not null default 'draf',
  diajukan_at timestamptz,
  tenggat date,
  terlambat boolean not null default false,
  catatan_pengaju text,
  dibatalkan_alasan text,
  dibuat_oleh uuid references public.pengguna (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- A number is never reused within a type and period, cancelled documents included.
create unique index dokumen_nomor_unik on public.dokumen (jenis_kode, periode_id, lower(nomor)) where nomor is not null;
create index on public.dokumen (organisasi_id, status);
create index on public.dokumen (status);
create index dokumen_cari_trgm on public.dokumen
  using gin ((coalesce(nomor, '') || ' ' || judul || ' ' || coalesce(nama_file, '')) extensions.gin_trgm_ops);

create table public.versi_file (
  id uuid primary key default gen_random_uuid(),
  dokumen_id uuid not null references public.dokumen (id) on delete cascade,
  versi integer not null,
  tahap public.tahap_file not null,
  lampiran_jenis text,
  r2_key text not null unique,
  nama_asli text not null,
  mime text not null,
  ukuran bigint not null check (ukuran > 0 and ukuran <= 26214400),   -- 25 MB
  sha256 text,
  diunggah_oleh uuid references public.pengguna (id),
  catatan text,
  created_at timestamptz not null default now(),
  unique (dokumen_id, versi)
);

create table public.langkah_persetujuan (
  id uuid primary key default gen_random_uuid(),
  dokumen_id uuid not null references public.dokumen (id) on delete cascade,
  urutan integer not null,
  peran public.peran not null,
  label text not null,
  eksternal boolean not null default false,
  tahap_unggah public.tahap_file,
  status public.status_langkah not null default 'menunggu',
  pelaku_id uuid references public.pengguna (id),
  catatan text,
  aktif_sejak timestamptz,
  selesai_at timestamptz,
  reminded_at timestamptz,
  unique (dokumen_id, urutan)
);
create index on public.langkah_persetujuan (peran, status);

create table public.template (
  id uuid primary key default gen_random_uuid(),
  jenis_kode text references public.jenis_dokumen (kode),
  nama text not null,                             -- 'Format TOR', 'Formulir Tanda Terima TOR'
  versi integer not null,
  r2_key text not null unique,
  label text,                                     -- 'Mabim'
  aktif boolean not null default true,
  diunggah_oleh uuid references public.pengguna (id),
  created_at timestamptz not null default now(),
  unique (nama, versi)
);

create table public.notifikasi (
  id uuid primary key default gen_random_uuid(),
  pengguna_id uuid not null references public.pengguna (id) on delete cascade,
  dokumen_id uuid references public.dokumen (id) on delete cascade,
  jenis text not null,
  subjek text not null,
  isi text not null,
  dibuat_at timestamptz not null default now(),
  terkirim_at timestamptz,
  dibaca_at timestamptz,
  percobaan integer not null default 0,
  error text
);
create index notifikasi_outbox on public.notifikasi (dibuat_at) where terkirim_at is null;

create table public.log_aktivitas (
  id bigint generated always as identity primary key,
  pengguna_id uuid references public.pengguna (id),
  objek text not null,
  objek_id uuid,
  aksi text not null,
  detail jsonb not null default '{}',
  waktu timestamptz not null default now()
);
create index on public.log_aktivitas (objek, objek_id);

-- ---------------------------------------------------------------------------
-- Identity / role helpers (used by RLS and RPCs)
-- ---------------------------------------------------------------------------
create function public.auth_pengguna_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.pengguna p where p.auth_id = auth.uid() and p.aktif
$$;

create function public.has_role(p_peran public.peran) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.pengguna_peran r
    where r.pengguna_id = public.auth_pengguna_id()
      and r.peran = p_peran
      and current_date >= r.aktif_dari
      and (r.aktif_sampai is null or current_date <= r.aktif_sampai)
  )
$$;

create function public.my_org_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.organisasi_id from public.pengguna_peran r
  where r.pengguna_id = public.auth_pengguna_id()
    and r.peran = 'pengaju'
    and current_date >= r.aktif_dari
    and (r.aktif_sampai is null or current_date <= r.aktif_sampai)
$$;

create function public.is_pembina_of(p_org uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role('pembina') and exists (
    select 1 from public.organisasi o
    where o.id = p_org and o.pembina_id = public.auth_pengguna_id()
  )
$$;

-- Who may see a document (and its files, steps): PRD "Privasi".
create function public.dapat_lihat_dokumen(p_dokumen uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.dokumen;
begin
  select * into d from public.dokumen where id = p_dokumen;
  if not found then return false; end if;

  if d.organisasi_id in (select public.my_org_ids()) then return true; end if;
  if d.status = 'draf' then return false; end if;           -- drafts stay with the submitter

  if public.has_role('admin') or public.has_role('sak')
     or public.has_role('sekjen') or public.has_role('ketua_bem') then
    return true;
  end if;
  if public.is_pembina_of(d.organisasi_id) then return true; end if;

  return exists (
    select 1 from public.langkah_persetujuan l
    where l.dokumen_id = d.id
      and l.peran in ('sbk', 'sbrt')
      and public.has_role(l.peran)
  );
end $$;

-- Links a freshly signed-in Google account to its pre-registered pengguna row.
create function public.tautkan_akun() returns public.pengguna
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  p public.pengguna;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select lower(u.email) into v_email from auth.users u where u.id = auth.uid();

  update public.pengguna set auth_id = auth.uid()
  where email = v_email and auth_id is null and aktif
  returning * into p;

  if p.id is null then
    select * into p from public.pengguna where auth_id = auth.uid() and aktif;
  end if;
  return p;   -- null row = not on the allowlist
end $$;

create function public.handle_new_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.pengguna set auth_id = new.id
  where email = lower(new.email) and auth_id is null;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- Audit log: append-only
-- ---------------------------------------------------------------------------
create function public.catat(p_objek text, p_objek_id uuid, p_aksi text, p_detail jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.log_aktivitas (pengguna_id, objek, objek_id, aksi, detail)
  values (public.auth_pengguna_id(), p_objek, p_objek_id, p_aksi, coalesce(p_detail, '{}'))
$$;

create function public.tolak_ubah_log() returns trigger
language plpgsql as $$
begin
  raise exception 'log_aktivitas is append-only' using errcode = '42501';
end $$;

create trigger log_append_only
  before update or delete on public.log_aktivitas
  for each row execute function public.tolak_ubah_log();

create function public.audit_baris() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  v_id := case when tg_op = 'DELETE' then (to_jsonb(old) ->> 'id')::uuid else (to_jsonb(new) ->> 'id')::uuid end;
  perform public.catat(
    tg_table_name, v_id, lower(tg_op),
    jsonb_build_object(
      'lama', case when tg_op <> 'INSERT' then to_jsonb(old) end,
      'baru', case when tg_op <> 'DELETE' then to_jsonb(new) end
    )
  );
  return coalesce(new, old);
end $$;

create trigger audit after insert or update or delete on public.pengguna
  for each row execute function public.audit_baris();
create trigger audit after insert or update or delete on public.pengguna_peran
  for each row execute function public.audit_baris();
create trigger audit after insert or update or delete on public.organisasi
  for each row execute function public.audit_baris();
create trigger audit after insert or update or delete on public.periode
  for each row execute function public.audit_baris();
create trigger audit after insert or update or delete on public.template
  for each row execute function public.audit_baris();

create function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger touch before update on public.dokumen
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- File RPCs (files live in R2; the API route presigns, these record + authorize)
-- ---------------------------------------------------------------------------
create function public.boleh_unggah(p_dokumen uuid, p_tahap public.tahap_file) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.dokumen;
begin
  select * into d from public.dokumen where id = p_dokumen;
  if not found then return false; end if;

  -- Submitter: drafts and attachments while the document is theirs to edit.
  if d.organisasi_id in (select public.my_org_ids()) then
    if p_tahap in ('draf', 'lampiran') and d.status in ('draf', 'dikembalikan') then
      return true;
    end if;
    if p_tahap = 'bukti_eksternal' and exists (
      select 1 from public.langkah_persetujuan l
      where l.dokumen_id = d.id and l.status = 'aktif' and l.eksternal and l.peran = 'pengaju'
    ) then
      return true;
    end if;
  end if;

  -- Signer / checker on the currently active step.
  return exists (
    select 1 from public.langkah_persetujuan l
    where l.dokumen_id = d.id
      and l.status = 'aktif'
      and l.tahap_unggah = p_tahap
      and l.peran <> 'pengaju'
      and public.has_role(l.peran)
      and (l.peran <> 'pembina' or public.is_pembina_of(d.organisasi_id))
  );
end $$;

create function public.daftarkan_file(
  p_dokumen uuid,
  p_tahap public.tahap_file,
  p_r2_key text,
  p_nama_asli text,
  p_mime text,
  p_ukuran bigint,
  p_lampiran_jenis text default null,
  p_catatan text default null,
  p_sha256 text default null
) returns public.versi_file
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
  v public.versi_file;
  v_next integer;
begin
  if public.auth_pengguna_id() is null then
    raise exception 'akun belum terdaftar' using errcode = '42501';
  end if;

  select * into d from public.dokumen where id = p_dokumen for update;   -- serialises version numbers
  if not found then raise exception 'dokumen tidak ditemukan' using errcode = 'P0002'; end if;

  if not public.boleh_unggah(p_dokumen, p_tahap) then
    raise exception 'tidak berhak mengunggah tahap % untuk dokumen ini', p_tahap using errcode = '42501';
  end if;
  if p_r2_key not like 'dok/' || d.periode_id || '/' || d.organisasi_id || '/' || d.id || '/%' then
    raise exception 'r2_key tidak sesuai dokumen' using errcode = '22023';
  end if;
  if p_mime not in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/png', 'image/jpeg'
  ) then
    raise exception 'jenis file tidak diterima: %', p_mime using errcode = '22023';
  end if;
  if p_tahap = 'lampiran' and p_lampiran_jenis is null then
    raise exception 'lampiran_jenis wajib untuk lampiran' using errcode = '22023';
  end if;

  select coalesce(max(versi), 0) + 1 into v_next from public.versi_file where dokumen_id = d.id;

  insert into public.versi_file (dokumen_id, versi, tahap, lampiran_jenis, r2_key, nama_asli, mime, ukuran, sha256, diunggah_oleh, catatan)
  values (d.id, v_next, p_tahap, p_lampiran_jenis, p_r2_key, p_nama_asli, p_mime, p_ukuran, p_sha256, public.auth_pengguna_id(), p_catatan)
  returning * into v;

  perform public.catat('dokumen', d.id, 'unggah_file',
    jsonb_build_object('versi_file_id', v.id, 'versi', v.versi, 'tahap', p_tahap, 'nama', p_nama_asli));
  return v;
end $$;

-- Manual numbering (PRD: automation later). SAK types the number; uniqueness is enforced
-- by dokumen_nomor_unik. Workflow advancement is added in Tahap 1 (aksi_langkah).
create function public.isi_nomor(p_dokumen uuid, p_nomor text) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
begin
  if not (public.has_role('sak') or public.has_role('admin')) then
    raise exception 'hanya SAK yang bisa memberi nomor' using errcode = '42501';
  end if;
  if nullif(btrim(p_nomor), '') is null then
    raise exception 'nomor kosong' using errcode = '22023';
  end if;

  select * into d from public.dokumen where id = p_dokumen for update;
  if not found then raise exception 'dokumen tidak ditemukan' using errcode = 'P0002'; end if;
  if d.nomor is not null then
    raise exception 'dokumen sudah bernomor %', d.nomor using errcode = '23505';
  end if;
  if d.status in ('draf', 'dibatalkan', 'ditolak') then
    raise exception 'dokumen berstatus % tidak bisa dinomori', d.status using errcode = '22023';
  end if;

  begin
    update public.dokumen
    set nomor = btrim(p_nomor), dinomori_at = now(), dinomori_oleh = public.auth_pengguna_id()
    where id = d.id
    returning * into d;
  exception when unique_violation then
    raise exception 'nomor % sudah dipakai untuk jenis ini di periode ini', btrim(p_nomor) using errcode = '23505';
  end;

  perform public.catat('dokumen', d.id, 'isi_nomor', jsonb_build_object('nomor', d.nomor));
  return d;
end $$;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.periode enable row level security;
alter table public.pengguna enable row level security;
alter table public.organisasi enable row level security;
alter table public.pengguna_peran enable row level security;
alter table public.kegiatan enable row level security;
alter table public.jenis_dokumen enable row level security;
alter table public.jenis_surat enable row level security;
alter table public.pengaturan enable row level security;
alter table public.dokumen enable row level security;
alter table public.versi_file enable row level security;
alter table public.langkah_persetujuan enable row level security;
alter table public.template enable row level security;
alter table public.notifikasi enable row level security;
alter table public.log_aktivitas enable row level security;

-- Reference data: readable by any signed-in user; admin maintains it.
create policy baca on public.periode for select to authenticated using (true);
create policy kelola on public.periode for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
create policy baca on public.organisasi for select to authenticated using (true);
create policy kelola on public.organisasi for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
create policy baca on public.jenis_dokumen for select to authenticated using (true);
create policy kelola on public.jenis_dokumen for all to authenticated
  using (public.has_role('admin') or public.has_role('sak')) with check (public.has_role('admin') or public.has_role('sak'));
create policy baca on public.jenis_surat for select to authenticated using (true);
create policy kelola on public.jenis_surat for all to authenticated
  using (public.has_role('admin') or public.has_role('sak')) with check (public.has_role('admin') or public.has_role('sak'));
create policy baca on public.pengaturan for select to authenticated using (true);
create policy kelola on public.pengaturan for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
create policy baca on public.template for select to authenticated using (aktif or public.has_role('sak') or public.has_role('admin'));
create policy kelola on public.template for all to authenticated
  using (public.has_role('admin') or public.has_role('sak')) with check (public.has_role('admin') or public.has_role('sak'));

-- People: yourself, or admin/SAK. Names of others come from pengguna_publik.
create policy baca on public.pengguna for select to authenticated
  using (auth_id = auth.uid() or public.has_role('admin') or public.has_role('sak'));
create policy kelola on public.pengguna for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));
create policy baca on public.pengguna_peran for select to authenticated
  using (pengguna_id = public.auth_pengguna_id() or public.has_role('admin'));
create policy kelola on public.pengguna_peran for all to authenticated using (public.has_role('admin')) with check (public.has_role('admin'));

create view public.pengguna_publik with (security_barrier) as
  select id, nama from public.pengguna where aktif;

-- Activities: own org, BEM secretariat roles, pembina of the org.
create policy baca on public.kegiatan for select to authenticated using (
  organisasi_id in (select public.my_org_ids())
  or public.has_role('admin') or public.has_role('sak') or public.has_role('sekjen') or public.has_role('ketua_bem')
  or public.is_pembina_of(organisasi_id)
);
create policy buat on public.kegiatan for insert to authenticated
  with check (organisasi_id in (select public.my_org_ids()) or public.has_role('admin') or public.has_role('sak'));
create policy ubah on public.kegiatan for update to authenticated
  using (organisasi_id in (select public.my_org_ids()) or public.has_role('admin') or public.has_role('sak'))
  with check (organisasi_id in (select public.my_org_ids()) or public.has_role('admin') or public.has_role('sak'));

-- Documents and their children: read-only through RLS; writes via RPCs.
create policy baca on public.dokumen for select to authenticated using (public.dapat_lihat_dokumen(id));
create policy baca on public.versi_file for select to authenticated using (public.dapat_lihat_dokumen(dokumen_id));
create policy baca on public.langkah_persetujuan for select to authenticated using (public.dapat_lihat_dokumen(dokumen_id));

create policy baca on public.notifikasi for select to authenticated using (pengguna_id = public.auth_pengguna_id());
create policy tandai_dibaca on public.notifikasi for update to authenticated
  using (pengguna_id = public.auth_pengguna_id()) with check (pengguna_id = public.auth_pengguna_id());

create policy baca on public.log_aktivitas for select to authenticated using (public.has_role('admin') or public.has_role('sak'));

-- Explicit Data API grants: the project does not auto-grant new tables, so every table
-- the app reads is listed here. RLS then decides which rows. anon gets nothing.
grant usage on schema public to authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on
  public.periode, public.organisasi, public.pengguna, public.pengguna_peran,
  public.jenis_dokumen, public.jenis_surat, public.pengaturan, public.template
  to authenticated;                                -- policies limit these to admin / SAK
grant insert, update on public.kegiatan to authenticated;
grant update (dibaca_at) on public.notifikasi to authenticated;

-- Belt and braces in case the auto-grant setting is ever turned on:
-- no direct writes to workflow tables or the log.
revoke insert, update, delete on public.dokumen, public.versi_file, public.langkah_persetujuan, public.log_aktivitas
  from anon, authenticated;
revoke insert, delete on public.notifikasi from anon, authenticated;
revoke all on all tables in schema public from anon;

-- Helper functions are callable by signed-in users only.
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.auth_pengguna_id(), public.has_role(public.peran), public.my_org_ids(), public.is_pembina_of(uuid),
  public.dapat_lihat_dokumen(uuid), public.tautkan_akun(), public.boleh_unggah(uuid, public.tahap_file),
  public.daftarkan_file(uuid, public.tahap_file, text, text, text, bigint, text, text, text),
  public.isi_nomor(uuid, text)
  to authenticated;
revoke execute on function public.catat(text, uuid, text, jsonb) from authenticated;
