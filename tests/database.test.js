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

async function installRealtimeFixture(db) {
  // Local stand-in for Supabase's private message table and connection topic.
  await db.exec(`
    create schema realtime;
    create table realtime.messages(topic text, extension text, event text, private boolean, payload jsonb);
    alter table realtime.messages enable row level security;
    grant usage on schema realtime to authenticated, anon;
    grant select, insert on realtime.messages to authenticated, anon;
    create function realtime.topic() returns text language sql as
      $$select current_setting('fixture.topic', true)$$;
    create function realtime.send(jsonb,text,text,boolean) returns void language sql as
      $$insert into realtime.messages values($3,'broadcast',$2,$4,$1)$$;
  `);
}

test("private task broadcasts isolate owners, coalesce bulk edits and tolerate a delivery outage", async t => {
  const db = await database(t);
  const broadcast = sql("migrations/20261224000200_private_task_broadcast.sql");
  await db.exec(migrate);
  await installRealtimeFixture(db);
  await db.exec("create policy unrelated on realtime.messages for select using(true)");
  const readiness = async () => (await db.query(sql("checks/realtime_readiness.sql"))).rows[0];
  assert.equal((await readiness()).policies_to_review, 1);
  await assert.rejects(db.exec(broadcast), /Review existing Realtime policies/);
  await db.exec("rollback; drop policy unrelated on realtime.messages");
  await db.exec(broadcast);
  await db.exec(broadcast);
  assert.deepEqual(await readiness(), {
    tasks_rls: true, messages_rls: true, can_broadcast: true, topic_helper: true,
    policies_to_review: 0, active_astral_triggers: 3,
  });
  const asUser = (id, topic, query) => db.transaction(async tx => {
    await tx.exec(id ? "set local role authenticated" : "set local role anon");
    await tx.query("select set_config('fixture.uid',$1,true),set_config('fixture.topic',$2,true)",
      [id ?? "", "astral:tasks:" + topic]);
    return (await tx.query(query)).rows;
  });
  const read = (id, topic) => asUser(id, topic, "select * from realtime.messages");
  await asUser(A, A, `insert into tasks(user_id,text) values ('${A}','Private'),('${A}','Private')`);
  await asUser(A, A, "update tasks set completed=true");
  await asUser(A, A, "delete from tasks where completed");
  await asUser(A, A, "delete from tasks where completed");
  const signals = await read(A, A);
  assert.equal(signals.length, 3);
  for (const signal of signals) {
    assert.equal(signal.private, true);
    assert.equal(signal.event, "changed");
    assert.deepEqual(Object.keys(signal.payload), ["change_id"]);
  }
  assert.equal(new Set(signals.map(s => s.payload.change_id)).size, 3);
  assert.deepEqual(await read(B, A), []);
  assert.deepEqual(await read(B, B), []);
  assert.deepEqual(await read(null, A), []);
  await assert.rejects(asUser(B, A, "insert into realtime.messages default values"), { code: "42501" });
  await db.exec("create or replace function realtime.send(jsonb,text,text,boolean) returns void language plpgsql as $$begin raise exception 'offline'; end$$");
  assert.equal((await asUser(B, B, "update tasks set completed=true returning id")).length, 1);
});

test("empty staging setup locks down tasks, advances timestamps and refuses reuse", async t => {
  const db = await database(t);
  const setup = sql("staging/empty_project.sql");
  await assert.rejects(db.exec(setup), /already exists/);
  await db.exec("rollback");
  assert.equal((await db.query("select * from public.tasks")).rows.length, 2);
  await db.exec("drop table public.tasks");
  await db.exec(setup);
  const [before] = (await db.query(check)).rows;
  assert.ok(before.rls_enabled && before.grants.every(g => !g.any_column_access));
  await db.exec(migrate);
  await db.exec(`set role authenticated; set fixture.uid = '${A}';
    insert into public.tasks(user_id,text,updated_at) values ('${A}', 'Example', '2000-01-01')`);
  const result = await db.query("update public.tasks set completed=true returning updated_at > '2000-01-01' as advanced");
  assert.deepEqual(result.rows, [{ advanced: true }]);
  await db.exec(`set fixture.uid = '${B}'`);
  assert.equal((await db.query("select * from public.tasks")).rows.length, 0);
});

