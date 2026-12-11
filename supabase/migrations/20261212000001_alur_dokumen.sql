-- Tahap 1: drafting, submission, approval chain, cancellation, email outbox, templates.
-- Numbers stay manual: SAK types the number when approving the step that carries "nomor".

-- ---------------------------------------------------------------------------
-- Schema additions
-- ---------------------------------------------------------------------------
alter table public.dokumen
  add column tanggal_pakai date,                 -- surat: date the room / item is used
  add column gedung text,                        -- surat sarpras: building, for the C6 warning
  add column jumlah integer check (jumlah is null or jumlah > 0),   -- sertifikat count
  add column putaran integer not null default 0; -- submission round; 0 = never submitted

alter table public.langkah_persetujuan
  add column putaran integer not null default 1,
  add column butuh_nomor boolean not null default false;
alter table public.langkah_persetujuan drop constraint langkah_persetujuan_dokumen_id_urutan_key;
alter table public.langkah_persetujuan add constraint langkah_unik unique (dokumen_id, putaran, urutan);

alter table public.jenis_dokumen add column butuh_file boolean not null default true;

alter table public.notifikasi add column tautan text;   -- path in the app, e.g. /persuratan/dokumen/<id>

-- Existing projects (seed already ran): mark numbering steps, certificates need no file.
update public.jenis_dokumen
set rantai = (
  select jsonb_agg(case when s ->> 'peran' = 'sak' then s || '{"nomor": true}' else s end order by o)
  from jsonb_array_elements(rantai) with ordinality as e(s, o)
)
where kode in ('TOR', 'SURAT-SBK', 'SURAT-NONSBK', 'SERT');
update public.jenis_dokumen set butuh_file = false where kode = 'SERT';
insert into public.pengaturan (kunci, nilai) values ('kontak', '[]') on conflict (kunci) do nothing;

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by users)
-- ---------------------------------------------------------------------------
create function public._hari_ini() returns date
language sql stable as $$ select (now() at time zone 'Asia/Jakarta')::date $$;

create function public._anggota_org(p_org uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct r.pengguna_id), '{}')
  from public.pengguna_peran r join public.pengguna p on p.id = r.pengguna_id and p.aktif
  where r.peran = 'pengaju' and r.organisasi_id = p_org
    and current_date >= r.aktif_dari and (r.aktif_sampai is null or current_date <= r.aktif_sampai)
$$;

-- People who must act on a step.
create function public._pemegang_langkah(p_langkah uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct r.pengguna_id), '{}')
  from public.langkah_persetujuan l
  join public.dokumen d on d.id = l.dokumen_id
  join public.organisasi o on o.id = d.organisasi_id
  join public.pengguna_peran r on r.peran = l.peran
  join public.pengguna p on p.id = r.pengguna_id and p.aktif
  where l.id = p_langkah
    and current_date >= r.aktif_dari and (r.aktif_sampai is null or current_date <= r.aktif_sampai)
    and (l.peran <> 'pengaju' or r.organisasi_id = d.organisasi_id)
    and (l.peran <> 'pembina' or o.pembina_id = r.pengguna_id)
$$;

