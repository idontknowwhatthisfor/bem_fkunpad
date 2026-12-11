-- Helpers for the Persuratan screens: approver queue, document history, finish date.

alter table public.dokumen add column selesai_at timestamptz;
update public.dokumen set selesai_at = updated_at where status = 'selesai' and selesai_at is null;
create index on public.dokumen (selesai_at) where status = 'selesai';

create function public.set_selesai_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'selesai' and old.status is distinct from 'selesai' then
    new.selesai_at := now();
  end if;
  return new;
end $$;
create trigger selesai before update of status on public.dokumen
  for each row execute function public.set_selesai_at();

-- Steps waiting on the caller (SAK, Sekjen, Pembina, SBK, SBRT...). Submitters' own
-- external steps show on their document list instead.
create function public.antrean_saya()
returns table (
  langkah_id uuid, label text, peran public.peran, aktif_sejak timestamptz, tahap_unggah public.tahap_file,
  butuh_nomor boolean, dokumen_id uuid, judul text, nomor text, jenis text, organisasi text, terlambat boolean
)
language sql stable security definer set search_path = '' as $$
  select l.id, l.label, l.peran, l.aktif_sejak, l.tahap_unggah, l.butuh_nomor,
         d.id, d.judul, d.nomor, j.nama, o.singkatan, d.terlambat
  from public.langkah_persetujuan l
  join public.dokumen d on d.id = l.dokumen_id
  join public.jenis_dokumen j on j.kode = d.jenis_kode
  join public.organisasi o on o.id = d.organisasi_id
  where l.status = 'aktif'
    and l.peran <> 'pengaju'
    and public.has_role(l.peran)
    and (l.peran <> 'pembina' or o.pembina_id = public.auth_pengguna_id())
  order by l.aktif_sejak
$$;

-- Activity log of one document, for anyone allowed to see that document.
create function public.riwayat_dokumen(p_dokumen uuid)
returns table (waktu timestamptz, aksi text, detail jsonb, pelaku text)
language sql stable security definer set search_path = '' as $$
  select g.waktu, g.aksi, g.detail, p.nama
  from public.log_aktivitas g
  left join public.pengguna p on p.id = g.pengguna_id
  where g.objek = 'dokumen' and g.objek_id = p_dokumen and public.dapat_lihat_dokumen(p_dokumen)
  order by g.waktu desc, g.id desc
$$;

revoke execute on function public.antrean_saya(), public.riwayat_dokumen(uuid), public.set_selesai_at() from public, anon, authenticated;
grant execute on function public.antrean_saya(), public.riwayat_dokumen(uuid) to authenticated;
