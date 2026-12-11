-- Templates mirror the Drive layout ("Format Surat / Kegiatan Akademik") and remember a
-- content hash, so a re-import of the same Drive download only uploads files that changed.

alter table public.template
  add column folder text check (folder is null or (folder = btrim(folder) and folder <> '' and length(folder) <= 200)),
  add column sha256 text check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$');

drop function public.tambah_template(text, text, text, text);

-- p_folder null on a new version keeps the folder of the version it replaces.
create function public.tambah_template(
  p_nama text, p_r2_key text, p_jenis_kode text default null, p_label text default null,
  p_folder text default null, p_sha256 text default null
) returns public.template
language plpgsql security definer set search_path = '' as $$
declare
  t public.template;
  v_nama text := btrim(p_nama);
  v_folder text := nullif(regexp_replace(btrim(coalesce(p_folder, '')), '\s*/\s*', ' / ', 'g'), '');
  v_versi integer;
begin
  if not (public.has_role('sak') or public.has_role('admin')) then
    raise exception 'Hanya SAK yang bisa mengunggah template.' using errcode = '42501';
  end if;
  if nullif(v_nama, '') is null then raise exception 'Isi nama template.' using errcode = '22023'; end if;
  if p_r2_key not like 'tpl/%' then raise exception 'r2_key template tidak valid.' using errcode = '22023'; end if;
  if p_sha256 is not null and p_sha256 !~ '^[0-9a-f]{64}$' then raise exception 'sha256 tidak valid.' using errcode = '22023'; end if;

  perform pg_advisory_xact_lock(hashtext('template:' || v_nama));
  select coalesce(max(versi), 0) + 1 into v_versi from public.template where nama = v_nama;
  if v_folder is null then
    select folder into v_folder from public.template where nama = v_nama order by versi desc limit 1;
  end if;
  update public.template set aktif = false where nama = v_nama and aktif;
  insert into public.template (jenis_kode, nama, versi, r2_key, label, aktif, diunggah_oleh, folder, sha256)
  values (p_jenis_kode, v_nama, v_versi, p_r2_key, p_label, true, public.auth_pengguna_id(), v_folder, p_sha256)
  returning * into t;
  return t;
end $$;

revoke execute on function public.tambah_template(text, text, text, text, text, text) from public, anon;
grant execute on function public.tambah_template(text, text, text, text, text, text) to authenticated;