create function public._beri_tahu(p_penerima uuid[], p_dokumen uuid, p_jenis text, p_subjek text, p_isi text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifikasi (pengguna_id, dokumen_id, jenis, subjek, isi, tautan)
  select u, p_dokumen, p_jenis, p_subjek, p_isi, '/persuratan/dokumen/' || p_dokumen
  from unnest(p_penerima) as u
$$;

create function public._set_nomor(p_dokumen uuid, p_nomor text) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
begin
  if nullif(btrim(p_nomor), '') is null then
    raise exception 'Isi nomor dokumen.' using errcode = '22023';
  end if;
  begin
    update public.dokumen
    set nomor = btrim(p_nomor), dinomori_at = now(), dinomori_oleh = public.auth_pengguna_id()
    where id = p_dokumen
    returning * into d;
  exception when unique_violation then
    raise exception 'Nomor % sudah dipakai untuk jenis ini di periode ini.', btrim(p_nomor) using errcode = '23505';
  end;
  perform public.catat('dokumen', d.id, 'isi_nomor', jsonb_build_object('nomor', d.nomor));
  return d;
end $$;

-- Marks a step done and moves the document to the next step (or finishes it).
create function public._lanjutkan(p_langkah uuid, p_catatan text) returns public.dokumen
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
    perform public._beri_tahu(public._anggota_org(d.organisasi_id), d.id, 'selesai',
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
      perform public._beri_tahu(public._anggota_org(d.organisasi_id), d.id, 'dinomori',
        format('Dinomori: %s', d.judul), format('Dokumen "%s" mendapat nomor %s.', d.judul, d.nomor));
    elsif l.tahap_unggah in ('ttd_bem', 'ttd_pembina', 'final') then
      perform public._beri_tahu(public._anggota_org(d.organisasi_id), d.id, 'ditandatangani',
        format('Ditandatangani: %s', d.judul), format('Langkah "%s" selesai untuk dokumen "%s".', l.label, d.judul));
    end if;
  end if;

  perform public.catat('dokumen', d.id, 'setujui',
    jsonb_build_object('langkah', l.label, 'putaran', l.putaran, 'catatan', p_catatan, 'status', d.status));
  return d;
end $$;

-- ---------------------------------------------------------------------------
-- Drafts
-- ---------------------------------------------------------------------------
create function public.simpan_dokumen(p_dokumen uuid, p_data jsonb) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
  j public.jenis_dokumen;
  s public.jenis_surat;
  k public.kegiatan;
  i public.dokumen;
  o public.organisasi;
  v_orgs uuid[] := array(select public.my_org_ids());
  v_org uuid;
  v_periode uuid;
  v_label text;
begin
  if p_dokumen is null then
    v_org := coalesce((p_data ->> 'organisasi_id')::uuid, case when cardinality(v_orgs) = 1 then v_orgs[1] end);
    if v_org is null or not (v_org = any (v_orgs)) then
      raise exception 'Pilih organisasi yang kamu wakili.' using errcode = '42501';
    end if;
    select id into v_periode from public.periode where aktif;
    if v_periode is null then raise exception 'Belum ada periode aktif.' using errcode = '22023'; end if;
    insert into public.dokumen (jenis_kode, organisasi_id, periode_id, judul, dibuat_oleh)
    values (p_data ->> 'jenis_kode', v_org, v_periode, coalesce(nullif(btrim(p_data ->> 'judul'), ''), 'Tanpa judul'), public.auth_pengguna_id())
    returning * into d;
  else
    select * into d from public.dokumen where id = p_dokumen for update;
    if not found or not (d.organisasi_id = any (v_orgs)) then
      raise exception 'Dokumen tidak ditemukan.' using errcode = 'P0002';
    end if;
    if d.status not in ('draf', 'dikembalikan') then
      raise exception 'Dokumen berstatus % tidak bisa diubah.', d.status using errcode = '22023';
    end if;
  end if;

  update public.dokumen set
    jenis_kode       = case when putaran = 0 and p_data ? 'jenis_kode' then p_data ->> 'jenis_kode' else jenis_kode end,
    jenis_surat_kode = case when p_data ? 'jenis_surat_kode' then p_data ->> 'jenis_surat_kode' else jenis_surat_kode end,
    kegiatan_id      = case when p_data ? 'kegiatan_id' then (p_data ->> 'kegiatan_id')::uuid else kegiatan_id end,
    induk_id         = case when p_data ? 'induk_id' then (p_data ->> 'induk_id')::uuid else induk_id end,
    judul            = case when p_data ? 'judul' then coalesce(nullif(btrim(p_data ->> 'judul'), ''), judul) else judul end,
    tujuan           = case when p_data ? 'tujuan' then p_data ->> 'tujuan' else tujuan end,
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

  select * into o from public.organisasi where id = d.organisasi_id;
  v_label := case j.kelompok when 'tor' then 'TOR' when 'lpj' then 'LPJ' when 'sertifikat' then 'Sertifikat'
                             when 'notula' then 'Notula' else 'Surat' end;
  update public.dokumen set nama_file = format('[%s] %s_%s', o.singkatan, v_label, coalesce(k.nama, d.judul))
  where id = d.id returning * into d;

  perform public.catat('dokumen', d.id, case when p_dokumen is null then 'buat' else 'ubah' end, p_data);
  return d;
end $$;

-- ---------------------------------------------------------------------------
-- Submit / resubmit
-- ---------------------------------------------------------------------------
create function public.ajukan_dokumen(p_dokumen uuid) returns jsonb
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
  v_urut integer := 0;
  v_step jsonb;
  v_ikut boolean;
  v_nama text;
  v_pertama public.langkah_persetujuan;
begin
  select * into d from public.dokumen where id = p_dokumen for update;
  if not found or not (d.organisasi_id = any (array(select public.my_org_ids()))) then
    raise exception 'Dokumen tidak ditemukan.' using errcode = 'P0002';
  end if;
  if d.status not in ('draf', 'dikembalikan') then
    raise exception 'Dokumen berstatus % tidak bisa diajukan.', d.status using errcode = '22023';
  end if;

  select * into o from public.organisasi where id = d.organisasi_id;
  if o.ditahan then
    raise exception 'Pengajuan organisasi ini ditahan: %', coalesce(o.ditahan_alasan, 'hubungi SAK') using errcode = '22023';
  end if;

  select * into j from public.jenis_dokumen where kode = d.jenis_kode;
  if d.jenis_surat_kode is not null then select * into s from public.jenis_surat where kode = d.jenis_surat_kode; end if;
  if d.kegiatan_id is not null then select * into k from public.kegiatan where id = d.kegiatan_id; end if;

  if j.kelompok in ('surat_sbk', 'surat_non_sbk') and d.jenis_surat_kode is null then
    raise exception 'Pilih jenis surat.' using errcode = '22023';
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
  for v_step in select e from jsonb_array_elements(j.rantai) as e loop
    v_ikut := case
      when v_step ->> 'kondisi' is null then true
      when v_step ->> 'kondisi' = 'kegiatan_eksternal' then coalesce(k.eksternal, false)
      when v_step ->> 'kondisi' = 'didanai_siat' then coalesce(k.didanai_siat, false)
      when v_step ->> 'kondisi' = 'sarpras' then coalesce(s.sarpras, false)
    end;
    if v_ikut is null then
      raise exception 'Kondisi rantai tidak dikenal: %', v_step ->> 'kondisi';
    end if;
    continue when not v_ikut;
    v_urut := v_urut + 1;
    insert into public.langkah_persetujuan (dokumen_id, putaran, urutan, peran, label, eksternal, tahap_unggah, butuh_nomor)
    values (
      d.id, v_putaran, v_urut, (v_step ->> 'peran')::public.peran, v_step ->> 'label',
      coalesce((v_step ->> 'eksternal')::boolean, false),
      (v_step ->> 'tahap_unggah')::public.tahap_file,
      coalesce((v_step ->> 'nomor')::boolean, false) and d.nomor is null
    );
  end loop;
  if v_urut = 0 then raise exception 'Rantai persetujuan kosong untuk jenis %.', d.jenis_kode; end if;

  update public.langkah_persetujuan set status = 'aktif', aktif_sejak = now()
  where dokumen_id = d.id and putaran = v_putaran and urutan = 1
  returning * into v_pertama;

  update public.dokumen
  set status = 'diajukan', putaran = v_putaran, diajukan_at = coalesce(diajukan_at, now()),
      terlambat = v_terlambat, tenggat = v_tenggat
  where id = d.id returning * into d;

  perform public._beri_tahu(public._pemegang_langkah(v_pertama.id), d.id, 'antrean',
    format('Perlu tindakan: %s', d.judul),
    format('%s mengajukan "%s". Langkah: %s.', o.singkatan, d.judul, v_pertama.label));
  perform public.catat('dokumen', d.id, 'ajukan',
    jsonb_build_object('putaran', v_putaran, 'terlambat', v_terlambat, 'peringatan', to_jsonb(v_peringatan)));

  return jsonb_build_object('id', d.id, 'status', d.status, 'putaran', v_putaran,
    'terlambat', v_terlambat, 'tenggat', v_tenggat, 'peringatan', to_jsonb(v_peringatan));
end $$;

-- ---------------------------------------------------------------------------
-- Approve / return / reject the active step
-- ---------------------------------------------------------------------------
create function public.aksi_langkah(p_langkah uuid, p_aksi text, p_catatan text default null, p_nomor text default null)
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
  if not (public.has_role(l.peran) and (l.peran <> 'pembina' or public.is_pembina_of(d.organisasi_id))) then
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

    perform public._beri_tahu(public._anggota_org(d.organisasi_id), d.id, p_aksi,
      format('%s: %s', case when p_aksi = 'kembalikan' then 'Dikembalikan' else 'Ditolak' end, d.judul),
      format('%s pada langkah "%s". Catatan: %s', case when p_aksi = 'kembalikan' then 'Dokumen dikembalikan untuk revisi' else 'Dokumen ditolak' end, l.label, p_catatan));
    perform public.catat('dokumen', d.id, p_aksi, jsonb_build_object('langkah', l.label, 'putaran', l.putaran, 'catatan', p_catatan));
    return d;
  else
    raise exception 'Aksi tidak dikenal: %', p_aksi using errcode = '22023';
  end if;
end $$;

-- Steps done outside the website (SIAT, e-office, handing a letter to SBRT).
create function public.tandai_eksternal(p_langkah uuid, p_catatan text default null) returns public.dokumen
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
  if not (case when l.peran = 'pengaju' then d.organisasi_id = any (array(select public.my_org_ids()))
               else public.has_role(l.peran) end) then
    raise exception 'Kamu bukan penanggung jawab langkah ini.' using errcode = '42501';
  end if;
  return public._lanjutkan(l.id, p_catatan);
end $$;

create function public.batalkan_dokumen(p_dokumen uuid, p_alasan text) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
begin
  select * into d from public.dokumen where id = p_dokumen for update;
  if not found or not (d.organisasi_id = any (array(select public.my_org_ids()))) then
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

-- isi_nomor (Tahap 0) now shares _set_nomor: a correction path for SAK outside the chain.
create or replace function public.isi_nomor(p_dokumen uuid, p_nomor text) returns public.dokumen
language plpgsql security definer set search_path = '' as $$
declare
  d public.dokumen;
begin
  if not (public.has_role('sak') or public.has_role('admin')) then
    raise exception 'hanya SAK yang bisa memberi nomor' using errcode = '42501';
  end if;
  select * into d from public.dokumen where id = p_dokumen for update;
  if not found then raise exception 'dokumen tidak ditemukan' using errcode = 'P0002'; end if;
  if d.nomor is not null then raise exception 'dokumen sudah bernomor %', d.nomor using errcode = '23505'; end if;
  if d.status in ('draf', 'dibatalkan', 'ditolak') then
    raise exception 'dokumen berstatus % tidak bisa dinomori', d.status using errcode = '22023';
  end if;
  return public._set_nomor(d.id, p_nomor);
end $$;

-- ---------------------------------------------------------------------------
-- Templates (new version keeps the old ones)
-- ---------------------------------------------------------------------------
create function public.tambah_template(p_nama text, p_r2_key text, p_jenis_kode text default null, p_label text default null)
returns public.template
language plpgsql security definer set search_path = '' as $$
declare
  t public.template;
  v_versi integer;
begin
  if not (public.has_role('sak') or public.has_role('admin')) then
    raise exception 'Hanya SAK yang bisa mengunggah template.' using errcode = '42501';
  end if;
  if nullif(btrim(p_nama), '') is null then raise exception 'Isi nama template.' using errcode = '22023'; end if;
  if p_r2_key not like 'tpl/%' then raise exception 'r2_key template tidak valid.' using errcode = '22023'; end if;

  perform pg_advisory_xact_lock(hashtext('template:' || btrim(p_nama)));
  select coalesce(max(versi), 0) + 1 into v_versi from public.template where nama = btrim(p_nama);
  update public.template set aktif = false where nama = btrim(p_nama) and aktif;
  insert into public.template (jenis_kode, nama, versi, r2_key, label, aktif, diunggah_oleh)
  values (p_jenis_kode, btrim(p_nama), v_versi, p_r2_key, p_label, true, public.auth_pengguna_id())
  returning * into t;
  return t;
end $$;

-- ---------------------------------------------------------------------------
-- Email outbox (called by the send-mail Edge Function with the service role)
-- ---------------------------------------------------------------------------
create function public.ambil_outbox(p_batas integer default 50)
returns table (id uuid, email text, nama text, subjek text, isi text, tautan text)
language sql security definer set search_path = '' as $$
  with dipilih as (
    select n.id from public.notifikasi n
    where n.terkirim_at is null and n.percobaan < 5
    order by n.dibuat_at
    limit p_batas
    for update skip locked
  )
  update public.notifikasi n set percobaan = n.percobaan + 1
  from dipilih, public.pengguna p
  where n.id = dipilih.id and p.id = n.pengguna_id
  returning n.id, p.email, p.nama, n.subjek, n.isi, n.tautan
$$;

create function public.tandai_terkirim(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update public.notifikasi set terkirim_at = now(), error = null where id = any (p_ids)
$$;

create function public.catat_gagal_kirim(p_id uuid, p_error text) returns void
language sql security definer set search_path = '' as $$
  update public.notifikasi set error = left(p_error, 1000) where id = p_id
$$;

-- ---------------------------------------------------------------------------
-- Function privileges: deny by default, then allow the public RPCs.
-- (Supabase grants EXECUTE on new functions to anon/authenticated by default.)
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function
  public.auth_pengguna_id(), public.has_role(public.peran), public.my_org_ids(), public.is_pembina_of(uuid),
  public.dapat_lihat_dokumen(uuid), public.tautkan_akun(), public.boleh_unggah(uuid, public.tahap_file),
  public.daftarkan_file(uuid, public.tahap_file, text, text, text, bigint, text, text, text),
  public.isi_nomor(uuid, text),
  public.simpan_dokumen(uuid, jsonb), public.ajukan_dokumen(uuid),
  public.aksi_langkah(uuid, text, text, text), public.tandai_eksternal(uuid, text),
  public.batalkan_dokumen(uuid, text), public.tambah_template(text, text, text, text)
  to authenticated;

grant execute on function
  public.ambil_outbox(integer), public.tandai_terkirim(uuid[]), public.catat_gagal_kirim(uuid, text)
  to service_role;
