-- Read only. Create a fresh "Astral Sync Check 7318" mission, wait a few
-- seconds and complete it in Astral. Run this query before deleting it.
with sample as (
  select created_at, updated_at, completed
  from public.tasks
  where text = 'Astral Sync Check 7318'
)
select
  exists (
    select 1 from pg_catalog.pg_trigger
    where tgrelid = 'public.tasks'::regclass
      and tgname = 'tasks_updated_at'
      and not tgisinternal and tgenabled in ('O','A')
      and (tgtype & 16) <> 0
  ) as update_trigger_enabled,
  count(*) as matching_rows,
  case
    when count(*) <> 1 then 'Need exactly one test mission'
    when not bool_and(completed is true) then 'Complete the mission in Astral'
    when bool_and(updated_at > created_at) then 'Timestamp advanced'
    else 'Timestamp missing or unchanged'
  end as result
from sample;
