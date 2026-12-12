-- Only BEM receives internal letters, not every 'kema' organisation (DPM and other
-- faculty-wide bodies are 'kema' too). One organisation is marked as BEM; internal letters
-- go to it or to a 'seksi' whose parent it is.
alter table public.organisasi add column adalah_bem boolean not null default false;
create unique index organisasi_satu_bem on public.organisasi (adalah_bem) where adalah_bem;

create or replace function public._cek_tujuan_org(p_org uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_org is not null and not exists (
    select 1 from public.organisasi o
    left join public.organisasi i on i.id = o.induk_id
    where o.id = p_org and (o.adalah_bem or (o.jenis = 'seksi' and coalesce(i.adalah_bem, false)))
  ) then
    raise exception 'Tujuan internal harus BEM atau salah satu departemennya.' using errcode = '22023';
  end if;
end $$;
