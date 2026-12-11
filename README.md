# BEM FK Unpad — website & Persuratan

Next.js 16 (App Router) on Vercel, Supabase (Postgres, Google login, RLS), files in Cloudflare R2.

Status: **Tahap 1 backend** — on top of Tahap 0 (schema, roles, allowlist login, file upload/download, audit log): drafts, submission with deadline rules, approval chains, return/reject/cancel, manual numbering at SAK approval, email outbox, versioned templates. The Persuratan screens are not built yet.

## Layout

```
supabase/migrations/   schema, RLS, RPC functions (all workflow writes go through these)
supabase/seed.sql      periode, settings, document types and approval chains, known letter types
src/proxy.ts           refreshes the session; redirects signed-out users away from /persuratan, /admin
src/app/auth/*         Google OAuth callback (links to the allowlist), sign-out
src/app/api/files/*    upload-url (presigned PUT) → register (HEAD + daftarkan_file) → [versiId] (presigned GET)
src/app/api/templates/* same pattern for templates (SAK uploads; signed-in users download)
supabase/functions/send-mail  drains the email outbox via Resend
src/lib/files.ts       upload rules: .docx .pdf .png .jpg, max 25 MB
tests/db               SQL tests on an in-process Postgres (PGlite) — no Docker needed
tests/unit             pure helper tests
```

## Commands

```bash
npm test          # unit + database tests
npm run typecheck # run after `npm run build` or `npx next typegen` (route types are generated)
npm run dev
```

## One-time setup (all on your own Google account)

1. **Supabase** — create a project at supabase.com. Then:
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push --remote # applies supabase/migrations
   ```
   Run `supabase/seed.sql` once in the SQL editor (adjust the `periode` dates to the real cabinet term first).
2. **Google login** — Google Cloud Console → Credentials → OAuth client (Web). Authorised redirect URI:
   `https://<ref>.supabase.co/auth/v1/callback`. Paste the client id/secret in Supabase → Authentication → Providers → Google.
   In Authentication → URL Configuration set the Site URL to the Vercel URL and add `https://<your-domain>/auth/callback` to redirect URLs.
3. **Cloudflare R2** — create bucket `bem-fk-persuratan` (private) and an API token with object read & write on it. Add a CORS rule so browsers can upload:
   ```json
   [{ "AllowedOrigins": ["https://<your-domain>", "http://localhost:3000"], "AllowedMethods": ["PUT", "GET"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
   ```
4. **Vercel** — import the repo, set the variables from `.env.example`.
5. **First admin** — in the Supabase SQL editor (use your own email and name):
   ```sql
   insert into pengguna (email, nama) values ('you@example.com', 'Your Name');
   insert into pengguna_peran (pengguna_id, peran, aktif_dari)
     select id, 'admin', current_date from pengguna where email = 'you@example.com';
   ```
   Then sign in with Google; the account links automatically. Everyone else is added the same way (later via an admin screen).

## Document workflow (Postgres functions)

| Function | Who | Does |
|---|---|---|
| `simpan_dokumen(id \| null, data jsonb)` | submitter | create/update a draft; generates `nama_file` |
| `ajukan_dokumen(id)` | submitter | checks files, attachments, H-30/H-7 rules, holds; builds the approval chain; returns warnings (weekend, C6) |
| `aksi_langkah(langkah, 'setujui'\|'kembalikan'\|'tolak', catatan, nomor)` | holder of the active step | approve (needs that step's signed file; SAK types the number here), return for revision, reject |
| `tandai_eksternal(langkah, catatan)` | submitter (or step role) | marks SIAT / e-office / SBRT hand-over done |
| `batalkan_dokumen(id, alasan)` | submitter | cancel before finished; the number stays taken |
| `isi_nomor(id, nomor)` | SAK | correction path to set a missing number |
| `tambah_template(nama, r2_key, jenis, label)` | SAK | new template version; older ones are kept |

A returned document is resubmitted as a new round (`putaran`) with a fresh chain from the first step; its number is kept.

## Email notifications

Every workflow event writes to `notifikasi`; the `send-mail` Edge Function sends them through [Resend](https://resend.com) every 5 minutes.

1. Create a Resend account and API key. Until you verify a domain, Resend only delivers to your own address — fine for testing.
2. Deploy the function and set its secrets (`CRON_SECRET` is any long random string you make up):
   ```bash
   npx supabase functions deploy send-mail --no-verify-jwt
   npx supabase secrets set RESEND_API_KEY=... MAIL_FROM="Persuratan BEM FK <onboarding@resend.dev>" SITE_URL=https://<your-domain> CRON_SECRET=...
   ```
3. Dashboard → Database → Extensions: enable `pg_cron` and `pg_net`. Then in the SQL editor:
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

## How access works

- Only emails pre-registered in `pengguna` can do anything; a Google sign-in is linked to that row by email.
- Roles live in `pengguna_peran` with `aktif_dari` / `aktif_sampai`. Cabinet handover = end the old row, add a new one; files stay put.
- Documents are visible to their organisation, SAK/Sekjen/Ketua BEM/admin (once submitted), the organisation's pembina, and SBK/SBRT when their step is in the chain. Drafts stay with the submitter.
- Nobody writes `dokumen`, `versi_file` or `langkah_persetujuan` directly; RPC functions check the caller's role. `log_aktivitas` is append-only.
