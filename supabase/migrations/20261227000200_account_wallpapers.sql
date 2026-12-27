-- One opt-in compressed wallpaper per account, independent of mission data.
begin;
set local lock_timeout = '5s';
-- The initial manual rollout preceded the GitHub migration history.
-- Preserve existing images and refuse unrelated tables or extra policies.
create table if not exists public.account_wallpapers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null,
  image text not null check (
    octet_length(image) between 40 and 900000 and
    (image like 'data:image/webp;base64,UklGR%' or image like 'data:image/jpeg;base64,/9j/%')
  )
);
lock table public.account_wallpapers in access exclusive mode;
do $$
declare
  target regclass := 'public.account_wallpapers'::regclass;
begin
  if (select array_agg(attname::text || ' ' || atttypid::regtype::text ||
                       case when attnotnull then ' required' else '' end order by attnum)
      from pg_attribute where attrelid=target and attnum>0 and not attisdropped)
      is distinct from array['user_id uuid required','revision uuid required','image text required']
    or not exists (select from pg_constraint where conrelid=target and contype='p'
                   and pg_get_constraintdef(oid)='PRIMARY KEY (user_id)')
    or not exists (select from pg_constraint where conrelid=target and contype='f'
                   and confrelid='auth.users'::regclass and confdeltype='c'
                   and pg_get_constraintdef(oid) like 'FOREIGN KEY (user_id) REFERENCES %users(id) ON DELETE CASCADE')
    or not exists (select from pg_constraint where conrelid=target and contype='c'
                   and conname='account_wallpapers_image_check' and convalidated)
    or exists (select from pg_policy where polrelid=target and polname<>'wallpaper_owner')
  then raise exception 'Unexpected account_wallpapers schema or policies. Review before applying.'; end if;
end $$;
alter table public.account_wallpapers enable row level security;
revoke all privileges on public.account_wallpapers from public, anon, authenticated;
grant select, insert, update, delete on public.account_wallpapers to authenticated;
drop policy if exists wallpaper_owner on public.account_wallpapers;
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
