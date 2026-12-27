-- Read-only. Run as the database owner before backup and on the isolated restore.
-- Counts and schema indicators only. Compare snapshots from the same write pause.
select
  count(*) as missions,
  count(distinct user_id) as owners,
  count(*) filter (where completed is true) as completed,
  count(*) filter (where not exists (
    select 1 from auth.users u where u.id = t.user_id
  )) as missing_owners,
  (select relrowsecurity from pg_class where oid='public.tasks'::regclass) as tasks_rls,
  (select count(*) from pg_policies where schemaname='public' and tablename='tasks') as task_policies,
  (select count(*) from information_schema.columns
    where table_schema='public' and table_name='tasks'
    and column_name in ('notes','checklist','repeat_rule','trashed_at','repeat_parent','repeat_anchor')) as tool_fields,
  (select count(*) from pg_trigger where tgrelid='public.tasks'::regclass
    and tgenabled in ('O','A') and tgname='tasks_updated_at') as timestamp_triggers,
  (select count(*) from pg_trigger where tgrelid='public.tasks'::regclass
    and tgenabled in ('O','A') and tgname='astral_next_occurrence') as repeat_triggers,
  (select count(*) from pg_trigger where tgrelid='public.tasks'::regclass
    and tgenabled in ('O','A') and tgname in ('astral_tasks_insert','astral_tasks_update','astral_tasks_delete')) as broadcast_triggers,
  exists(select from pg_index where indrelid='public.tasks'::regclass
    and indexrelid=to_regclass('public.tasks_one_successor') and indisunique and indisvalid) as successor_index
from public.tasks t;
