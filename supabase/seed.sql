-- Reference data for Tahap 0. Organisations, people and pembina are entered by the
-- admin after launch (the full list of 22 organisations is not in the repo).

-- Only when no period is active yet (adjust dates to the real cabinet term), so the
-- seed can be re-run safely after the admin has set the real period.
insert into public.periode (nama, mulai, selesai, aktif)
select '2026/2027', '2026-01-01', '2026-12-31', true
where not exists (select 1 from public.periode where aktif)
on conflict (nama) do nothing;

insert into public.pengaturan (kunci, nilai) values
  ('penomoran', '{"mode": "manual"}'),
  ('jam_sak', '{"mulai": "08:00", "selesai": "20:00", "zona": "Asia/Jakarta"}'),
  ('pengingat_hari', '3'),
  ('ukuran_maks_mb', '25'),
  ('nama_file', '{"pola": "[{org}] {jenis}_{kegiatan}", "pola_revisi_tor": "{nomor}_{kegiatan}"}'),
  ('kontak', '[]'),
  ('domain_mahasiswa', '["mail.unpad.ac.id", "unpad.ac.id"]')
on conflict (kunci) do nothing;

-- Approval chains. "kondisi" is evaluated when a document is submitted (Tahap 1):
--   kegiatan_eksternal  -> kegiatan.eksternal
--   didanai_siat        -> kegiatan.didanai_siat
--   sarpras             -> jenis_surat.sarpras
--   pengaju_organisasi | pengaju_kelompok | pengaju_perorangan -> dokumen.jenis_pengaju
--   punya_pembina       -> organisasi.pembina_id is set
--   tujuan_internal_bem | tujuan_fakultas | tujuan_eksternal -> dokumen.tujuan_jenis
-- A list of conditions must all hold. "bukti": the external step needs an uploaded file.
insert into public.jenis_dokumen (kode, nama, kelompok, butuh_tor, tenggat, rantai, lampiran_wajib) values
  ('TOR', 'TOR', 'tor', false,
   '{"min_hari_sebelum": 30, "tolak": false}',
   '[
     {"peran": "sak",       "label": "Pemeriksaan dan penomoran SAK", "tahap_unggah": "dinomori", "nomor": true},
     {"peran": "sekjen",    "label": "TTD Ketua BEM",                 "tahap_unggah": "ttd_bem"},
     {"peran": "pembina",   "label": "TTD Pembina",                   "tahap_unggah": "ttd_pembina", "kondisi": "punya_pembina"},
     {"peran": "sbk",       "label": "TTD Dekan",                     "tahap_unggah": "final", "kondisi": "kegiatan_eksternal"},
     {"peran": "pengaju",   "label": "Input SIAT Kemahasiswaan",      "eksternal": true, "kondisi": "didanai_siat"},
     {"peran": "sbk",       "label": "Penyerahan ke SBK (e-office)",  "tahap_unggah": "bukti_eksternal"}
   ]',
   '{"Formulir Kesediaan Membuat LPJ", "Formulir Tanda Terima TOR"}'),
  ('SURAT-SBK', 'Surat SBK', 'surat_sbk', false, '{}',
   '[
     {"peran": "sak",     "label": "Pemeriksaan dan penomoran SAK", "tahap_unggah": "dinomori", "nomor": true},
     {"peran": "pengaju", "label": "TTD dokter pembimbing",         "eksternal": true, "bukti": true, "kondisi": "pengaju_kelompok"},
     {"peran": "sekjen",  "label": "TTD Ketua BEM",                 "tahap_unggah": "ttd_bem"},
     {"peran": "pembina", "label": "TTD Pembina",                   "tahap_unggah": "ttd_pembina", "kondisi": ["pengaju_organisasi", "punya_pembina"]},
     {"peran": "sbk",     "label": "Diterima SBK",                  "tahap_unggah": "bukti_eksternal"}
   ]', '{}'),
  ('SURAT-NONSBK', 'Surat Non-SBK', 'surat_non_sbk', false, '{}',
   '[
     {"peran": "sak",      "label": "Pemeriksaan dan penomoran SAK", "tahap_unggah": "dinomori", "nomor": true},
     {"peran": "pengaju",  "label": "TTD dokter pembimbing",         "eksternal": true, "bukti": true, "kondisi": "pengaju_kelompok"},
     {"peran": "sekjen",   "label": "TTD Ketua BEM",                 "tahap_unggah": "ttd_bem"},
     {"peran": "pembina",  "label": "TTD Pembina",                   "tahap_unggah": "ttd_pembina", "kondisi": ["pengaju_organisasi", "punya_pembina"]},
     {"peran": "sbk",      "label": "TTD Dekan",                     "tahap_unggah": "final", "kondisi": "tujuan_eksternal"},
     {"peran": "penerima", "label": "Diterima departemen tujuan",    "kondisi": "tujuan_internal_bem"},
     {"peran": "pengaju",  "label": "Penyerahan ke SBRT",            "eksternal": true, "kondisi": "sarpras"},
     {"peran": "sbrt",     "label": "Konfirmasi SBRT",               "kondisi": "sarpras"}
   ]', '{}'),
  ('SERT', 'Nomor sertifikat', 'sertifikat', false, '{}',
   '[{"peran": "sak", "label": "Penomoran SAK", "nomor": true}]', '{}'),
  ('LPJ', 'LPJ', 'lpj', true,
   '{"hari_setelah_kegiatan": 10}',
   '[
     {"peran": "sak",     "label": "Pemeriksaan SAK"},
     {"peran": "pembina", "label": "TTD Pembina",          "tahap_unggah": "ttd_pembina", "kondisi": "punya_pembina"},
     {"peran": "sbk",     "label": "Penyerahan ke SBK",    "tahap_unggah": "bukti_eksternal"}
   ]',
   '{"Form Tanda Terima LPJ"}')
on conflict (kode) do nothing;

update public.jenis_dokumen set butuh_file = false where kode = 'SERT';

-- Known letter types; SAK completes the 4 SBK + 13 Non-SBK list in the admin screen.
insert into public.jenis_surat (kode, jenis_dokumen_kode, nama, tenggat, sarpras) values
  ('SARPRAS',     'SURAT-NONSBK', 'Peminjaman sarana dan prasarana', '{"min_hari_sebelum": 7, "tolak": true, "konfirmasi_sbrt": {"hari": [6, 0], "gedung": ["C6"]}}', true),
  ('UNDANGAN',    'SURAT-NONSBK', 'Undangan internal', '{}', false),
  ('UNDANGAN-EKSTERNAL', 'SURAT-NONSBK', 'Undangan eksternal', '{}', false),
  ('KETERANGAN',  'SURAT-NONSBK', 'Surat keterangan', '{}', false),
  ('PENDANAAN-LOMBA', 'SURAT-NONSBK', 'Permohonan pendanaan lomba', '{}', false),
  ('SURAT-TUGAS', 'SURAT-SBK', 'Permohonan surat tugas', '{}', false),
  ('IZIN-KEGIATAN', 'SURAT-SBK', 'Permohonan surat izin kegiatan', '{}', false),
  ('PENGANTAR',   'SURAT-SBK', 'Permohonan surat pengantar', '{}', false),
  ('PERMOHONAN',  'SURAT-NONSBK', 'Permohonan', '{}', false),
  ('REKOMENDASI', 'SURAT-NONSBK', 'Surat rekomendasi', '{}', false)
on conflict (kode) do nothing;
