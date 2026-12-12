# Plan: submitters, recipients and signers the system doesn't cover yet

Source: review of the "Surat belum dinomor" folder on 12 Dec 2026 (21 items). 7 of the 20 letters were not filed by an organisation. They don't fit the current model.

## What the code assumes today

| Assumption | Where | What breaks it |
|---|---|---|
| Every document belongs to an organisation | `dokumen.organisasi_id not null`; ownership is `organisasi_id = any(my_org_ids())` in `simpan_dokumen`, `ajukan_dokumen`, `batalkan_dokumen`, `boleh_unggah`, `dapat_lihat_dokumen`, `tandai_eksternal` | Tutor groups and Academic Clubs, individual students |
| A person can only submit if they hold `pengaju` for an org | `pengguna_peran` check `peran <> 'pengaju' or organisasi_id is not null`; `/persuratan/ajukan` blocks users without `me.orgs` | Individual students (and their accounts aren't on the allowlist) |
| Every letter chain has "TTD Pembina" (the UKMF pembina) | `rantai` in `seed.sql` for TOR, SURAT-SBK, SURAT-NONSBK | Tutor groups are signed by the group leader plus their tutor doctor. Individual letters are signed only by the submitter and Ketua BEM |
| Notifications go to the org's members | `_anggota_org(d.organisasi_id)` in `_lanjutkan`, `aksi_langkah`, `ajukan_dokumen` | Anyone without an org |
| The recipient is free text | `dokumen.tujuan text`, optional | Routing differs for BEM internal, Dean's office and external recipients. One letter had an empty recipient |
| The submitter picks the letter type and it stays fixed | `jenis_surat_kode` is set only in `simpan_dokumen` | A file name or chosen type that doesn't match the content (the "Undangan Internal" file that is really a surat tugas request) |
| Each file is checked on its own | `versi_file.sha256` is stored but never compared | The same file submitted twice (HIMAKED ×3), or a letter that is already numbered (AMSA, 2017) |
| Only 4 letter types are seeded | `jenis_surat` | Permohonan surat tugas, surat izin kegiatan, surat pengantar, surat keterangan, permohonan pendanaan lomba, undangan eksternal |

## Decisions

Confirmed 12 Dec 2026: all five recommended defaults.

1. **How do individual students and tutor groups sign in?** The allowlist only admits accounts that an admin has registered.
   *Recommended:* let any `@unpad.ac.id` (or `@mail.unpad.ac.id`) Google account sign in with a new `mahasiswa` role. That role can only submit as an individual or a group, and see its own documents. The allowlist stays in place for every other role.
2. **Are tutor groups and Academic Clubs organisations?** They change every block (Tutor 8 Cardiovascular, AC 6 NBSS, …).
   *Recommended:* no. Record them on the document instead (`kelompok_nama`, `pembimbing_nama`). Creating an organisation for every block would leave dozens of stale orgs behind.
3. **Is the tutor doctor's signature tracked in the system?** The doctors have no accounts.
   *Recommended:* yes, as an external step owned by the submitter ("TTD dokter pembimbing"), proven by uploading the signed file (`bukti_eksternal`). This is the same pattern as the existing "Input SIAT" step.
4. **How are BEM departments set up, and who signs as their pembina?**
   *Recommended:* make each one an organisation with `jenis = 'seksi'` under BEM. That already works today. Skip the pembina step when the organisation has no `pembina_id`, instead of failing.
5. **How does routing change with the recipient?**
   *Recommended:* add three recipient categories:
   - `internal_bem` (Bendahara Umum, Dept. Prestasi): numbering by SAK and TTD Ketua BEM, then the receiving department gets a "Diterima" step and can read the document. No Dean's office handover.
   - `fakultas` (Dekan, Wakil Dekan): the current SURAT-SBK chain, ending with the SBK handover.
   - `eksternal` (outside parties, e.g. the dr. Omar invitation): adds TTD Dekan, the same as TOR with `kegiatan_eksternal`.

## Plan

### 1. Update the PRD (no code)
Add the three submitter types, the recipient categories and the signer rules to the PRD doc, with the 7 letters as examples. Record decisions 1–5 there so the migration has one source of truth.

### 2. Data model (new migration `20261219000001_pengaju_baru.sql`)
- `create type jenis_pengaju as enum ('organisasi', 'kelompok', 'perorangan')`.
- `dokumen`: add `jenis_pengaju` (default `'organisasi'`, so existing rows stay valid), `kelompok_nama`, `pembimbing_nama`, `tujuan_jenis` (`internal_bem | fakultas | eksternal`) and `tujuan_organisasi_id` (only for `internal_bem`).
- Make `organisasi_id` nullable, with a check: org documents need it, group and individual documents must not have it, and `kelompok` needs `kelompok_nama` and `pembimbing_nama`.
- Add `'mahasiswa'` to the `peran` enum (decision 1) and update the `PERAN` / `PERAN_INFO` list in `src/lib/peran.ts`.
- R2 keys use `dok/<periode>/<org>/<id>/`. For non-org documents use `dok/<periode>/u-<pengguna_id>/<id>/` and update the key check in `daftarkan_file` and `api/files/upload-url`.

### 3. One ownership helper instead of `organisasi_id = any(my_org_ids())`
- New `public.milik_saya(p_dokumen uuid) returns boolean`: true if it's an org document of one of my orgs, or a non-org document I created (`dibuat_oleh`).
- New `public._pemilik_dokumen(p_dokumen uuid) returns uuid[]`: org members, or just the creator. It replaces `_anggota_org(d.organisasi_id)` in every notification.
- Use them in `simpan_dokumen`, `ajukan_dokumen`, `batalkan_dokumen`, `boleh_unggah`, `dapat_lihat_dokumen`, `tandai_eksternal`, `hapus_file`, and in `_pemegang_langkah` for `pengaju` steps.
- `dapat_lihat_dokumen`: the receiving department of an `internal_bem` letter can read it.
- `nama_file`: `[<kelompok_nama>]` for groups and `[<NPM> <nama>]` for individuals, in place of `[<singkatan>]`.
- Groups and individuals have no `kegiatan`. Deadline rules fall back to `tanggal_pakai`, which already works through `coalesce(d.tanggal_pakai, k.mulai)`.

### 4. Chains that depend on the submitter and recipient
Add new `kondisi` values in `ajukan_dokumen`, next to `kegiatan_eksternal` / `didanai_siat` / `sarpras`:
- `pengaju_organisasi`, `pengaju_kelompok`, `pengaju_perorangan`
- `punya_pembina` (the organisation has a `pembina_id`)
- `tujuan_internal_bem`, `tujuan_fakultas`, `tujuan_eksternal`

Allow a list of conditions per step (all must hold), because a step like "TTD Pembina" needs both `pengaju_organisasi` and `punya_pembina`. The SURAT chains become:

| Step | Condition |
|---|---|
| SAK check and numbering | always |
| TTD dokter pembimbing (external, submitter uploads proof) | `pengaju_kelompok` |
| TTD Ketua BEM | always |
| TTD Pembina | `pengaju_organisasi` + `punya_pembina` |
| TTD Dekan | `tujuan_eksternal` |
| Diterima departemen tujuan (new step role: the receiving org's account) | `tujuan_internal_bem` |
| Diterima SBK | `tujuan_fakultas` |
| SBRT handover / confirmation | `sarpras` (unchanged) |

The "Diterima departemen tujuan" step needs `_pemegang_langkah` and `aksi_langkah` to resolve the holder from `tujuan_organisasi_id`. Either add a step flag `"pemegang": "tujuan"` or a new role value.

Ship the new chains as an `update public.jenis_dokumen set rantai = …` in the migration and in `seed.sql`. Existing documents keep the steps they were submitted with.

### 5. SAK corrections and duplicate checks
- New RPC `koreksi_klasifikasi(p_dokumen, p_jenis_surat_kode, p_tujuan_jenis, p_tujuan, p_catatan)`. SAK only, while the SAK step is active, logged with old and new values. It rebuilds the steps still waiting so the chain matches the corrected type. This fixes cases like "Undangan Internal" turning out to be a permohonan surat tugas.
- `ajukan_dokumen`: make `tujuan` and `tujuan_jenis` required for letters. This catches the empty recipient on the AC 6 NBSS letter.
- Duplicates: compute `sha256` in the browser before upload (`upload-client.ts`). A new `cek_duplikat(p_sha256)` returns other documents with the same file, including their number and status. Show it as a warning to the submitter, and as a badge for SAK in the queue ("same file as [AMSA] … no. 2017"). Warn, never block.

### 6. Reference data
Add to `jenis_surat` in `seed.sql` and the migration: Permohonan surat tugas (SBK), Surat izin kegiatan (SBK), Surat pengantar (SBK), Surat keterangan, Permohonan pendanaan lomba, and Undangan eksternal / Undangan internal (split the current `UNDANGAN`). SAK confirms which group (SBK or Non-SBK) each one belongs to.

### 7. Screens
- `/persuratan/ajukan`: a "Mengajukan sebagai" choice (Organisasi / Kelompok tutor atau Academic Club / Perorangan) shown when the user has more than one option. The group option shows group name and supervising doctor. The individual option hides organisation and kegiatan. Add a recipient category plus recipient field, and a BEM department picker for `internal_bem`. The file-name preview follows the new naming.
- `/persuratan` and the document page: show the submitter as org, group or person. The SAK queue gets a "Koreksi jenis/tujuan" action and the duplicate badge.
- `/admin/pengguna`: the `mahasiswa` role, if decision 1 means accounts are created automatically on sign-in.
- `auth/callback` and `tautkan_akun`: create a `pengguna` row with the `mahasiswa` role for campus emails not yet registered (decision 1).

### 8. Tests
- `tests/db/alur.test.ts`: one end-to-end case per new submitter type, using the real letters: the Tutor 8 surat tugas request (group, `fakultas`), the ORI 2026 delegation (individual, `fakultas`), the DSC funding request (individual, `internal_bem` → Dept. Prestasi), and the Heart of Golf invitation (group, `eksternal`, so TTD Dekan is added).
- Ownership: an individual can't see or edit another individual's document. A group document is invisible to org accounts. The receiving department sees only the letters addressed to it.
- `koreksi_klasifikasi` rebuilds the waiting steps. `cek_duplikat` finds the same hash in another document.
- Unit tests for the new `nama_file` patterns.

### 9. Docs
Update `docs/PANDUAN.md` and `docs/PANDUAN-PENGGUNA-SAK.md`: who can submit, how a tutor doctor's signature is uploaded, and SAK's correction and duplicate tools.

## Order and size
1 → (decisions answered) → 2 + 3 together (one migration, the riskiest part because it touches every RPC) → 4 → 5 and 6 (independent of each other) → 7 → 8 alongside each step → 9.

## Built (12 Dec 2026)

Migrations `20261219000001_peran_baru.sql` (role values `mahasiswa`, `penerima`) and `20261219000002_pengaju_baru.sql`, plus seed, screens, tests (`tests/db/pengaju.test.ts`) and both user guides.

Where the build differs from the plan above:
- **Receiving department step:** a new role value `penerima`, resolved from `tujuan_organisasi_id` by `_boleh_langkah` / `_pemegang_langkah`, instead of a step flag. Nobody is ever assigned this role.
- **`fakultas` recipient:** covers every faculty unit (e.g. SBRT), not only the Dean's office. The SBK handover stays on the SURAT-SBK chain, and SBK letters are always `fakultas`.
- **Pembina step:** TOR and LPJ also skip it when the organisation has no pembina (`punya_pembina`).
- **The receiving department** can read an internal letter as soon as it is submitted, not only once its step is reached.
- **Duplicate check** covers main files only (attachments are often the same blank form). It only knows files uploaded through the site, so a letter numbered before the site existed (the AMSA 2017 case) is not caught.
- **Reclassifying** does not re-run the deadline rules of the new letter type. They are judged once, on first submission.

Not done yet: applying the migrations to the Supabase project, and asking SAK to confirm which group (SBK or Non-SBK) each new letter type belongs to.
