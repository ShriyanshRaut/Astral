-- Read-only staging preflight. No task, message or identity rows are returned.
select
  (select relrowsecurity from pg_class where oid = to_regclass('public.tasks')) as tasks_rls,
  (select relrowsecurity from pg_class where oid = to_regclass('realtime.messages')) as messages_rls,
  to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null as can_broadcast,
  to_regprocedure('realtime.topic()') is not null as topic_helper,
  (select count(*) from pg_policies
    where schemaname = 'realtime' and tablename = 'messages'
      and permissive = 'PERMISSIVE' and cmd in ('ALL', 'SELECT', 'INSERT')
      and policyname <> 'astral_read_own_task_events') as policies_to_review,
  (select count(*) from pg_trigger where tgrelid = to_regclass('public.tasks')
    and not tgisinternal and tgenabled in ('O', 'A')
    and tgname in ('astral_tasks_insert','astral_tasks_update','astral_tasks_delete')) as active_astral_triggers;
