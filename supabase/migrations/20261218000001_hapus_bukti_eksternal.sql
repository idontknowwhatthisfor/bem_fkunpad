-- External steps done by the submitter (e.g. hand-over to SBRT) take an optional proof file
-- (bukti_eksternal) but have no tahap_unggah, so hapus_file refused to delete that proof.
-- Same function; the active-step check now also accepts proof on an active external step.

create or replace function public.hapus_file(p_versi uuid) returns public.versi_file
language plpgsql security definer set search_path = '' as $$
declare
  f public.versi_file;
  d public.dokumen;
  v_kembali timestamptz;
  v_boleh boolean := false;
begin
  if public.auth_pengguna_id() is null then
    raise exception 'akun belum terdaftar' using errcode = '42501';
  end if;

  select * into f from public.versi_file where id = p_versi;
  if not found or not public.dapat_lihat_dokumen(f.dokumen_id) then
    raise exception 'file tidak ditemukan' using errcode = 'P0002';
  end if;
  select * into d from public.dokumen where id = f.dokumen_id for update;   -- same lock as uploads

  if f.diunggah_oleh is distinct from public.auth_pengguna_id() then
    raise exception 'Hanya pengunggah yang bisa menghapus file ini.' using errcode = '42501';
  end if;
  if not public.boleh_unggah(d.id, f.tahap) then
    raise exception 'File ini tidak bisa dihapus lagi pada tahap dokumen sekarang.' using errcode = '42501';
  end if;

  if f.tahap in ('draf', 'lampiran') and d.status in ('draf', 'dikembalikan') then
    select max(selesai_at) into v_kembali from public.langkah_persetujuan
    where dokumen_id = d.id and status = 'dikembalikan';
    v_boleh := f.created_at > coalesce(v_kembali, '-infinity'::timestamptz);
  else
    v_boleh := exists (
      select 1 from public.langkah_persetujuan l
      where l.dokumen_id = d.id and l.status = 'aktif'
        and (l.tahap_unggah = f.tahap or (l.eksternal and f.tahap = 'bukti_eksternal'))
        and f.created_at >= l.aktif_sejak
    );
  end if;
  if not v_boleh then
    raise exception 'File ini sudah diperiksa dan tidak bisa dihapus.' using errcode = '42501';
  end if;

  delete from public.versi_file where id = f.id;
  perform public.catat('dokumen', d.id, 'hapus_file',
    jsonb_build_object('versi', f.versi, 'tahap', f.tahap, 'nama', f.nama_asli));
  return f;
end $$;
