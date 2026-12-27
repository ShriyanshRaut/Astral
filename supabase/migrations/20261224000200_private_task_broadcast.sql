-- Review on staging first. Existing permissive Realtime policies could let
-- other accounts subscribe. Stop for review rather than rewriting them.
begin;
set local lock_timeout = '5s';
do $$
begin
  if not (select relrowsecurity from pg_class where oid = 'realtime.messages'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'public.tasks'::regclass) then
    raise exception 'RLS required on realtime.messages and public.tasks';
  end if;
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is null then
    raise exception 'Missing Realtime broadcast function';
  end if;
  if exists (
    select 1 from pg_policies where schemaname = 'realtime' and tablename = 'messages'
      and permissive = 'PERMISSIVE' and cmd in ('ALL','SELECT','INSERT')
      and policyname <> 'astral_read_own_task_events'
  ) then
    raise exception 'Review existing Realtime policies before enabling Astral';
  end if;
end $$;

drop policy if exists astral_read_own_task_events on realtime.messages;
create policy astral_read_own_task_events on realtime.messages for select to authenticated
  using (
    extension = 'broadcast'
    and topic = 'astral:tasks:' || (select auth.uid())::text
    and topic = (select realtime.topic())
  );

-- One signal per affected owner per statement, even for multi-row deletes.
-- No task IDs, content or user metadata in the payload.
create or replace function public.astral_signal_tasks()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  owners uuid[];
  owner_id uuid;
begin
  if tg_op = 'DELETE' then
    select array_agg(distinct user_id) into owners from old_tasks;
  elsif tg_op = 'INSERT' then
    select array_agg(distinct user_id) into owners from new_tasks;
  else
    select array_agg(user_id) into owners from (
      select user_id from new_tasks union select user_id from old_tasks
    ) affected;
  end if;

  foreach owner_id in array coalesce(owners, '{}'::uuid[]) loop
    perform realtime.send(jsonb_build_object('change_id', gen_random_uuid()::text),
                          'changed', 'astral:tasks:' || owner_id::text, true);
  end loop;
  return null;
exception when others then
  -- Task persistence remains available when notification delivery fails.
  raise warning 'Astral broadcast failed (%)', sqlstate;
  return null;
end;
$$;
revoke all on function public.astral_signal_tasks() from public, anon, authenticated;

drop trigger if exists astral_tasks_insert on public.tasks;
create trigger astral_tasks_insert after insert on public.tasks
  referencing new table as new_tasks for each statement execute function public.astral_signal_tasks();
drop trigger if exists astral_tasks_update on public.tasks;
create trigger astral_tasks_update after update on public.tasks
  referencing old table as old_tasks new table as new_tasks
  for each statement execute function public.astral_signal_tasks();
drop trigger if exists astral_tasks_delete on public.tasks;
create trigger astral_tasks_delete after delete on public.tasks
  referencing old table as old_tasks for each statement execute function public.astral_signal_tasks();
commit;
