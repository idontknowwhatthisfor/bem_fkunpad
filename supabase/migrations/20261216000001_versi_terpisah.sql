-- Main files and attachments are numbered separately. Before this, every upload to a document
-- (attachments included) took the next number from one counter, so the "Versi file" list,
-- which hides attachments, jumped from v1 to v4.

alter table public.versi_file drop constraint versi_file_dokumen_id_versi_key;

-- Renumber what is already there: main files 1..n, attachments 1..n, in upload order.
-- (Old numbers stay in log_aktivitas.detail as they were when logged.)
with baru as (
  select id, row_number() over (partition by dokumen_id, tahap = 'lampiran' order by versi) as versi
  from public.versi_file
)
update public.versi_file f set versi = baru.versi
from baru
where baru.id = f.id and f.versi <> baru.versi;

create unique index versi_file_dokumen_jalur_versi on public.versi_file (dokumen_id, (tahap = 'lampiran'), versi);

-- Same signature as before, so existing grants still apply.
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
