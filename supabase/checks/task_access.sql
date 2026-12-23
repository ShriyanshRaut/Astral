-- Read only. Run before and after the migration as an administrator.
-- Review policy expressions as well as names. This query never reads task contents.
with target as (
  select oid, relowner, relrowsecurity
  from pg_catalog.pg_class
  where oid = 'public.tasks'::regclass
), access as (
  select r.rolname as role_name,
         r.rolbypassrls or r.rolsuper or t.relowner = r.oid as bypass_or_owner,
         has_table_privilege(r.oid, t.oid, 'SELECT') as can_select,
         has_table_privilege(r.oid, t.oid, 'INSERT') as can_insert,
         has_table_privilege(r.oid, t.oid, 'UPDATE') as can_update,
         has_table_privilege(r.oid, t.oid, 'DELETE') as can_delete,
         has_table_privilege(r.oid, t.oid, 'TRUNCATE') as can_truncate,
         has_table_privilege(r.oid, t.oid, 'REFERENCES, TRIGGER') as extra_grants,
         has_any_column_privilege(r.oid, t.oid, 'SELECT, INSERT, UPDATE, REFERENCES') as any_column_access
  from target t cross join pg_catalog.pg_roles r
  where r.rolname in ('anon', 'authenticated')
), policies as (
  select policyname, cmd, permissive, roles, qual, with_check
  from pg_catalog.pg_policies
  where schemaname = 'public' and tablename = 'tasks'
)
select t.relrowsecurity as rls_enabled,
       (select jsonb_agg(a order by a.role_name) from access a) as grants,
       (select jsonb_agg(p order by p.policyname) from policies p) as policies,
       (select jsonb_agg(tgname order by tgname) from pg_catalog.pg_trigger
        where tgrelid = t.oid and not tgisinternal and tgenabled in ('O', 'A')) as enabled_triggers
from target t;
