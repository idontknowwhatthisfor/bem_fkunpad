-- Submitters, recipients and signers found in the "Surat belum dinomor" review (12 Dec 2026).
--
-- * Submitters: an organisation (as before), a tutor group / Academic Club, or an individual
--   student. Groups and individuals have no organisation: the document belongs to the
--   student who created it (dokumen.dibuat_oleh).
-- * Recipients: internal_bem (BEM office or department), fakultas (Dean's office and faculty
--   units) or eksternal (outside the faculty). The chain follows the recipient.
-- * Signers: tutor groups add their supervising doctor (outside the website, signed file
--   uploaded as proof); the Pembina step only applies to organisations that have one.
-- * SAK can correct the letter type and recipient while checking, and sees when the same
--   file was already submitted with another document.

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------
create type public.jenis_pengaju as enum ('organisasi', 'kelompok', 'perorangan');
create type public.jenis_tujuan as enum ('internal_bem', 'fakultas', 'eksternal');

alter table public.dokumen
  add column jenis_pengaju public.jenis_pengaju not null default 'organisasi',
  add column pengaju_nama text,                   -- display label: org abbreviation, group name, or NPM + name
  add column kelompok_nama text,                  -- 'Tutor 8 Cardiovascular System'
  add column pembimbing_nama text,                -- supervising doctor of a tutor group
  add column tujuan_jenis public.jenis_tujuan,
  add column tujuan_organisasi_id uuid references public.organisasi (id);
alter table public.dokumen alter column organisasi_id drop not null;
alter table public.dokumen add constraint dokumen_pemilik check ((jenis_pengaju = 'organisasi') = (organisasi_id is not null));
alter table public.dokumen add constraint dokumen_tujuan_org check (tujuan_organisasi_id is null or tujuan_jenis = 'internal_bem');
create index dokumen_pribadi on public.dokumen (dibuat_oleh) where organisasi_id is null;
create index dokumen_tujuan_org_idx on public.dokumen (tujuan_organisasi_id) where tujuan_organisasi_id is not null;
create index versi_file_sha256 on public.versi_file (sha256) where sha256 is not null;

-- An external step that is only done once the signed file is uploaded (supervising doctor).
alter table public.langkah_persetujuan add column butuh_bukti boolean not null default false;

update public.dokumen d set pengaju_nama = o.singkatan from public.organisasi o where o.id = d.organisasi_id;
update public.dokumen set tujuan_jenis = 'fakultas' where jenis_kode = 'SURAT-SBK' and tujuan_jenis is null;

-- Campus email domains that may sign in without being registered first (role: mahasiswa).
insert into public.pengaturan (kunci, nilai) values ('domain_mahasiswa', '["mail.unpad.ac.id", "unpad.ac.id"]')
on conflict (kunci) do nothing;

-- ---------------------------------------------------------------------------
-- Ownership and step-holder helpers
-- ---------------------------------------------------------------------------

-- The caller's own document: one of their organisations', or a group / individual document
-- they created.
create function public.milik_saya(p_dokumen uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.dokumen d
    where d.id = p_dokumen
      and case when d.organisasi_id is not null then d.organisasi_id in (select public.my_org_ids())
               else d.dibuat_oleh = public.auth_pengguna_id() end
  )
$$;

-- Who gets the submitter's notifications.
create function public._pemilik_dokumen(p_dokumen uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case when d.organisasi_id is not null then public._anggota_org(d.organisasi_id)
              else array_remove(array[d.dibuat_oleh], null) end
  from public.dokumen d where d.id = p_dokumen
$$;

-- Whether the caller holds a step (may act on it when it is active).
create function public._boleh_langkah(p_langkah uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case l.peran
        when 'pengaju' then public.milik_saya(d.id)
        when 'penerima' then d.tujuan_organisasi_id is not null and d.tujuan_organisasi_id in (select public.my_org_ids())
        when 'pembina' then d.organisasi_id is not null and public.is_pembina_of(d.organisasi_id)
        else public.has_role(l.peran) end
    from public.langkah_persetujuan l join public.dokumen d on d.id = l.dokumen_id
    where l.id = p_langkah
  ), false)
$$;

create or replace function public._pemegang_langkah(p_langkah uuid) returns uuid[]
language plpgsql stable security definer set search_path = '' as $$
declare
  l public.langkah_persetujuan;
  d public.dokumen;
begin
  select * into l from public.langkah_persetujuan where id = p_langkah;
  select * into d from public.dokumen where id = l.dokumen_id;
  if l.peran = 'pengaju' then return coalesce(public._pemilik_dokumen(d.id), '{}'); end if;
  if l.peran = 'penerima' then return public._anggota_org(d.tujuan_organisasi_id); end if;
  return (
    select coalesce(array_agg(distinct r.pengguna_id), '{}')
    from public.pengguna_peran r join public.pengguna p on p.id = r.pengguna_id and p.aktif
    where r.peran = l.peran
      and current_date >= r.aktif_dari and (r.aktif_sampai is null or current_date <= r.aktif_sampai)
      and (l.peran <> 'pembina' or exists (
        select 1 from public.organisasi o where o.id = d.organisasi_id and o.pembina_id = r.pengguna_id))
  );
end $$;

-- R2 prefix of a document: dok/{periode}/{organisasi | u-<creator>}/{dokumen}/
create function public._prefix_dokumen(p_dokumen uuid) returns text
language sql stable security definer set search_path = '' as $$
  select 'dok/' || d.periode_id || '/' || coalesce(d.organisasi_id::text, 'u-' || d.dibuat_oleh::text) || '/' || d.id || '/'
  from public.dokumen d where d.id = p_dokumen
$$;

