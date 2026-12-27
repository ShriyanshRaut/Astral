# Phase 9 · Release readiness

## Production progress · 27 December 2026

The operator confirmed all three production migrations committed in order. The final inventory showed six mission fields, one recurrence trigger, a valid unique successor index, three broadcast triggers, the timestamp trigger and four task policies. Both row security flags were enabled. Anonymous task privileges were absent and authenticated privileges were limited to CRUD. The migrations preserved the three existing missions, including one completed mission.

The operator verified the encrypted archive by restoring core records into isolated PostgreSQL 17 and rehearsing migrations there with simulated Realtime helpers. Full hosted disaster recovery remains untested.

A local release preview was built against production with Realtime enabled. Both OAuth providers reported enabled. The operator reported that the production-connected localhost preview passed the sign-in, mission visibility, Live indicator, editing, checklist, Trash and cross-profile sync checks. Private channel denial was tested on staging. Production channel denial, deployment configuration, rollback target and public URL verification remain open.

## Local evidence

Run `npm run lint`, `npm test` and `npm run build`. The [database rehearsal](tests/database.test.js) snapshots a disposable PostgreSQL instance, restores it, applies the three migrations, checks ownership, recurrence and private messages, and restores again from the original snapshot. Supabase Auth and Realtime use local stand-ins. This covers the migration sequence but leaves hosted recovery unverified.

## Before releasing

1. Record the current deployment ID, source commit, environment settings and rollback target privately. Confirm a maintenance window that prevents writes from existing clients. Keep writes paused until migration checks pass.
2. In the production SQL editor run the read-only [inventory](supabase/checks/release_inventory.sql), [access report](supabase/checks/task_access.sql) and [Realtime check](supabase/checks/realtime_readiness.sql). Investigate missing owners, unexpected grants or policies, disabled row security, a missing timestamp trigger or partial migrations before continuing.
3. Follow the [Supabase backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) for the hosted project. Keep the backup encrypted outside Git. Verify the backup covers the user identities referenced by missions. Restore into a separate restricted recovery environment with outbound integrations disabled. Preserve the existing staging project. Compare reports with the source snapshot and compare actual mission records privately. Counts alone cannot verify content. Record the backup time, restore duration, verification result and recovery point.
4. Rehearse on the restored copy first. Review which migrations are already present. Apply only missing migrations in order, checking each transaction before moving on.
   - [Task access](supabase/migrations/20261224000100_harden_task_access.sql)
   - [Private broadcasts](supabase/migrations/20261224000200_private_task_broadcast.sql)
   - [Mission tools](supabase/migrations/20261227000100_mission_tools.sql)
5. Repeat all three reports. Expect unchanged mission, owner and completion totals, zero missing owners, four authenticated owner policies, no anonymous access, authenticated CRUD only, six tool fields, one timestamp trigger, one recurrence trigger, three broadcast triggers and a valid unique successor index. Review policy expressions as well as counts. Expect zero unrelated permissive Realtime policies. Test with two controlled accounts.
6. After production approval, take a fresh verified backup if writes resumed, then repeat the reviewed migration sequence and checks on production. Never run the empty staging setup there.

## Build and verify

Set `ASTRAL_PRODUCTION_REF` independently from the production project dashboard. Set `VITE_SUPABASE_URL` to the matching HTTPS project origin and `VITE_SUPABASE_ANON_KEY` to its public key. After staging authorization and production-connected preview checks, Vercel production defaults to the verified Seoul project reference and enables private broadcasts. Set `VITE_ASTRAL_REALTIME=false` explicitly and rebuild to disable subscriptions. Preview builds do not inherit these defaults. Vite checks release configuration when `VERCEL_ENV=production` or `ASTRAL_RELEASE=1`. Set the latter explicitly on production hosts that omit the former. Local Linux release check with production settings supplied separately:

```sh
ASTRAL_RELEASE=1 npm run build
```

This checks configuration format and project origin. A publishable key still needs a live connection test. Ordinary local builds and staging previews remain independent.

Confirm the exact app origin in Supabase Auth. Test Google and GitHub login, cancellation, refresh, sign-out and account switching. Verify mission creation, rescheduling, completion, recurrence, Trash and restore using disposable records. Verify another account cannot see the records. Test offline recovery and cross-profile refresh. Enable Realtime in a new build only after checking private channel authorization. Verify the served commit, browser console, keyboard navigation, reminders and focus history in Chrome and Firefox.

## Rollback

If a database step fails, stop and inspect the reports. Each migration commits separately. Keep writes paused while reconciling earlier steps. If the browser release fails, restore the recorded compatible deployment and its settings. Check that older clients respect Trash before resuming writes. Disable the Realtime flag and rebuild for subscription failures. Avoid dropping columns or restoring over live data. If data recovery is needed, preserve the current state, restore separately and reconcile writes since the snapshot before an approved cutover. Repeat ownership, sign-in and mission checks.
