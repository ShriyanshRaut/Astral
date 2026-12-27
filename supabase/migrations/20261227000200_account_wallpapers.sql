-- One opt-in compressed wallpaper per account, independent of mission data.
begin;
set local lock_timeout = '5s';
create table public.account_wallpapers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null,
  image text not null check (
    octet_length(image) between 40 and 900000 and
    (image like 'data:image/webp;base64,UklGR%' or image like 'data:image/jpeg;base64,/9j/%')
  )
);
alter table public.account_wallpapers enable row level security;
revoke all privileges on public.account_wallpapers from public, anon, authenticated;
grant select, insert, update, delete on public.account_wallpapers to authenticated;
create policy wallpaper_owner on public.account_wallpapers for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
do $$
begin
  if has_table_privilege('anon','public.account_wallpapers','select,insert,update,delete,truncate,references,trigger')
     or has_table_privilege('authenticated','public.account_wallpapers','truncate,references,trigger')
     or not (select relrowsecurity from pg_class where oid='public.account_wallpapers'::regclass)
     or (select count(*) from pg_policies where schemaname='public' and tablename='account_wallpapers')<>1
  then raise exception 'Unexpected wallpaper access. Rolling back.'; end if;
end $$;
notify pgrst, 'reload schema';
commit;
