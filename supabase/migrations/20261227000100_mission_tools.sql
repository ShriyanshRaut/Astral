-- Apply on Astral-Staging first. Adds fields without rewriting existing mission content.
begin;
set local lock_timeout = '5s';
do $$
begin
  if not (select relrowsecurity from pg_class where oid='public.tasks'::regclass) then
    raise exception 'Enable task RLS before installing mission tools';
  end if;
end $$;

alter table public.tasks
  add column if not exists notes text not null default '' check (length(notes)<=4000),
  add column if not exists checklist jsonb not null default '[]'::jsonb
    check (jsonb_typeof(checklist)='array' and jsonb_array_length(checklist)<=50),
  add column if not exists repeat_rule text not null default 'none'
    check (repeat_rule in ('none','daily','weekdays','weekly','monthly')),
  add column if not exists trashed_at timestamptz,
  add column if not exists repeat_parent uuid,
  add column if not exists repeat_anchor int check (repeat_anchor between 1 and 31);

-- Reopening and completing a mission again cannot duplicate its successor.
create unique index if not exists tasks_one_successor on public.tasks (user_id, repeat_parent);

create or replace function public.astral_next_occurrence()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  scheduled date;
  following date;
  anchor int;
  reset_items jsonb;
begin
  if new.trashed_at is not null or new.repeat_rule='none' then return new; end if;
  scheduled := new.date::date;
  if scheduled is null then raise exception 'Recurring missions require a date'; end if;
  case new.repeat_rule
    when 'daily' then following := scheduled+1;
    when 'weekly' then following := scheduled+7;
    when 'weekdays' then
      following := scheduled + case extract(isodow from scheduled) when 5 then 3 when 6 then 2 else 1 end;
    when 'monthly' then
      anchor := coalesce(new.repeat_anchor,extract(day from scheduled)::int);
      following := (date_trunc('month',scheduled) + interval '1 month')::date;
      following := least(following+anchor-1,(following+interval '1 month')::date-1);
  end case;
  select coalesce(jsonb_agg(jsonb_build_object('text',item->>'text','done',false) order by pos),'[]'::jsonb)
    into reset_items from jsonb_array_elements(new.checklist) with ordinality as items(item,pos);
  insert into public.tasks(user_id,text,date,priority,tags,due_time,notes,checklist,repeat_rule,repeat_parent,repeat_anchor,completed)
    values(new.user_id,new.text,to_char(following,'YYYY-MM-DD'),new.priority,new.tags,new.due_time,
      new.notes,reset_items,new.repeat_rule,new.id,anchor,false)
    on conflict (user_id,repeat_parent) do nothing;
  return new;
end $$;
revoke execute on function public.astral_next_occurrence() from public,anon,authenticated;
drop trigger if exists astral_next_occurrence on public.tasks;
create trigger astral_next_occurrence after update of completed on public.tasks
  for each row when (old.completed is not true and new.completed is true)
  execute function public.astral_next_occurrence();
notify pgrst, 'reload schema';
commit;

select (select count(*)=6 from information_schema.columns
  where table_schema='public' and table_name='tasks'
  and column_name in ('notes','checklist','repeat_rule','trashed_at','repeat_parent','repeat_anchor')) as fields_ready,
  exists(select from pg_trigger where tgrelid='public.tasks'::regclass
    and tgname='astral_next_occurrence' and tgenabled in ('O','A')) as repeat_ready,
  (select relrowsecurity from pg_class where oid='public.tasks'::regclass) as tasks_rls;
