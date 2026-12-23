import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const sql = file => readFileSync(new URL("../supabase/" + file, import.meta.url), "utf8");
const migrate = sql("migrations/20261224000100_harden_task_access.sql");
const check = sql("checks/task_access.sql");
const A = "00000000-0000-4000-8000-000000000001";
const B = "00000000-0000-4000-8000-000000000002";

// Disposable PostgreSQL. Simulate only the Supabase identity and table contract
// needed by the migration. No network, production data or credentials.
async function database(t) {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${A}'), ('${B}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('fixture.uid', true), '')::uuid $$;
    grant usage on schema auth to authenticated, anon;
    create table public.tasks (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null references auth.users(id),
      text text not null, completed boolean default false,
      date text, priority text default 'medium', tags text[] default '{}',
      due_time text, created_at timestamptz default now(), updated_at timestamptz default now()
    );
    insert into public.tasks(user_id, text, tags, date)
      select id, 'Practice', array['Study'], '2026-12-24' from auth.users;
    grant select, insert, update, delete, truncate on public.tasks to anon, authenticated;
    alter table public.tasks enable row level security;
    create policy "select own tasks" on public.tasks for select using(auth.uid() = user_id);
    create policy "insert own tasks" on public.tasks for insert with check(auth.uid() = user_id);
    create policy "update own tasks" on public.tasks for update using(auth.uid() = user_id);
    create policy "delete own tasks" on public.tasks for delete using(auth.uid() = user_id);
  `);
  return db;
}

test("unexpected policies abort migration without changing grants, policies or rows", async t => {
  const db = await database(t);
  await db.exec("create policy extra on public.tasks for select using(false)");
  const before = (await db.query(check)).rows;
  const rows = (await db.query("select * from public.tasks order by id")).rows;
  await assert.rejects(db.exec(migrate), /Unexpected task policies/);
  await db.exec("rollback");
  assert.deepEqual((await db.query(check)).rows, before);
  assert.deepEqual((await db.query("select * from public.tasks order by id")).rows, rows);
});

test("reapplying task policies preserves existing missions and enforces owner-only CRUD", async t => {
  const db = await database(t);
  const snapshot = async () => (await db.query("select * from public.tasks order by id")).rows;
  const original = await snapshot();
  assert.equal(original.length, 2);
  await db.exec(migrate);
  await db.exec(migrate);
  assert.deepEqual(await snapshot(), original);
  const [review] = (await db.query(check)).rows;
  assert.equal(review.rls_enabled, true);
  assert.equal(review.policies.length, 4);
  assert.ok(review.policies.every(policy => policy.roles.includes("authenticated")));
  assert.deepEqual(review.grants.map(g => g.role_name), ["anon", "authenticated"]);
  for (const grant of review.grants) {
    for (const key of ["can_truncate", "extra_grants", "bypass_or_owner"]) assert.equal(grant[key], false);
    for (const key of ["can_insert", "can_update", "can_select", "can_delete", "any_column_access"]) {
      assert.equal(grant[key], grant.role_name === "authenticated");
    }
  }

  const asUser = (id, query, params = []) => db.transaction(async tx => {
    await tx.exec(id ? "set local role authenticated" : "set local role anon");
    await tx.query("select set_config('fixture.uid', $1, true)", [id ?? ""]);
    return (await tx.query(query, params)).rows;
  });
  const insert = (actor, owner) => asUser(actor,
    "insert into public.tasks(user_id, text) values ($1, 'Practice') returning id", [owner]);
  const denied = { code: "42501" };
  await assert.rejects(asUser(null, "select * from public.tasks"), denied);
  await assert.rejects(insert(null, A), denied);
  for (const [own, other] of [[A, B], [B, A]]) {
    const visible = await asUser(own, "select user_id from public.tasks");
    assert.deepEqual(visible, [{ user_id: own }]);
    await assert.rejects(insert(own, other), denied);
    const foreign = original.find(row => row.user_id === other).id;
    assert.deepEqual(await asUser(own, "update public.tasks set completed=true where id=$1 returning id", [foreign]), []);
    assert.deepEqual(await asUser(own, "delete from public.tasks where id=$1 returning id", [foreign]), []);
    const [{ id }] = await insert(own, own);
    await assert.rejects(asUser(own, "update public.tasks set user_id=$1 where id=$2", [other, id]), denied);
    assert.deepEqual(await asUser(own, "update public.tasks set completed=true where id=$1 returning id", [id]), [{ id }]);
    assert.deepEqual(await asUser(own, "delete from public.tasks where id=$1 returning id", [id]), [{ id }]);
  }
  assert.deepEqual(await snapshot(), original);
});

test("the read-only timestamp check distinguishes an active trigger from unchanged data", async t => {
  const db = await database(t);
  const query = sql("checks/verify_task_timestamp.sql");
  const inspect = async () => (await db.query(query)).rows[0];
  assert.equal((await inspect()).matching_rows, 0);
  await db.exec(`
    insert into public.tasks(user_id,text,created_at,updated_at,completed)
    values ('${A}', 'Astral Sync Check 7318', '2026-01-01', '2026-01-01', true);
  `);
  assert.equal((await inspect()).result, "Timestamp missing or unchanged");
  await db.exec(`
    create function stamp() returns trigger language plpgsql as $$
    begin new.updated_at := now(); return new; end $$;
    create trigger tasks_updated_at before update on public.tasks
      for each row execute function stamp();
    update public.tasks set completed=false where text='Astral Sync Check 7318';
  `);
  assert.equal((await inspect()).result, "Complete the mission in Astral");
  await db.exec("update public.tasks set completed=true where text='Astral Sync Check 7318'");
  assert.deepEqual(await inspect(), {
    update_trigger_enabled: true, matching_rows: 1, result: "Timestamp advanced",
  });
  await db.exec("alter table public.tasks disable trigger tasks_updated_at");
  assert.equal((await inspect()).update_trigger_enabled, false);
});
