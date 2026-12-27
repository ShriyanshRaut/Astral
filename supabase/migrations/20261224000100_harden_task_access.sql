-- Applies to the existing public.tasks table after reviewing current grants and policies.
-- Do not let an unexpected permissive policy silently broaden ownership.
begin;
lock table public.tasks in access exclusive mode;
do $$
begin
  if exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'tasks'
      and policyname not in ('select own tasks', 'insert own tasks', 'update own tasks', 'delete own tasks')
  ) then
    raise exception 'Unexpected task policies. Review them before applying this migration.';
  end if;
end $$;

alter table public.tasks enable row level security;
revoke all privileges on table public.tasks from public, anon, authenticated;
grant select, insert, update, delete on table public.tasks to authenticated;

drop policy if exists "select own tasks" on public.tasks;
drop policy if exists "insert own tasks" on public.tasks;
drop policy if exists "update own tasks" on public.tasks;
drop policy if exists "delete own tasks" on public.tasks;

create policy "select own tasks" on public.tasks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "insert own tasks" on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "update own tasks" on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "delete own tasks" on public.tasks for delete to authenticated
  using ((select auth.uid()) = user_id);
commit;