test("mission tools preserve ownership and create only one next round with a fresh checklist", async t=>{
  const db=await database(t);
  const upgrade=sql("migrations/20261227000100_mission_tools.sql");
  await db.exec(migrate);
  await db.exec(upgrade);
  const ready=await db.exec(upgrade);
  assert.deepEqual(ready.at(-1).rows,[{fields_ready:true,repeat_ready:true,tasks_rls:true}]);
  await db.exec("set role authenticated");
  await db.query("select set_config('fixture.uid',$1,false)",[A]);
  const rows=async(q,params=[])=>(await db.query(q,params)).rows;
  assert.equal((await rows("select * from tasks")).length,1);
  assert.deepEqual(await rows("update tasks set trashed_at=now() where user_id=$1 returning id",[B]),[]);
  for(const [rule,date,next] of [["monthly","2024-01-31","2024-02-29"],["weekdays","2026-12-25","2026-12-28"],
    ["daily","2026-12-31","2027-01-01"],["weekly","2026-12-31","2027-01-07"]]) {
    const [{id}]=await rows(`insert into tasks(user_id,text,date,repeat_rule,notes,checklist)
      values ($1,'Review',$2,$3,'chapter 1','[{"text":"Read","done":true}]') returning id`,[A,date,rule]);
    for (const done of [true,false,true]) await rows("update tasks set completed=$1 where id=$2",[done,id]);
    const children=await rows("select * from tasks where repeat_parent=$1",[id]);
    assert.equal(children.length,1);
    assert.equal(children[0].date,next);
    assert.equal(children[0].user_id,A);
    assert.equal(children[0].notes,"chapter 1");
    assert.deepEqual(children[0].checklist,[{text:"Read",done:false}]);
    if(rule==="monthly") {
      await rows("update tasks set completed=true where id=$1",[children[0].id]);
      assert.equal((await rows("select date from tasks where repeat_parent=$1",[children[0].id]))[0].date,"2024-03-31");
    }
  }
});

test("release rehearsal restores the original database and upgrades a separate copy", async t => {
  const db = await database(t);
  await installRealtimeFixture(db);
  await db.exec(`
    create function stamp() returns trigger language plpgsql as $$
    begin new.updated_at := now(); return new; end $$;
    create trigger tasks_updated_at before update on public.tasks for each row execute function stamp();
    update public.tasks set completed=true where user_id='${B}';
  `);
  const inventory = async client => (await client.query(sql("checks/release_inventory.sql"))).rows[0];
  const rows = async client => (await client.query(
    "select id,user_id,text,completed,date,priority,tags,due_time,created_at,updated_at from public.tasks order by id"
  )).rows;
  const before = await inventory(db);
  const original = await rows(db);
  const access = (await db.query(check)).rows;
  const backup = await db.dumpDataDir();
  const restore = async () => {
    const copy = new PGlite({loadDataDir:backup});
    t.after(() => copy.close());
    assert.deepEqual(await inventory(copy), before);
    assert.deepEqual(await rows(copy), original);
    assert.deepEqual((await copy.query(check)).rows, access);
    return copy;
  };
  const candidate = await restore();
  await candidate.exec(migrate);
  await candidate.exec(sql("migrations/20261224000200_private_task_broadcast.sql"));
  await candidate.exec(sql("migrations/20261227000100_mission_tools.sql"));
  assert.deepEqual(await rows(candidate), original);
  assert.deepEqual(await inventory(candidate), {
    missions:2, owners:2, completed:1, missing_owners:0, tasks_rls:true, task_policies:4,
    tool_fields:6, timestamp_triggers:1, repeat_triggers:1, broadcast_triggers:3, successor_index:true,
  });
  await candidate.exec(`set role authenticated; set fixture.uid='${A}';
    update public.tasks set repeat_rule='daily', completed=true;`);
  const visible = await rows(candidate);
  assert.deepEqual(visible.map(row=>row.user_id), [A,A]);
  assert.ok(visible.some(row=>row.date==="2026-12-25"));
  await candidate.exec("reset role");
  assert.equal((await candidate.query("select count(*) as n from realtime.messages where private")).rows[0].n,2);
  // Recover the pre-upgrade state independently after exercising the new triggers.
  await restore();
});

