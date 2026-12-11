# BEM FK Unpad — website & Persuratan

Next.js 16 (App Router, Cache Components) on Vercel, Supabase (Postgres, Google login, RLS), files in Cloudflare R2.

**What's live:** the public site (Beranda, Tentang & Struktur, Berita, Aspirasi with tracking codes), Persuratan (submit TOR / surat / nomor sertifikat / LPJ, approval chain with signed-file uploads, manual numbering by SAK, return / reject / cancel, archive, templates), and Kelola situs (`/admin`: users & roles, organisations, content editor, aspirasi inbox).

**Not done yet:** email delivery (the outbox fills, nothing sends until Resend is set up, see below), the monthly late-LPJ list and automatic holds, calendar / room booking, Drive archive import, a "new cabinet" switch in the editor.

The user guide for BEM members (by role, in Indonesian) is [docs/PANDUAN.md](docs/PANDUAN.md). A commentable copy lives as a shared doc; when one changes, update the other.

## Layout

```
supabase/migrations/   schema, RLS, RPC functions — every write to documents goes through these
  …_core.sql             users, roles, organisations, documents, files, audit log
  …_alur_dokumen.sql     submit / approve / return / reject / cancel, numbering, email outbox, templates
  …_layar_persuratan.sql approver queue (antrean_saya), document history, finish date
  …_situs_publik.sql     cabinet, officers, departments, programs, news, agenda, aspirasi
supabase/seed.sql      period, settings, document types + approval chains, letter types (safe to re-run)
supabase/functions/send-mail   drains the email outbox through Resend

src/proxy.ts           refreshes the session; sends signed-out users from /persuratan and /admin to /masuk
src/app/(publik)/      Beranda, /tentang, /berita, /aspirasi (+ /aspirasi/lacak)
src/app/persuratan/    dashboard, /ajukan (form), /dokumen/[id] (detail + step actions)
src/app/admin/         /pengguna, /organisasi, /konten/[tabel], /aspirasi
src/app/auth/          Google callback (links the sign-in to the allowlist), sign-out
src/app/api/files/     upload-url → (browser PUTs to R2) → register; [versiId] = 5-minute download link
src/app/api/templates/ same pattern for templates (SAK uploads; folder import in /persuratan mirrors the Drive layout)
src/app/api/media/     image uploads for editors (pub/ prefix)
src/app/media/[...]    public images: redirects to a presigned R2 link
src/lib/konten.ts      cached public reads ('use cache' + cacheTag 'konten'; editor saves call updateTag)
src/lib/konten-skema.ts field schema for the content editor (server whitelists fields from it)
src/lib/peran.ts       role helpers (end dates, WIB date)
tests/db               SQL tests on in-process Postgres (PGlite) — no Docker needed
tests/unit             pure helper tests
```

## Commands

```bash
npm run dev
npm test           # unit + database tests (PGlite, no Docker)
npm run lint
npm run build
npm run typecheck  # after `npm run build` or `npx next typegen` (route types are generated)
```

PDF/Word viewer and editor (`/persuratan/dokumen/[id]/buka/[versiId]`): `public/office/` is a prebuilt bundle from the sibling `office_editor` repo, shown in an iframe. Edits are saved as a new version through the normal upload rules (`src/lib/editor.ts`). After changing the editor there, rebuild it into this repo and commit `public/office/`:

```bash
cd ../office_editor/web && npm run build:web
```

Database changes:

```bash
npx supabase db push --remote   # without --remote the CLI targets a local stack (needs Docker)
npx supabase migration list --remote
```

## One-time setup (all on one owner Google account)

1. **Supabase project.**
   - Project Settings → Data API: *Enable Data API* **on**, *Grant API access to new tables automatically* **off**, *Enable RLS on new tables automatically* **on**. The migrations grant table access themselves.
   - Then:
     ```bash
     npx supabase login
     npx supabase link --project-ref <ref>
     npx supabase db push --remote
     ```
   - Run `supabase/seed.sql` once in the SQL Editor (or `npx supabase db query --remote -f supabase/seed.sql`). It skips the period if one is already active, so set the real cabinet term first or edit it afterwards. Without the seed the letter-type list is empty and nothing can be submitted.
2. **Google login.**
   - Google Cloud → Google Auth Platform: Branding (app name, support email, no logo to skip brand review), Audience **External**, scopes `openid`, `userinfo.email`, `userinfo.profile`. Click **Publish app** before real users sign in; in Testing mode only listed test users can.
   - Clients → Web application. Authorised redirect URI: `https://<ref>.supabase.co/auth/v1/callback`. Paste the client ID and secret into Supabase → Authentication → Providers → Google.
   - Supabase → Authentication → URL Configuration: Site URL = the Vercel URL; Redirect URLs must use wildcards, because the app adds `?next=…`:
     ```
     http://localhost:3000/**
     https://<your-vercel-domain>/**
     ```
     Without them sign-in silently falls back to the Site URL.
3. **Cloudflare R2.**
   - Bucket `bem-fk-persuratan` (private).
   - API token with **Object Read & Write** on that bucket. A read-only token makes every upload fail in the browser as "Failed to fetch" (R2 answers 403 without CORS headers).
   - CORS rule:
     ```json
     [{ "AllowedOrigins": ["https://<your-vercel-domain>", "http://localhost:3000"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
     ```
