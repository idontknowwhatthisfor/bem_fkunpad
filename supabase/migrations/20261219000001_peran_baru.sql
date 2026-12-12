-- New role values, in their own migration: Postgres cannot use an enum value in the same
-- transaction that adds it.
--   mahasiswa: any student signing in with a campus Google account; submits as an
--              individual or for a tutor group / Academic Club.
--   penerima:  a chain step held by the receiving BEM department of an internal letter
--              (resolved from dokumen.tujuan_organisasi_id, never assigned to a person).
alter type public.peran add value if not exists 'mahasiswa';
alter type public.peran add value if not exists 'penerima';
