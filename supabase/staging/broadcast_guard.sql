-- Astral-Staging only. Run the whole bundle. Require the staging bootstrap trigger.
do $$
begin
  if not exists (
    select from pg_trigger where tgrelid='public.tasks'::regclass
      and tgname='tasks_updated_at' and tgenabled in ('O','A') and tgtype=19
      and tgfoid=to_regprocedure('public.astral_touch_task()')
  ) then
    raise exception 'Missing staging bootstrap trigger. Check the project.';
  end if;
end $$;
