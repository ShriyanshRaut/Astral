-- Only for a NEW Astral staging project. Run as a whole.
-- An existing tasks table aborts this transaction before any changes.
begin;
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id),
  text text not null,
  completed boolean default false,
  date text,
  priority text default 'medium',
  tags text[] default '{}',
  due_time text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.tasks enable row level security;
revoke all privileges on table public.tasks from public, anon, authenticated;
create index tasks_user_id_idx on public.tasks (user_id);
create index tasks_date_idx on public.tasks (user_id, date);
create function public.astral_touch_task() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
revoke execute on function public.astral_touch_task() from public, anon, authenticated;
create trigger tasks_updated_at before update on public.tasks
  for each row execute function public.astral_touch_task();
commit;
-- Next apply 20261224000100_harden_task_access.sql to grant owner-only CRUD.
