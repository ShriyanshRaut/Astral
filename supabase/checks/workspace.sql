-- Read only. Run separately from the migration.
select
  (select count(*)=2 and bool_and(relrowsecurity
    and not has_table_privilege('anon',oid,'select'))
   from pg_class where oid in (to_regclass('public.astral_workspace'),
     to_regclass('public.astral_activity'))) as tables_protected,
  (select count(*)=2 from pg_policies where schemaname='public'
   and (tablename,policyname) in (('astral_workspace','own_workspace'),
     ('astral_activity','own_activity'))) as policies_present,
  exists(select 1 from pg_trigger where tgrelid=to_regclass('public.tasks')
    and tgname='astral_activity' and tgenabled in ('O','A')
    and tgfoid=to_regprocedure('public.astral_record_activity()')) as trigger_ready;
