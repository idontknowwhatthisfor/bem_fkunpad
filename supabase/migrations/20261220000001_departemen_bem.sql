-- Internal letters go to BEM itself or one of BEM's own departments. The first version
-- accepted any 'seksi' organisation, so a committee under another organisation (e.g. a
-- CIMSA standing committee) could be picked as a BEM department.
create or replace function public._cek_tujuan_org(p_org uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_org is not null and not exists (
    select 1 from public.organisasi o
    left join public.organisasi i on i.id = o.induk_id
    where o.id = p_org and (o.jenis = 'kema' or (o.jenis = 'seksi' and i.jenis = 'kema'))
  ) then
    raise exception 'Tujuan internal harus BEM atau salah satu departemennya.' using errcode = '22023';
  end if;
end $$;