-- The steps of the document type's chain that apply to this document, numbered from 1.
-- "kondisi" is one condition or a list that must all hold.
create function public._rantai_dokumen(p_dokumen uuid) returns table (urut integer, step jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.dokumen;
  j public.jenis_dokumen;
  s public.jenis_surat;
  k public.kegiatan;
  o public.organisasi;
  v_step jsonb;
  v_kond text;
  v_ok boolean;
  v_ikut boolean;
  v_n integer := 0;
begin
  select * into d from public.dokumen where id = p_dokumen;
  select * into j from public.jenis_dokumen where kode = d.jenis_kode;
  if d.jenis_surat_kode is not null then select * into s from public.jenis_surat where kode = d.jenis_surat_kode; end if;
  if d.kegiatan_id is not null then select * into k from public.kegiatan where id = d.kegiatan_id; end if;
  if d.organisasi_id is not null then select * into o from public.organisasi where id = d.organisasi_id; end if;

  for v_step in select e from jsonb_array_elements(j.rantai) with ordinality as t (e, n) order by n loop
    v_ikut := true;
    for v_kond in
      select jsonb_array_elements_text(case jsonb_typeof(v_step -> 'kondisi')
        when 'array' then v_step -> 'kondisi'
        when 'string' then jsonb_build_array(v_step -> 'kondisi')
        else '[]'::jsonb end)
    loop
      v_ok := case v_kond
        when 'kegiatan_eksternal'  then coalesce(k.eksternal, false)
        when 'didanai_siat'        then coalesce(k.didanai_siat, false)
        when 'sarpras'             then coalesce(s.sarpras, false)
        when 'pengaju_organisasi'  then d.jenis_pengaju = 'organisasi'
        when 'pengaju_kelompok'    then d.jenis_pengaju = 'kelompok'
        when 'pengaju_perorangan'  then d.jenis_pengaju = 'perorangan'
        when 'punya_pembina'       then o.pembina_id is not null
        when 'tujuan_internal_bem' then coalesce(d.tujuan_jenis = 'internal_bem', false)
        when 'tujuan_fakultas'     then coalesce(d.tujuan_jenis = 'fakultas', false)
        when 'tujuan_eksternal'    then coalesce(d.tujuan_jenis = 'eksternal', false)
      end;
      if v_ok is null then raise exception 'Kondisi rantai tidak dikenal: %', v_kond; end if;
      v_ikut := v_ikut and v_ok;
    end loop;
    if v_ikut then
      v_n := v_n + 1;
      urut := v_n;
      step := v_step;
      return next;
    end if;
  end loop;
end $$;

-- Inserts the chain steps numbered above p_dari for one round.
create function public._buat_langkah(p_dokumen uuid, p_putaran integer, p_dari integer default 0) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
  v_n integer;
begin
  select * into d from public.dokumen where id = p_dokumen;
  insert into public.langkah_persetujuan (dokumen_id, putaran, urutan, peran, label, eksternal, tahap_unggah, butuh_nomor, butuh_bukti)
  select d.id, p_putaran, r.urut, (r.step ->> 'peran')::public.peran, r.step ->> 'label',
         coalesce((r.step ->> 'eksternal')::boolean, false),
         (r.step ->> 'tahap_unggah')::public.tahap_file,
         coalesce((r.step ->> 'nomor')::boolean, false) and d.nomor is null,
         coalesce((r.step ->> 'bukti')::boolean, false)
  from public._rantai_dokumen(d.id) r
  where r.urut > p_dari;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Recipient fields after a change: SBK letters always go to the Dean's office, non-letters
-- have no recipient category, and only internal letters name a BEM department.
create function public._cek_tujuan_org(p_org uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_org is not null and not exists (select 1 from public.organisasi where id = p_org and jenis in ('kema', 'seksi')) then
    raise exception 'Tujuan internal harus BEM atau salah satu departemennya.' using errcode = '22023';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Visibility and uploads
-- ---------------------------------------------------------------------------
create or replace function public.dapat_lihat_dokumen(p_dokumen uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.dokumen;
begin
  select * into d from public.dokumen where id = p_dokumen;
  if not found then return false; end if;

  if public.milik_saya(d.id) then return true; end if;
  if d.status = 'draf' then return false; end if;           -- drafts stay with the submitter

  if public.has_role('admin') or public.has_role('sak')
     or public.has_role('sekjen') or public.has_role('ketua_bem') then
    return true;
  end if;
  if d.organisasi_id is not null and public.is_pembina_of(d.organisasi_id) then return true; end if;
  -- The BEM department an internal letter is addressed to.
  if d.tujuan_organisasi_id is not null and d.tujuan_organisasi_id in (select public.my_org_ids()) then return true; end if;

  return exists (
    select 1 from public.langkah_persetujuan l
    where l.dokumen_id = d.id
      and l.peran in ('sbk', 'sbrt')
      and public.has_role(l.peran)
  );
end $$;

create or replace function public.boleh_unggah(p_dokumen uuid, p_tahap public.tahap_file) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  d public.dokumen;
begin
  select * into d from public.dokumen where id = p_dokumen;
  if not found then return false; end if;

  -- Submitter: drafts and attachments while the document is theirs to edit.
  if public.milik_saya(d.id) then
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
      and public._boleh_langkah(l.id)
  );
end $$;

create or replace function public.daftarkan_file(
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
  if p_r2_key not like public._prefix_dokumen(d.id) || '%' then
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
  if p_sha256 is not null and p_sha256 !~ '^[0-9a-f]{64}$' then
    raise exception 'sha256 tidak valid' using errcode = '22023';
  end if;

  -- One counter for main files (every stage), another for attachments.
  select coalesce(max(versi), 0) + 1 into v_next
  from public.versi_file
  where dokumen_id = d.id and (tahap = 'lampiran') = (p_tahap = 'lampiran');

  insert into public.versi_file (dokumen_id, versi, tahap, lampiran_jenis, r2_key, nama_asli, mime, ukuran, sha256, diunggah_oleh, catatan)
  values (d.id, v_next, p_tahap, p_lampiran_jenis, p_r2_key, p_nama_asli, p_mime, p_ukuran, p_sha256, public.auth_pengguna_id(), p_catatan)
  returning * into v;

  perform public.catat('dokumen', d.id, 'unggah_file',
    jsonb_build_object('versi_file_id', v.id, 'versi', v.versi, 'tahap', p_tahap, 'nama', p_nama_asli));
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- Drafts
-- ---------------------------------------------------------------------------
create or replace function public.simpan_dokumen(p_dokumen uuid, p_data jsonb) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
  j public.jenis_dokumen;
  s public.jenis_surat;
  k public.kegiatan;
  i public.dokumen;
  o public.organisasi;
  u public.pengguna;
  v_orgs uuid[] := array(select public.my_org_ids());
  v_jp public.jenis_pengaju;
  v_org uuid;
  v_periode uuid;
  v_label text;
  v_pemilik text;
  v_jk text;
  v_kelompok public.kelompok_dokumen;
  v_tj public.jenis_tujuan;
  v_torg uuid;
begin
  if p_dokumen is null then
    v_jp := coalesce(nullif(p_data ->> 'jenis_pengaju', ''), 'organisasi')::public.jenis_pengaju;
    if v_jp = 'organisasi' then
      v_org := coalesce((p_data ->> 'organisasi_id')::uuid, case when cardinality(v_orgs) = 1 then v_orgs[1] end);
      if v_org is null or not (v_org = any (v_orgs)) then
        raise exception 'Pilih organisasi yang kamu wakili.' using errcode = '42501';
      end if;
    elsif not public.has_role('mahasiswa') then
      raise exception 'Pengajuan kelompok atau perorangan hanya untuk akun mahasiswa.' using errcode = '42501';
    end if;
    select id into v_periode from public.periode where aktif;
    if v_periode is null then raise exception 'Belum ada periode aktif.' using errcode = '22023'; end if;
    insert into public.dokumen (jenis_kode, jenis_pengaju, organisasi_id, periode_id, judul, dibuat_oleh)
    values (p_data ->> 'jenis_kode', v_jp, v_org, v_periode,
            coalesce(nullif(btrim(p_data ->> 'judul'), ''), 'Tanpa judul'), public.auth_pengguna_id())
    returning * into d;
  else
    select * into d from public.dokumen where id = p_dokumen for update;
    if not found or not public.milik_saya(d.id) then
      raise exception 'Dokumen tidak ditemukan.' using errcode = 'P0002';
    end if;
    if d.status not in ('draf', 'dikembalikan') then
      raise exception 'Dokumen berstatus % tidak bisa diubah.', d.status using errcode = '22023';
    end if;
  end if;

  -- Recipient fields are worked out first: the table checks them on every update.
  v_jk := case when d.putaran = 0 and p_data ? 'jenis_kode' then p_data ->> 'jenis_kode' else d.jenis_kode end;
  select kelompok into v_kelompok from public.jenis_dokumen where kode = v_jk;
  v_tj := case when p_data ? 'tujuan_jenis' then nullif(p_data ->> 'tujuan_jenis', '')::public.jenis_tujuan else d.tujuan_jenis end;
  v_torg := case when p_data ? 'tujuan_organisasi_id' then nullif(p_data ->> 'tujuan_organisasi_id', '')::uuid else d.tujuan_organisasi_id end;
  if v_kelompok = 'surat_sbk' then v_tj := 'fakultas';
  elsif v_kelompok is distinct from 'surat_non_sbk' then v_tj := null;
  end if;
  if v_tj is distinct from 'internal_bem' then v_torg := null; end if;
  perform public._cek_tujuan_org(v_torg);

  update public.dokumen set
    jenis_kode       = v_jk,
    jenis_surat_kode = case when p_data ? 'jenis_surat_kode' then p_data ->> 'jenis_surat_kode' else jenis_surat_kode end,
    kegiatan_id      = case when p_data ? 'kegiatan_id' then (p_data ->> 'kegiatan_id')::uuid else kegiatan_id end,
    induk_id         = case when p_data ? 'induk_id' then (p_data ->> 'induk_id')::uuid else induk_id end,
    judul            = case when p_data ? 'judul' then coalesce(nullif(btrim(p_data ->> 'judul'), ''), judul) else judul end,
    tujuan           = case when p_data ? 'tujuan' then p_data ->> 'tujuan' else tujuan end,
    tujuan_jenis     = v_tj,
    tujuan_organisasi_id = v_torg,
    kelompok_nama    = case when jenis_pengaju <> 'kelompok' then null
                            when p_data ? 'kelompok_nama' then nullif(btrim(p_data ->> 'kelompok_nama'), '') else kelompok_nama end,
    pembimbing_nama  = case when jenis_pengaju <> 'kelompok' then null
                            when p_data ? 'pembimbing_nama' then nullif(btrim(p_data ->> 'pembimbing_nama'), '') else pembimbing_nama end,
    tanggal_pakai    = case when p_data ? 'tanggal_pakai' then (p_data ->> 'tanggal_pakai')::date else tanggal_pakai end,
    gedung           = case when p_data ? 'gedung' then nullif(upper(btrim(p_data ->> 'gedung')), '') else gedung end,
    jumlah           = case when p_data ? 'jumlah' then (p_data ->> 'jumlah')::int else jumlah end,
    catatan_pengaju  = case when p_data ? 'catatan_pengaju' then p_data ->> 'catatan_pengaju' else catatan_pengaju end
  where id = d.id
  returning * into d;

  select * into j from public.jenis_dokumen where kode = d.jenis_kode and aktif;
  if not found then raise exception 'Jenis dokumen tidak dikenal.' using errcode = '22023'; end if;
  if d.jenis_surat_kode is not null then
    select * into s from public.jenis_surat where kode = d.jenis_surat_kode and jenis_dokumen_kode = d.jenis_kode and aktif;
    if not found then raise exception 'Jenis surat tidak sesuai kelompok surat.' using errcode = '22023'; end if;
  end if;
  if d.organisasi_id is null then
    if j.kelompok not in ('surat_sbk', 'surat_non_sbk') then
      raise exception 'Pengajuan kelompok atau perorangan hanya untuk surat.' using errcode = '22023';
    end if;
    if d.kegiatan_id is not null or d.induk_id is not null then
      raise exception 'Kegiatan dan TOR hanya untuk pengajuan organisasi.' using errcode = '22023';
    end if;
  end if;
  if d.kegiatan_id is not null then
    select * into k from public.kegiatan where id = d.kegiatan_id;
    if not found or k.organisasi_id <> d.organisasi_id then
      raise exception 'Kegiatan bukan milik organisasi ini.' using errcode = '22023';
    end if;
  end if;
  if d.induk_id is not null then
    select * into i from public.dokumen where id = d.induk_id;
    if not found or i.organisasi_id <> d.organisasi_id or i.jenis_kode <> 'TOR' then
      raise exception 'Dokumen induk harus TOR organisasi ini.' using errcode = '22023';
    end if;
  end if;

  if d.organisasi_id is not null then
    select * into o from public.organisasi where id = d.organisasi_id;
    v_pemilik := o.singkatan;
  elsif d.jenis_pengaju = 'kelompok' then
    v_pemilik := coalesce(d.kelompok_nama, 'Kelompok');
  else
    select * into u from public.pengguna where id = d.dibuat_oleh;
    v_pemilik := concat_ws(' ', nullif(btrim(u.npm), ''), u.nama);
  end if;
  v_label := case j.kelompok when 'tor' then 'TOR' when 'lpj' then 'LPJ' when 'sertifikat' then 'Sertifikat'
                             when 'notula' then 'Notula' else 'Surat' end;
  update public.dokumen
  set pengaju_nama = v_pemilik, nama_file = format('[%s] %s_%s', v_pemilik, v_label, coalesce(k.nama, d.judul))
  where id = d.id returning * into d;

  perform public.catat('dokumen', d.id, case when p_dokumen is null then 'buat' else 'ubah' end, p_data);
  return d;
end $$;

-- ---------------------------------------------------------------------------
-- Submit / resubmit
-- ---------------------------------------------------------------------------
create or replace function public.ajukan_dokumen(p_dokumen uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
  j public.jenis_dokumen;
  s public.jenis_surat;
  k public.kegiatan;
  o public.organisasi;
  v_rule jsonb;
  v_tgl date;
  v_hari integer;
  v_kembali timestamptz;
  v_peringatan text[] := '{}';
  v_terlambat boolean;
  v_tenggat date;
  v_putaran integer;
  v_nama text;
  v_pertama public.langkah_persetujuan;
begin
  select * into d from public.dokumen where id = p_dokumen for update;
  if not found or not public.milik_saya(d.id) then
    raise exception 'Dokumen tidak ditemukan.' using errcode = 'P0002';
  end if;
  if d.status not in ('draf', 'dikembalikan') then
    raise exception 'Dokumen berstatus % tidak bisa diajukan.', d.status using errcode = '22023';
  end if;

  if d.organisasi_id is not null then
    select * into o from public.organisasi where id = d.organisasi_id;
    if o.ditahan then
      raise exception 'Pengajuan organisasi ini ditahan: %', coalesce(o.ditahan_alasan, 'hubungi SAK') using errcode = '22023';
    end if;
  elsif not public.has_role('mahasiswa') then
    raise exception 'Pengajuan kelompok atau perorangan hanya untuk akun mahasiswa.' using errcode = '42501';
  end if;

  select * into j from public.jenis_dokumen where kode = d.jenis_kode;
  if d.jenis_surat_kode is not null then select * into s from public.jenis_surat where kode = d.jenis_surat_kode; end if;
  if d.kegiatan_id is not null then select * into k from public.kegiatan where id = d.kegiatan_id; end if;

  if j.kelompok in ('surat_sbk', 'surat_non_sbk') then
    if d.jenis_surat_kode is null then raise exception 'Pilih jenis surat.' using errcode = '22023'; end if;
    if nullif(btrim(d.tujuan), '') is null then raise exception 'Isi tujuan surat.' using errcode = '22023'; end if;
    if d.tujuan_jenis is null then raise exception 'Pilih kategori tujuan surat.' using errcode = '22023'; end if;
    if d.tujuan_jenis = 'internal_bem' and d.tujuan_organisasi_id is null then
      raise exception 'Pilih departemen BEM yang dituju.' using errcode = '22023';
    end if;
  end if;
  if d.jenis_pengaju = 'kelompok' and (d.kelompok_nama is null or d.pembimbing_nama is null) then
    raise exception 'Isi nama kelompok dan dokter pembimbing.' using errcode = '22023';
  end if;
  if j.butuh_tor and d.induk_id is null then
    raise exception 'Pilih TOR terkait.' using errcode = '22023';
  end if;
  if j.kelompok = 'sertifikat' and (d.kegiatan_id is null or d.jumlah is null) then
    raise exception 'Isi kegiatan dan jumlah sertifikat.' using errcode = '22023';
  end if;

  -- A new file is needed for every round: the first draft, or the revision after a return.
  select max(selesai_at) into v_kembali from public.langkah_persetujuan
  where dokumen_id = d.id and status = 'dikembalikan';
  if j.butuh_file and not exists (
    select 1 from public.versi_file
    where dokumen_id = d.id and tahap = 'draf' and created_at > coalesce(v_kembali, '-infinity'::timestamptz)
  ) then
    raise exception '%', case when v_kembali is null then 'Unggah file dokumen dulu.' else 'Unggah file revisi dulu.' end
      using errcode = '22023';
  end if;
  foreach v_nama in array j.lampiran_wajib loop
    if not exists (select 1 from public.versi_file where dokumen_id = d.id and tahap = 'lampiran' and lampiran_jenis = v_nama) then
      raise exception 'Lampiran wajib belum diunggah: %', v_nama using errcode = '22023';
    end if;
  end loop;

  -- Deadlines are judged on the first submission only.
  v_terlambat := d.terlambat;
  v_tenggat := d.tenggat;
  v_rule := case when s.kode is not null and s.tenggat <> '{}'::jsonb then s.tenggat else j.tenggat end;
  v_tgl := coalesce(d.tanggal_pakai, k.mulai);
  if d.putaran = 0 and v_rule ? 'min_hari_sebelum' then
    if v_tgl is null then
      raise exception 'Isi tanggal kegiatan atau tanggal pemakaian.' using errcode = '22023';
    end if;
    v_hari := v_tgl - public._hari_ini();
    if v_hari < (v_rule ->> 'min_hari_sebelum')::int then
      if coalesce((v_rule ->> 'tolak')::boolean, false) then
        raise exception 'Paling lambat H-%: tanggal % tinggal % hari lagi.', v_rule ->> 'min_hari_sebelum', v_tgl, v_hari
          using errcode = '22023';
      end if;
      v_terlambat := true;
      v_peringatan := v_peringatan || format('Diajukan kurang dari H-%s: ditandai terlambat dan tidak masuk publikasi bulanan.', v_rule ->> 'min_hari_sebelum');
    end if;
  end if;
  if v_rule ? 'konfirmasi_sbrt' and v_tgl is not null then
    if (v_rule -> 'konfirmasi_sbrt' -> 'hari') @> to_jsonb(extract(dow from v_tgl)::int) then
      v_peringatan := v_peringatan || 'Tanggal jatuh di akhir pekan: SAK akan meminta konfirmasi SBRT sebelum surat dinomori.'::text;
    end if;
    if d.gedung is not null and (v_rule -> 'konfirmasi_sbrt' -> 'gedung') @> to_jsonb(d.gedung) then
      v_peringatan := v_peringatan || format('Gedung %s perlu konfirmasi SBRT.', d.gedung);
    end if;
  end if;
  if v_rule ? 'hari_setelah_kegiatan' and k.selesai is not null then
    v_tenggat := k.selesai + (v_rule ->> 'hari_setelah_kegiatan')::int;
  end if;

  -- Build this round's chain from the document type's rules.
  v_putaran := d.putaran + 1;
  if public._buat_langkah(d.id, v_putaran) = 0 then
    raise exception 'Rantai persetujuan kosong untuk jenis %.', d.jenis_kode;
  end if;

  update public.langkah_persetujuan set status = 'aktif', aktif_sejak = now()
  where dokumen_id = d.id and putaran = v_putaran and urutan = 1
  returning * into v_pertama;

  update public.dokumen
  set status = 'diajukan', putaran = v_putaran, diajukan_at = coalesce(diajukan_at, now()),
      terlambat = v_terlambat, tenggat = v_tenggat
  where id = d.id returning * into d;

  perform public._beri_tahu(public._pemegang_langkah(v_pertama.id), d.id, 'antrean',
    format('Perlu tindakan: %s', d.judul),
    format('%s mengajukan "%s". Langkah: %s.', d.pengaju_nama, d.judul, v_pertama.label));
  perform public.catat('dokumen', d.id, 'ajukan',
    jsonb_build_object('putaran', v_putaran, 'terlambat', v_terlambat, 'peringatan', to_jsonb(v_peringatan)));

  return jsonb_build_object('id', d.id, 'status', d.status, 'putaran', v_putaran,
    'terlambat', v_terlambat, 'tenggat', v_tenggat, 'peringatan', to_jsonb(v_peringatan));
end $$;

-- ---------------------------------------------------------------------------
-- Moving through the chain (same behaviour, new ownership and step-holder rules)
-- ---------------------------------------------------------------------------
create or replace function public._lanjutkan(p_langkah uuid, p_catatan text) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  l public.langkah_persetujuan;
  nxt public.langkah_persetujuan;
  d public.dokumen;
  v_status public.status_dokumen;
begin
  update public.langkah_persetujuan
  set status = 'disetujui', pelaku_id = public.auth_pengguna_id(), catatan = p_catatan, selesai_at = now()
  where id = p_langkah
  returning * into l;

  select * into nxt from public.langkah_persetujuan
  where dokumen_id = l.dokumen_id and putaran = l.putaran and status = 'menunggu'
  order by urutan limit 1;

  if not found then
    update public.dokumen set status = 'selesai' where id = l.dokumen_id returning * into d;
    perform public._beri_tahu(public._pemilik_dokumen(d.id), d.id, 'selesai',
      format('Selesai: %s', d.judul),
      format('Dokumen "%s"%s sudah selesai dan masuk arsip.', d.judul, coalesce(' (' || d.nomor || ')', '')));
  else
    update public.langkah_persetujuan set status = 'aktif', aktif_sejak = now() where id = nxt.id;
    v_status := case when nxt.eksternal then 'langkah_eksternal'
                     when l.butuh_nomor then 'dinomori'
                     else 'proses_ttd' end;
    update public.dokumen set status = v_status where id = l.dokumen_id returning * into d;

    perform public._beri_tahu(public._pemegang_langkah(nxt.id), d.id, 'antrean',
      format('Perlu tindakan: %s', d.judul),
      format('Dokumen "%s" menunggu langkah "%s".', d.judul, nxt.label));

    if l.butuh_nomor then
      perform public._beri_tahu(public._pemilik_dokumen(d.id), d.id, 'dinomori',
        format('Dinomori: %s', d.judul), format('Dokumen "%s" mendapat nomor %s.', d.judul, d.nomor));
    elsif l.tahap_unggah in ('ttd_bem', 'ttd_pembina', 'final') then
      perform public._beri_tahu(public._pemilik_dokumen(d.id), d.id, 'ditandatangani',
        format('Ditandatangani: %s', d.judul), format('Langkah "%s" selesai untuk dokumen "%s".', l.label, d.judul));
    end if;
  end if;

  perform public.catat('dokumen', d.id, 'setujui',
    jsonb_build_object('langkah', l.label, 'putaran', l.putaran, 'catatan', p_catatan, 'status', d.status));
  return d;
end $$;

create or replace function public.aksi_langkah(p_langkah uuid, p_aksi text, p_catatan text default null, p_nomor text default null)
returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  l public.langkah_persetujuan;
  d public.dokumen;
  v_status public.status_dokumen;
begin
  select dokumen_id into d.id from public.langkah_persetujuan where id = p_langkah;
  if d.id is null then raise exception 'Langkah tidak ditemukan.' using errcode = 'P0002'; end if;
  select * into d from public.dokumen where id = d.id for update;
  select * into l from public.langkah_persetujuan where id = p_langkah for update;

  if l.status <> 'aktif' then
    raise exception 'Langkah ini tidak sedang menunggu tindakan.' using errcode = '22023';
  end if;
  if l.eksternal then
    raise exception 'Langkah eksternal ditandai lewat tandai_eksternal.' using errcode = '22023';
  end if;
  if l.peran = 'pengaju' or not public._boleh_langkah(l.id) then
    raise exception 'Kamu bukan penanggung jawab langkah ini.' using errcode = '42501';
  end if;

  if p_aksi = 'setujui' then
    if l.tahap_unggah is not null and not exists (
      select 1 from public.versi_file where dokumen_id = d.id and tahap = l.tahap_unggah and created_at >= l.aktif_sejak
    ) then
      raise exception 'Unggah file tahap % dulu.', l.tahap_unggah using errcode = '22023';
    end if;
    if l.butuh_nomor and d.nomor is null then
      perform public._set_nomor(d.id, p_nomor);
    end if;
    return public._lanjutkan(l.id, p_catatan);

  elsif p_aksi in ('kembalikan', 'tolak') then
    if nullif(btrim(p_catatan), '') is null then
      raise exception 'Tulis catatan untuk pengaju.' using errcode = '22023';
    end if;
    update public.langkah_persetujuan
    set status = case when p_aksi = 'kembalikan' then 'dikembalikan' else 'ditolak' end::public.status_langkah,
        pelaku_id = public.auth_pengguna_id(), catatan = p_catatan, selesai_at = now()
    where id = l.id;
    update public.langkah_persetujuan set status = 'dilewati'
    where dokumen_id = d.id and putaran = l.putaran and status = 'menunggu';
    v_status := case when p_aksi = 'kembalikan' then 'dikembalikan' else 'ditolak' end;
    update public.dokumen set status = v_status where id = d.id returning * into d;

    perform public._beri_tahu(public._pemilik_dokumen(d.id), d.id, p_aksi,
      format('%s: %s', case when p_aksi = 'kembalikan' then 'Dikembalikan' else 'Ditolak' end, d.judul),
      format('%s pada langkah "%s". Catatan: %s', case when p_aksi = 'kembalikan' then 'Dokumen dikembalikan untuk revisi' else 'Dokumen ditolak' end, l.label, p_catatan));
    perform public.catat('dokumen', d.id, p_aksi, jsonb_build_object('langkah', l.label, 'putaran', l.putaran, 'catatan', p_catatan));
    return d;
  else
    raise exception 'Aksi tidak dikenal: %', p_aksi using errcode = '22023';
  end if;
end $$;

create or replace function public.tandai_eksternal(p_langkah uuid, p_catatan text default null) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  l public.langkah_persetujuan;
  d public.dokumen;
begin
  select dokumen_id into d.id from public.langkah_persetujuan where id = p_langkah;
  if d.id is null then raise exception 'Langkah tidak ditemukan.' using errcode = 'P0002'; end if;
  select * into d from public.dokumen where id = d.id for update;
  select * into l from public.langkah_persetujuan where id = p_langkah for update;

  if l.status <> 'aktif' or not l.eksternal then
    raise exception 'Langkah ini bukan langkah eksternal yang aktif.' using errcode = '22023';
  end if;
  if not public._boleh_langkah(l.id) then
    raise exception 'Kamu bukan penanggung jawab langkah ini.' using errcode = '42501';
  end if;
  if l.butuh_bukti and not exists (
    select 1 from public.versi_file where dokumen_id = d.id and tahap = 'bukti_eksternal' and created_at >= l.aktif_sejak
  ) then
    raise exception 'Unggah file yang sudah ditandatangani dulu.' using errcode = '22023';
  end if;
  return public._lanjutkan(l.id, p_catatan);
end $$;

create or replace function public.batalkan_dokumen(p_dokumen uuid, p_alasan text) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
begin
  select * into d from public.dokumen where id = p_dokumen for update;
  if not found or not public.milik_saya(d.id) then
    raise exception 'Dokumen tidak ditemukan.' using errcode = 'P0002';
  end if;
  if d.status in ('selesai', 'ditolak', 'dibatalkan') then
    raise exception 'Dokumen berstatus % tidak bisa dibatalkan.', d.status using errcode = '22023';
  end if;
  if nullif(btrim(p_alasan), '') is null then
    raise exception 'Tulis alasan pembatalan.' using errcode = '22023';
  end if;

  update public.langkah_persetujuan set status = 'dilewati'
  where dokumen_id = d.id and status in ('aktif', 'menunggu');
  -- The number, if any, stays recorded and is never reused.
  update public.dokumen set status = 'dibatalkan', dibatalkan_alasan = p_alasan where id = d.id returning * into d;
  perform public.catat('dokumen', d.id, 'batalkan', jsonb_build_object('alasan', p_alasan, 'nomor', d.nomor));
  return d;
end $$;

-- ---------------------------------------------------------------------------
-- SAK: correct the letter type and recipient while checking
-- ---------------------------------------------------------------------------
-- p_data: { jenis_surat_kode, tujuan_jenis, tujuan_organisasi_id, tujuan } (keys left out stay).
-- Only on the SAK check that opens a round; the steps still waiting are rebuilt for the new
-- type and recipient.
create function public.koreksi_klasifikasi(p_dokumen uuid, p_data jsonb, p_catatan text) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
  l public.langkah_persetujuan;
  s public.jenis_surat;
  v_lama jsonb;
  v_kelompok public.kelompok_dokumen;
  v_tj public.jenis_tujuan;
  v_torg uuid;
begin
  if not public.has_role('sak') then
    raise exception 'Hanya SAK yang bisa mengoreksi jenis dan tujuan surat.' using errcode = '42501';
  end if;
  if nullif(btrim(p_catatan), '') is null then
    raise exception 'Tulis alasan koreksi untuk pengaju.' using errcode = '22023';
  end if;
  select * into d from public.dokumen where id = p_dokumen for update;
  if not found then raise exception 'Dokumen tidak ditemukan.' using errcode = 'P0002'; end if;
  select * into l from public.langkah_persetujuan where dokumen_id = d.id and status = 'aktif';
  if not found or l.peran <> 'sak' or l.urutan <> 1 then
    raise exception 'Jenis dan tujuan hanya bisa dikoreksi saat pemeriksaan SAK.' using errcode = '22023';
  end if;
  if (select kelompok from public.jenis_dokumen where kode = d.jenis_kode) not in ('surat_sbk', 'surat_non_sbk') then
    raise exception 'Hanya surat yang bisa dikoreksi jenisnya.' using errcode = '22023';
  end if;

  v_lama := jsonb_build_object('jenis_kode', d.jenis_kode, 'jenis_surat_kode', d.jenis_surat_kode,
    'tujuan_jenis', d.tujuan_jenis, 'tujuan_organisasi_id', d.tujuan_organisasi_id, 'tujuan', d.tujuan);

  select * into s from public.jenis_surat
  where kode = coalesce(nullif(p_data ->> 'jenis_surat_kode', ''), d.jenis_surat_kode) and aktif;
  select kelompok into v_kelompok from public.jenis_dokumen where kode = s.jenis_dokumen_kode;
  if s.kode is null or v_kelompok not in ('surat_sbk', 'surat_non_sbk') then
    raise exception 'Jenis surat tidak dikenal.' using errcode = '22023';
  end if;
  if s.jenis_dokumen_kode <> d.jenis_kode and d.nomor is not null then
    raise exception 'Dokumen sudah bernomor %, jadi kelompok suratnya tidak bisa diganti.', d.nomor using errcode = '22023';
  end if;

  v_tj := case when p_data ? 'tujuan_jenis' then nullif(p_data ->> 'tujuan_jenis', '')::public.jenis_tujuan else d.tujuan_jenis end;
  v_torg := case when p_data ? 'tujuan_organisasi_id' then nullif(p_data ->> 'tujuan_organisasi_id', '')::uuid else d.tujuan_organisasi_id end;
  if v_kelompok = 'surat_sbk' then v_tj := 'fakultas'; end if;
  if v_tj is distinct from 'internal_bem' then v_torg := null; end if;
  if v_tj is null then raise exception 'Pilih kategori tujuan surat.' using errcode = '22023'; end if;
  if v_tj = 'internal_bem' and v_torg is null then raise exception 'Pilih departemen BEM yang dituju.' using errcode = '22023'; end if;
  perform public._cek_tujuan_org(v_torg);

  update public.dokumen set
    jenis_kode = s.jenis_dokumen_kode,
    jenis_surat_kode = s.kode,
    tujuan_jenis = v_tj,
    tujuan_organisasi_id = v_torg,
    tujuan = case when p_data ? 'tujuan' then coalesce(nullif(btrim(p_data ->> 'tujuan'), ''), tujuan) else tujuan end
  where id = d.id returning * into d;

  if (select r.step ->> 'peran' from public._rantai_dokumen(d.id) r where r.urut = 1) is distinct from 'sak' then
    raise exception 'Rantai jenis % tidak dimulai dengan pemeriksaan SAK.', d.jenis_kode;
  end if;
  delete from public.langkah_persetujuan where dokumen_id = d.id and putaran = d.putaran and status = 'menunggu';
  perform public._buat_langkah(d.id, d.putaran, 1);

  perform public.catat('dokumen', d.id, 'koreksi', jsonb_build_object(
    'lama', v_lama, 'catatan', p_catatan,
    'baru', jsonb_build_object('jenis_kode', d.jenis_kode, 'jenis_surat_kode', d.jenis_surat_kode,
      'tujuan_jenis', d.tujuan_jenis, 'tujuan_organisasi_id', d.tujuan_organisasi_id, 'tujuan', d.tujuan)));
  perform public._beri_tahu(public._pemilik_dokumen(d.id), d.id, 'koreksi',
    format('Dikoreksi SAK: %s', d.judul),
    format('SAK mengubah jenis atau tujuan surat "%s". Catatan: %s', d.judul, p_catatan));
  return d;
end $$;

-- ---------------------------------------------------------------------------
-- Same file submitted with another document
-- ---------------------------------------------------------------------------
-- Main files only (attachments are often the same blank form). Lists only documents the
-- caller may see, so submitters never learn about other organisations' letters.
create function public.cek_duplikat(p_dokumen uuid)
returns table (dokumen_id uuid, judul text, nomor text, status public.status_dokumen, pengaju text, nama_asli text)
language sql stable security definer set search_path = '' as $$
  select distinct on (b.dokumen_id) b.dokumen_id, d2.judul, d2.nomor, d2.status, d2.pengaju_nama, b.nama_asli
  from public.versi_file a
  join public.versi_file b on b.sha256 = a.sha256 and b.dokumen_id <> a.dokumen_id and b.tahap <> 'lampiran'
  join public.dokumen d2 on d2.id = b.dokumen_id
  where a.dokumen_id = p_dokumen and a.sha256 is not null and a.tahap <> 'lampiran'
    and public.dapat_lihat_dokumen(p_dokumen) and public.dapat_lihat_dokumen(b.dokumen_id)
  order by b.dokumen_id
$$;

-- Approver queue: group / individual documents, the receiving department, a duplicate flag.
drop function public.antrean_saya();
create function public.antrean_saya()
returns table (
  langkah_id uuid, label text, peran public.peran, aktif_sejak timestamptz, tahap_unggah public.tahap_file,
  butuh_nomor boolean, dokumen_id uuid, judul text, nomor text, jenis text, organisasi text, terlambat boolean,
  duplikat boolean
)
language sql stable security definer set search_path = '' as $$
  select l.id, l.label, l.peran, l.aktif_sejak, l.tahap_unggah, l.butuh_nomor,
         d.id, d.judul, d.nomor, j.nama, d.pengaju_nama, d.terlambat,
         exists (
           select 1 from public.versi_file a
           join public.versi_file b on b.sha256 = a.sha256 and b.dokumen_id <> a.dokumen_id and b.tahap <> 'lampiran'
           where a.dokumen_id = d.id and a.sha256 is not null and a.tahap <> 'lampiran'
         )
  from public.langkah_persetujuan l
  join public.dokumen d on d.id = l.dokumen_id
  join public.jenis_dokumen j on j.kode = d.jenis_kode
  where l.status = 'aktif'
    and l.peran <> 'pengaju'
    and public._boleh_langkah(l.id)
  order by l.aktif_sejak
$$;

-- ---------------------------------------------------------------------------
-- Sign-in: campus accounts get a mahasiswa account on first sign-in
-- ---------------------------------------------------------------------------
create or replace function public.tautkan_akun() returns public.pengguna
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_nama text;
  p public.pengguna;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select lower(u.email),
         coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), nullif(btrim(u.raw_user_meta_data ->> 'name'), ''),
                  split_part(lower(u.email), '@', 1))
  into v_email, v_nama
  from auth.users u where u.id = auth.uid();

  update public.pengguna set auth_id = auth.uid()
  where email = v_email and auth_id is null and aktif
  returning * into p;

  if p.id is null then
    select * into p from public.pengguna where auth_id = auth.uid() and aktif;
  end if;

  -- Not registered: a campus email becomes a student account. A deactivated or already
  -- linked address stays out.
  if p.id is null
     and split_part(v_email, '@', 2) in (
       select jsonb_array_elements_text(nilai) from public.pengaturan where kunci = 'domain_mahasiswa')
     and not exists (select 1 from public.pengguna where email = v_email)
  then
    insert into public.pengguna (auth_id, email, nama) values (auth.uid(), v_email, v_nama) returning * into p;
    insert into public.pengguna_peran (pengguna_id, peran) values (p.id, 'mahasiswa');
  end if;
  return p;   -- null row = not on the allowlist
end $$;

-- ---------------------------------------------------------------------------
-- Chains and letter types (existing projects; seed.sql has the same for new ones)
-- ---------------------------------------------------------------------------
update public.jenis_dokumen set rantai = '[
  {"peran": "sak",     "label": "Pemeriksaan dan penomoran SAK", "tahap_unggah": "dinomori", "nomor": true},
  {"peran": "pengaju", "label": "TTD dokter pembimbing",         "eksternal": true, "bukti": true, "kondisi": "pengaju_kelompok"},
  {"peran": "sekjen",  "label": "TTD Ketua BEM",                 "tahap_unggah": "ttd_bem"},
  {"peran": "pembina", "label": "TTD Pembina",                   "tahap_unggah": "ttd_pembina", "kondisi": ["pengaju_organisasi", "punya_pembina"]},
  {"peran": "sbk",     "label": "Diterima SBK",                  "tahap_unggah": "bukti_eksternal"}
]' where kode = 'SURAT-SBK';

update public.jenis_dokumen set rantai = '[
  {"peran": "sak",      "label": "Pemeriksaan dan penomoran SAK", "tahap_unggah": "dinomori", "nomor": true},
  {"peran": "pengaju",  "label": "TTD dokter pembimbing",         "eksternal": true, "bukti": true, "kondisi": "pengaju_kelompok"},
  {"peran": "sekjen",   "label": "TTD Ketua BEM",                 "tahap_unggah": "ttd_bem"},
  {"peran": "pembina",  "label": "TTD Pembina",                   "tahap_unggah": "ttd_pembina", "kondisi": ["pengaju_organisasi", "punya_pembina"]},
  {"peran": "sbk",      "label": "TTD Dekan",                     "tahap_unggah": "final", "kondisi": "tujuan_eksternal"},
  {"peran": "penerima", "label": "Diterima departemen tujuan",    "kondisi": "tujuan_internal_bem"},
  {"peran": "pengaju",  "label": "Penyerahan ke SBRT",            "eksternal": true, "kondisi": "sarpras"},
  {"peran": "sbrt",     "label": "Konfirmasi SBRT",               "kondisi": "sarpras"}
]' where kode = 'SURAT-NONSBK';