test("wallpapers allow one bounded image per owner without exposing other accounts", async t => {
  const db = await database(t);
  await db.exec(sql("migrations/20261227000200_account_wallpapers.sql"));
  const as = (owner,query,params=[]) => db.transaction(async tx=>{
    await tx.exec(owner ? "set local role authenticated" : "set local role anon");
    await tx.query("select set_config('fixture.uid',$1,true)",[owner || ""]);
    return (await tx.query(query,params)).rows;
  });
  const image = "data:image/webp;base64,UklGR"+"A".repeat(40);
  const insert = "insert into account_wallpapers values ($1,gen_random_uuid(),$2)";
  const read = "select image from account_wallpapers";
  await assert.rejects(as(null,read),{code:"42501"});
  await assert.rejects(as(B,insert,[A,image]),{code:"42501"});
  await assert.rejects(as(A,insert,[A,"https://example.invalid"]),{code:"23514"});
  await assert.rejects(as(A,insert,[A,image+"A".repeat(900000)]),{code:"23514"});
  await as(A,insert,[A,image]);
  const original = await db.query("select * from account_wallpapers");
  await db.exec(sql("migrations/20261227000200_account_wallpapers.sql"));
  assert.deepEqual((await db.query("select * from account_wallpapers")).rows,original.rows);
  await assert.rejects(as(null,read),{code:"42501"});
  await assert.rejects(as(A,insert,[A,image]),{code:"23505"});
  assert.deepEqual(await as(B,read),[]);
  assert.deepEqual(await as(B,"update account_wallpapers set revision=gen_random_uuid() returning revision"),[]);
  assert.deepEqual(await as(B,"delete from account_wallpapers returning revision"),[]);
  await assert.rejects(as(A,"update account_wallpapers set user_id=$1",[B]),{code:"42501"});
  assert.deepEqual(await as(A,read),[{image}]);
  await as(A,"delete from account_wallpapers");
  assert.deepEqual(await as(A,read),[]);
});

test("wallpaper replay refuses unrelated tables", async t => {
  const db = await database(t);
  await db.exec("create table public.account_wallpapers (image text)");
  await assert.rejects(db.exec(sql("migrations/20261227000200_account_wallpapers.sql")),
    /Unexpected account_wallpapers/);
  await db.exec("rollback");
});

test("workspace and server activity stay owner-only, preserve moves and completion tags",async t=>{
  const db=await database(t);
  await db.exec(migrate);
  await db.exec(sql("migrations/20261227000100_mission_tools.sql"));
  await db.exec(sql("migrations/20270102000100_workspace.sql"));
  assert.deepEqual((await db.query(sql("checks/workspace.sql"))).rows[0],{tables_protected:true,policies_present:true,trigger_ready:true});
  await db.exec(`set role authenticated; set fixture.uid='${A}';
    insert into public.astral_workspace(slot,payload) values ('sort','"manual"');
    update public.tasks set date='2026-12-25';
    update public.tasks set completed=true;
    update public.tasks set tags=array['Later'];`);
  const rows=async()=> (await db.query("select source_day,tags from public.astral_activity order by source_day")).rows;
  assert.deepEqual(await rows(),[{source_day:"",tags:["Study"]},{source_day:"2026-12-24",tags:["Study"]}]);
  await assert.rejects(db.exec("delete from public.astral_activity"));
  await db.exec(`set fixture.uid='${B}'`);
  assert.deepEqual(await rows(),[]);
  assert.equal((await db.query("select * from public.astral_workspace")).rows.length,0);
  await assert.rejects(db.exec(`insert into public.astral_workspace(user_id,slot,payload) values ('${A}','focus','[]')`));
  await db.exec(`set fixture.uid='${A}';update public.tasks set completed=false`);
  assert.equal((await rows()).length,1);
});
