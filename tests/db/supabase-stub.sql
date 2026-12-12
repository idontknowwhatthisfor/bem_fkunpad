-- Minimal stand-in for what Supabase provides, so migrations run in PGlite.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
-- Matches a project with "Grant API access to new tables automatically" turned OFF:
-- no default table privileges, so migrations must grant explicitly.
-- Supabase does grant EXECUTE on new functions to anon/authenticated by default;
-- mirror that so tests prove internal functions are locked down.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
