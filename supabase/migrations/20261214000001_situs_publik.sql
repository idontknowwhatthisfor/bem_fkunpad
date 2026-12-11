-- Public site: cabinet profile, people, departments, programs, news, agenda, aspirasi.
-- Content is readable by everyone (anon); editors/admins write it. Aspirasi is
-- submitted anonymously through an RPC and read only by advokasi/admin.

create type public.status_aspirasi as enum ('baru', 'ditinjau', 'ditindaklanjuti', 'selesai', 'ditolak');

create table public.kabinet (
  id uuid primary key default gen_random_uuid(),
  nama text not null,                 -- "Kabinet ..."
  periode_nama text,                  -- "2027/2028"
  deskripsi text,
  visi text,
  misi text[] not null default '{}',
  foto_key text,                      -- R2 key under pub/
  aktif boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index kabinet_satu_aktif on public.kabinet (aktif) where aktif;

create table public.pengurus (
  id uuid primary key default gen_random_uuid(),
  kabinet_id uuid not null references public.kabinet (id) on delete cascade,
  jabatan text not null,
  nama text not null,
  angkatan text,
  foto_key text,
  urutan integer not null default 0
);

create table public.departemen (
  id uuid primary key default gen_random_uuid(),
  kabinet_id uuid not null references public.kabinet (id) on delete cascade,
  nama text not null,
  deskripsi text,
  kepala text,
  urutan integer not null default 0
);

create table public.program (
  id uuid primary key default gen_random_uuid(),
  kabinet_id uuid not null references public.kabinet (id) on delete cascade,
  departemen text,
  judul text not null,
  deskripsi text,
  unggulan boolean not null default true,
  urutan integer not null default 0
);

create table public.berita (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  judul text not null,
  kategori text,
  ringkasan text,
  isi text not null default '',
  cover_key text,
  terbit_at timestamptz,              -- null = draft
  dibuat_oleh uuid references public.pengguna (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.berita (terbit_at desc) where terbit_at is not null;
create trigger touch before update on public.berita for each row execute function public.set_updated_at();

create table public.agenda (
  id uuid primary key default gen_random_uuid(),
  judul text not null,
  mulai timestamptz not null,
  tempat text,
  deskripsi text,
  terbit boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.agenda (mulai);

create table public.aspirasi (
  id uuid primary key default gen_random_uuid(),
  kode_lacak text not null unique,
  kategori text not null,
  isi text not null check (char_length(isi) between 10 and 5000),
  anonim boolean not null default true,
  nama text,                          -- only stored when the sender chose not to be anonymous
  npm text,
  kontak text,
  status public.status_aspirasi not null default 'baru',
  tindak_lanjut text,                 -- public follow-up, shown on the tracking page
  ditangani_oleh uuid references public.pengguna (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not anonim or (nama is null and npm is null and kontak is null))
);
create index on public.aspirasi (status, created_at desc);
create trigger touch before update on public.aspirasi for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
create function public.is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role('editor') or public.has_role('admin')
$$;

create function public.is_advokasi() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_role('advokasi') or public.has_role('admin')
$$;

alter table public.kabinet enable row level security;
alter table public.pengurus enable row level security;
alter table public.departemen enable row level security;
alter table public.program enable row level security;
alter table public.berita enable row level security;
alter table public.agenda enable row level security;
alter table public.aspirasi enable row level security;

create policy baca on public.kabinet for select to anon, authenticated using (true);
create policy baca on public.pengurus for select to anon, authenticated using (true);
create policy baca on public.departemen for select to anon, authenticated using (true);
create policy baca on public.program for select to anon, authenticated using (true);
create policy baca on public.berita for select to anon, authenticated
  using ((terbit_at is not null and terbit_at <= now()) or (auth.uid() is not null and public.is_editor()));
create policy baca on public.agenda for select to anon, authenticated
  using (terbit or (auth.uid() is not null and public.is_editor()));

create policy kelola on public.kabinet for all to authenticated using (public.is_editor()) with check (public.is_editor());
create policy kelola on public.pengurus for all to authenticated using (public.is_editor()) with check (public.is_editor());
create policy kelola on public.departemen for all to authenticated using (public.is_editor()) with check (public.is_editor());
create policy kelola on public.program for all to authenticated using (public.is_editor()) with check (public.is_editor());
create policy kelola on public.berita for all to authenticated using (public.is_editor()) with check (public.is_editor());
create policy kelola on public.agenda for all to authenticated using (public.is_editor()) with check (public.is_editor());

create policy baca on public.aspirasi for select to authenticated using (public.is_advokasi());
create policy tangani on public.aspirasi for update to authenticated using (public.is_advokasi()) with check (public.is_advokasi());

grant select on public.kabinet, public.pengurus, public.departemen, public.program, public.berita, public.agenda to anon, authenticated;
grant insert, update, delete on public.kabinet, public.pengurus, public.departemen, public.program, public.berita, public.agenda to authenticated;
grant select on public.aspirasi to authenticated;
grant update (status, tindak_lanjut, ditangani_oleh) on public.aspirasi to authenticated;
grant all on public.kabinet, public.pengurus, public.departemen, public.program, public.berita, public.agenda, public.aspirasi to service_role;

-- ---------------------------------------------------------------------------
-- Aspirasi intake (anyone, signed in or not) and tracking by code.
create function public.kirim_aspirasi(
  p_kategori text, p_isi text, p_anonim boolean default true,
  p_nama text default null, p_npm text default null, p_kontak text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_kode text;
begin
  if p_kategori not in ('Akademik', 'Fasilitas', 'Kesejahteraan', 'Organisasi', 'Lainnya') then
    raise exception 'Pilih kategori aspirasi.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_isi, ''))) < 10 then
    raise exception 'Tulis aspirasi minimal 10 karakter.' using errcode = '22023';
  end if;
  if char_length(p_isi) > 5000 then
    raise exception 'Aspirasi maksimal 5000 karakter.' using errcode = '22023';
  end if;
  if not coalesce(p_anonim, true) and nullif(btrim(p_kontak), '') is null then
    raise exception 'Isi kontak agar kami bisa menghubungimu, atau kirim secara anonim.' using errcode = '22023';
  end if;
  -- Crude flood guard: the form is public.
  if (select count(*) from public.aspirasi where created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'Terlalu banyak kiriman saat ini. Coba lagi beberapa menit lagi.' using errcode = '22023';
  end if;

  v_kode := 'ASP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4) || '-' ||
                           substr(replace(gen_random_uuid()::text, '-', ''), 1, 4) || '-' ||
                           substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));
  insert into public.aspirasi (kode_lacak, kategori, isi, anonim, nama, npm, kontak)
  values (
    v_kode, p_kategori, btrim(p_isi), coalesce(p_anonim, true),
    case when coalesce(p_anonim, true) then null else nullif(btrim(p_nama), '') end,
    case when coalesce(p_anonim, true) then null else nullif(btrim(p_npm), '') end,
    case when coalesce(p_anonim, true) then null else nullif(btrim(p_kontak), '') end
  );
  return v_kode;
end $$;

create function public.lacak_aspirasi(p_kode text)
returns table (kategori text, status public.status_aspirasi, tindak_lanjut text, dikirim timestamptz, diperbarui timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.kategori, a.status, a.tindak_lanjut, a.created_at, a.updated_at
  from public.aspirasi a
  where a.kode_lacak = upper(btrim(p_kode))
$$;

revoke execute on function public.is_editor(), public.is_advokasi(), public.kirim_aspirasi(text, text, boolean, text, text, text), public.lacak_aspirasi(text)
  from public, anon, authenticated;
grant execute on function public.is_editor(), public.is_advokasi() to authenticated;
grant execute on function public.kirim_aspirasi(text, text, boolean, text, text, text), public.lacak_aspirasi(text) to anon, authenticated;
-- RLS on public tables calls is_editor() for anon too (guarded by auth.uid() is not null, but
-- the function must still be executable to plan the policy).
grant execute on function public.is_editor() to anon;