-- TOR and LPJ: no Pembina step for an organisation without one (e.g. a BEM department).
update public.jenis_dokumen
set rantai = (
  select jsonb_agg(case when s ->> 'peran' = 'pembina' and not s ? 'kondisi' then s || '{"kondisi": "punya_pembina"}' else s end order by o)
  from jsonb_array_elements(rantai) with ordinality as e(s, o)
)
where kode in ('TOR', 'LPJ');

update public.jenis_surat set nama = 'Undangan internal' where kode = 'UNDANGAN' and nama = 'Undangan';
insert into public.jenis_surat (kode, jenis_dokumen_kode, nama)
select v.kode, v.jenis, v.nama
from (values
  ('SURAT-TUGAS',        'SURAT-SBK',    'Permohonan surat tugas'),
  ('IZIN-KEGIATAN',      'SURAT-SBK',    'Permohonan surat izin kegiatan'),
  ('PENGANTAR',          'SURAT-SBK',    'Permohonan surat pengantar'),
  ('KETERANGAN',         'SURAT-NONSBK', 'Surat keterangan'),
  ('PENDANAAN-LOMBA',    'SURAT-NONSBK', 'Permohonan pendanaan lomba'),
  ('UNDANGAN-EKSTERNAL', 'SURAT-NONSBK', 'Undangan eksternal')
) as v (kode, jenis, nama)
where exists (select 1 from public.jenis_dokumen where kode = v.jenis)
on conflict (kode) do nothing;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on function
  public.milik_saya(uuid), public._pemilik_dokumen(uuid), public._boleh_langkah(uuid), public._prefix_dokumen(uuid),
  public._rantai_dokumen(uuid), public._buat_langkah(uuid, integer, integer), public._cek_tujuan_org(uuid),
  public.koreksi_klasifikasi(uuid, jsonb, text), public.cek_duplikat(uuid), public.antrean_saya()
  from public, anon, authenticated;
grant execute on function
  public.koreksi_klasifikasi(uuid, jsonb, text), public.cek_duplikat(uuid), public.antrean_saya()
  to authenticated;
