-- BEM is created here instead of being marked by an admin: the site belongs to BEM, so
-- there is always exactly one. Admins can still rename it, but not unmark, delete or
-- duplicate it.
--
-- Also removes the BEM-HIMA organisation type. Postgres cannot drop an enum value, so the
-- type is rebuilt. This fails (and changes nothing) if an organisation still uses it.

-- ---------------------------------------------------------------------------
-- Organisation types: kema, ukmf, seksi
-- ---------------------------------------------------------------------------
alter type public.jenis_organisasi rename to jenis_organisasi_lama;
create type public.jenis_organisasi as enum ('kema', 'ukmf', 'seksi');
alter table public.organisasi
  alter column jenis type public.jenis_organisasi using jenis::text::public.jenis_organisasi;
drop type public.jenis_organisasi_lama;

-- ---------------------------------------------------------------------------
-- BEM
-- ---------------------------------------------------------------------------
-- An existing organisation with abbreviation BEM becomes BEM; otherwise BEM is created.
update public.organisasi set adalah_bem = true
where singkatan = 'BEM' and not exists (select 1 from public.organisasi where adalah_bem);
insert into public.organisasi (nama, singkatan, jenis, adalah_bem)
select 'Badan Eksekutif Mahasiswa Kema FK Unpad', 'BEM', 'kema', true
where not exists (select 1 from public.organisasi where adalah_bem);

create function public.jaga_bem() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' and new.adalah_bem then
    raise exception 'BEM sudah ada; organisasi lain tidak bisa ditandai sebagai BEM.' using errcode = '42501';
  elsif tg_op = 'UPDATE' and old.adalah_bem is distinct from new.adalah_bem then
    raise exception 'Tanda BEM tidak bisa diubah.' using errcode = '42501';
  elsif tg_op = 'DELETE' and old.adalah_bem then
    raise exception 'BEM tidak bisa dihapus.' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

create trigger jaga_bem before insert or update or delete on public.organisasi
  for each row execute function public.jaga_bem();

revoke execute on function public.jaga_bem() from public, anon, authenticated;