4. **Environment.** Copy `.env.example` to `.env.local` and fill it; set the same variables in Vercel and redeploy.
5. **First admin** (SQL Editor, your own email):
   ```sql
   insert into pengguna (email, nama) values ('you@gmail.com', 'Your Name');
   insert into pengguna_peran (pengguna_id, peran) select id, 'admin' from pengguna where email = 'you@gmail.com';
   ```
   Sign in with Google; the account links by email. Everyone else is added at `/admin/pengguna`.

### Locked out of admin

The SQL Editor bypasses RLS, so an admin role can always be restored:

```sql
update pengguna_peran set aktif_sampai = null
where peran = 'admin' and pengguna_id = (select id from pengguna where email = 'you@gmail.com');
update pengguna set aktif = true where email = 'you@gmail.com';
```

## How access works

- Only emails in `pengguna` can use Persuratan or `/admin`; a Google sign-in is linked to that row by email (`tautkan_akun`).
- Roles live in `pengguna_peran` with `aktif_dari` / `aktif_sampai` (a role counts as active through its end date). Hand-over = end the old holder's role, give the new holder the same role; documents belong to the organisation and stay put. The admin screen never ends the last active admin.
- Roles: `pengaju` (per organisation), `sak`, `sekjen`, `ketua_bem`, `pembina` (sees only organisations whose `pembina_id` is them), `sbk`, `sbrt`, `admin`, `editor` (public content), `advokasi` (aspirasi). `admin` also counts as editor and advokasi.
- Documents are visible to their organisation, SAK / Sekjen / Ketua BEM / admin once submitted, the organisation's Pembina, and SBK / SBRT when their step is in the chain. Drafts stay with the submitter.
- Nobody writes `dokumen`, `versi_file` or `langkah_persetujuan` directly; the RPCs below check the caller. `log_aktivitas` is append-only. Internal helpers (`_…`) and the outbox functions are not executable by signed-in users.
- Public content tables are readable by anyone; only editors write them. Aspirasi are inserted through `kirim_aspirasi` (anonymous sends store no identity) and read only by advokasi / admin; handlers can change only status and follow-up.

## Document workflow (Postgres functions)

| Function | Who | Does |
|---|---|---|
| `simpan_dokumen(id \| null, data jsonb)` | submitter | create / update a draft; generates `nama_file` |
| `ajukan_dokumen(id)` | submitter | checks files, attachments, H-30 / H-7 rules, holds; builds the chain for this round; returns warnings (weekend, C6) |
| `aksi_langkah(langkah, 'setujui' \| 'kembalikan' \| 'tolak', catatan, nomor)` | holder of the active step | approve (needs that step's file; SAK types the number here), return, reject |
| `tandai_eksternal(langkah, catatan)` | submitter (or step role) | marks SIAT / e-office / SBRT hand-over done |
| `batalkan_dokumen(id, alasan)` | submitter | cancel before finished; the number stays taken |
| `isi_nomor(id, nomor)` | SAK | correction path to set a missing number |
| `tambah_template(nama, r2_key, jenis, label)` | SAK | new template version; older ones are kept |
| `antrean_saya()` / `riwayat_dokumen(id)` | signed-in | approver queue / document history, filtered by visibility |

A returned document is resubmitted as a new round (`putaran`) with a fresh chain from SAK; its number is kept. Approval chains and deadline rules live in `jenis_dokumen.rantai` / `tenggat` and `jenis_surat.tenggat` (seed).

## Email notifications (not set up yet)

Workflow events write to `notifikasi`; the `send-mail` Edge Function sends them through [Resend](https://resend.com). Resend only delivers to your own address until a domain is verified, so set this up together with a domain before the pilot. Rows queued before then will send once it runs; clear test rows first.

1. Resend account + API key (sending access).
2. Deploy and set secrets (`CRON_SECRET` = any long random string, e.g. `openssl rand -hex 32`):
   ```bash
   npx supabase functions deploy send-mail --no-verify-jwt   # add --use-api if it asks for Docker
   npx supabase secrets set RESEND_API_KEY=... MAIL_FROM="Persuratan BEM FK <onboarding@resend.dev>" SITE_URL=https://<your-domain> CRON_SECRET=...
   ```
   Test: `curl -X POST https://<ref>.supabase.co/functions/v1/send-mail -H "Authorization: Bearer <CRON_SECRET>"` → `{"diambil":0,"terkirim":0}`.
3. Dashboard → Database → Extensions: enable `pg_cron` and `pg_net`, then in the SQL Editor:
   ```sql
   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
   select vault.create_secret('<same CRON_SECRET>', 'cron_secret');
   select cron.schedule('kirim-email', '*/5 * * * *', $$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/send-mail',
       headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
     );
   $$);
   ```

## Gotchas found while building

- **Next 16 Cache Components:** request-time reads (`cookies`, `searchParams`, the clock) must sit inside `<Suspense>`, and pages that read the date call `await io()` first. `usePathname()` in the header is wrapped in `<Suspense>` for the same reason.
- **AWS SDK v3 + R2 presigned PUTs:** the S3 client sets `requestChecksumCalculation: "WHEN_REQUIRED"`; otherwise presigned URLs carry a CRC32 of an empty body and R2 rejects the upload.
- **Function grants:** Supabase grants EXECUTE on new functions to `anon` / `authenticated` by default. Each migration revokes and re-grants explicitly; the test stub mirrors those defaults so tests catch a missing revoke.
- **Public pages are prerendered** at build and refreshed hourly or on any editor save. Content changed directly in SQL shows after the next save in the editor or within the hour.
- **CSS:** `.section` sets `flex-direction: column`; don't combine it with `.row` (use `.row` alone). `.table-wrap` is `position: relative; min-width: 0` so wide tables scroll inside their box on phones.
