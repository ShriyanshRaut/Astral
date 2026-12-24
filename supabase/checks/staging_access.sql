-- Read-only metadata check for Astral-Staging. No mission or account data.
with permissions as (
  select rolname, not (rolsuper or rolbypassrls or relowner = r.oid)
    and not has_table_privilege(r.oid,c.oid,'TRUNCATE,REFERENCES,TRIGGER') as limited,
    has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
      or has_table_privilege(r.oid,c.oid,'DELETE') as data_access,
    has_table_privilege(r.oid,c.oid,'SELECT')
      and has_table_privilege(r.oid,c.oid,'INSERT')
      and has_table_privilege(r.oid,c.oid,'UPDATE')
      and has_table_privilege(r.oid,c.oid,'DELETE') as crud
  from pg_roles r cross join pg_class c
  where c.oid = 'public.tasks'::regclass and rolname in ('anon','authenticated')
), rules as (
  select cmd, roles, permissive,
    regexp_replace(qual, '[[:space:]()]', '', 'g') as filter_expr,
    regexp_replace(with_check, '[[:space:]()]', '', 'g') as write_expr
  from pg_policies where schemaname='public' and tablename='tasks'
)
select
  (select relrowsecurity from pg_class where oid='public.tasks'::regclass) as tasks_rls,
  (select limited and not data_access from permissions where rolname='anon') as anon_blocked,
  (select limited and crud from permissions where rolname='authenticated') as signed_in_crud,
  (select count(*)=4 and count(distinct cmd)=4 and bool_and((
    roles = array['authenticated']::name[] and permissive='PERMISSIVE'
    and cmd in ('SELECT','UPDATE','INSERT','DELETE')
    and (cmd='INSERT' or filter_expr in ('SELECTauth.uidASuid=user_id','SELECTauth.uid=user_id'))
    and (cmd in ('SELECT','DELETE') or write_expr in ('SELECTauth.uidASuid=user_id','SELECTauth.uid=user_id'))
  ) is true) from rules) as owner_rules,
  exists(select from pg_trigger where tgrelid='public.tasks'::regclass
    and tgname='tasks_updated_at' and tgenabled in ('O','A') and tgtype=19
    and tgfoid=to_regprocedure('public.astral_touch_task()')) as timestamp_trigger;
