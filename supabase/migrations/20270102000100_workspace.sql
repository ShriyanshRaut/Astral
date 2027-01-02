-- Run on Astral-Staging first. No updates to existing missions.
begin;
set local lock_timeout='4s';
create table public.astral_workspace (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  slot text not null check (slot in ('preferences','focus','tags','sort') or slot ~ '^order:[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  revision uuid not null default gen_random_uuid(),
  payload jsonb not null check (octet_length(payload::text)<=2000000),
  primary key(user_id,slot)
);
alter table public.astral_workspace enable row level security;
revoke all on public.astral_workspace from public,anon,authenticated;
grant select,insert,update(payload,revision) on public.astral_workspace to authenticated;
create policy own_workspace on public.astral_workspace for all to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

create table public.astral_activity (
  user_id uuid not null references auth.users on delete cascade,
  task_id uuid not null,
  source_day text not null,
  recorded_at timestamptz not null default now(),
  tags text[] not null,
  primary key(user_id,task_id,source_day)
);
alter table public.astral_activity enable row level security;
revoke all on public.astral_activity from public,anon,authenticated;
grant select on public.astral_activity to authenticated;
create policy own_activity on public.astral_activity for select to authenticated
  using(user_id=(select auth.uid()));

-- Empty source_day denotes a completion. A dated row preserves an unfinished slot.
create function public.astral_record_activity() returns trigger language plpgsql
security definer set search_path='' as $$
begin
  if tg_op='UPDATE' then
    if old.completed is not true and old.date < new.date and old.trashed_at is null
      and new.trashed_at is null then
      insert into public.astral_activity(user_id,task_id,source_day,tags)
        values(old.user_id,old.id,old.date,coalesce(old.tags,'{}')) on conflict do nothing;
    end if;
    if old.completed is true and new.completed is not true then
      delete from public.astral_activity where user_id=old.user_id and task_id=old.id and source_day='';
    end if;
  end if;
  if new.completed is true and (tg_op='INSERT' or old.completed is not true) then
    insert into public.astral_activity(user_id,task_id,source_day,tags)
      values(new.user_id,new.id,'',coalesce(new.tags,'{}'))
      on conflict(user_id,task_id,source_day) do update set recorded_at=now(), tags=excluded.tags;
  end if;
  return null;
end $$;
revoke all on function public.astral_record_activity() from public,anon,authenticated;
create trigger astral_activity after insert or update of completed,date on public.tasks
  for each row execute function public.astral_record_activity();
notify pgrst,'reload schema';
commit;
select relname,relrowsecurity as rls, not has_table_privilege('anon',oid,'select') as anonymous_blocked
from pg_class where oid in ('public.astral_workspace'::regclass,'public.astral_activity'::regclass);
