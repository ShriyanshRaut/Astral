# Phase 2 · Cloud synchronization

**Local development branch `feature/phase-2-cloud-sync`, based on `fee0c2f`. Hosted verification pending.** Phase 1 has a successful Vercel branch check. Its database migration and production rollout remain pending.

## Behavior

- Returning to a visible tab, restoring it from browser history or reconnecting schedules a read. Related events within 250 ms trigger one refresh. A read waits for an active task operation to finish. Signing out removes listeners and cancels work for the previous account.
- Click the sync indicator to refresh manually. The last confirmed list stays visible if a refresh fails. The dashboard blocks writes until a read succeeds.
- An unfinished draft stays editable during a background read. A save with a missing acknowledgement keeps its draft locked until a successful reload. If the UUID already exists on the server the draft clears, otherwise the user can retry. The app never replays writes automatically. A full page reload still loses unsaved input.
- Single deletions and completion changes check both the observed update timestamp and completion state. When the timestamp is null, the server must still report a null timestamp and matching completion state. If a newer version prevents the operation, refresh and review the current list. Detecting other changes, including a task toggled twice, still depends on the database maintaining updated_at. Bulk clear still checks selected IDs, owner, date and completion.

## Recovery and data integrity

- A delayed insert can commit after a reload. Retrying an unchanged draft in the same session reuses its UUID until the save is confirmed. A changed draft has a fresh UUID. This protection does not survive a page reload or account switch.
- When the exact task count changes between pages, Astral rejects that read and keeps the previous list until a successful retry. Null elements in a stored tag list no longer break search.
- When the browser caches a page for Back or Forward navigation, Astral removes the old dashboard before freezing. Returning starts a fresh session check. As with a full page reload, unsaved inputs are lost on this path. A token refresh after an expiry error schedules a read, never an automatic write. An uncertain insert awaiting a status check still uses the normal draft reconciliation path.

## Verification

Run `npm ci`, `npm test`, `npm run lint` and `npm run build` with the public configuration described in README. Thirty-three automated tests passed in the local checkout. New coverage includes event coalescing, first-load recovery, cleanup, delayed reads, stale deletion and reconciliation of uncertain writes. The build still reports a large JavaScript chunk.

The npm test suite includes a disposable PostgreSQL database through the development dependency PGlite. It applies the project migration twice, compares rows and grants, and verifies rollback on an unexpected policy, anonymous denial, cross-account isolation and legitimate owner operations. The database runs in memory with synthetic roles and requires no hosted database credentials.

Additional tests used a production-mode bundle, simulated desktop tabs in jsdom, the Supabase SDK and a disposable PostgreSQL fixture. Two independent profiles shared one synthetic identity. Focus fetched another profile's insert once, preserved an unsent draft, rejected a stale deletion, loaded an external deletion on reconnect and recovered from a read failure. A deliberately lost acknowledgement after an insert resulted in one stored mission and one POST. Account switching, delayed responses, sign-out retry, date and tag filters, priority and clearing were rechecked. Simulated browser history events hid a cached dashboard immediately, restored the active account and respected sign-out while away. Returning to login re-enabled provider buttons. jsdom cannot perform real provider navigation. Two simultaneous completion attempts produced a single update and a conflict. Both views agreed after refresh. A stale bulk clear preserved a reopened mission. These checks also passed on fixture rows with null timestamps. These separate simulations are outside the npm test suite.

## Desktop feedback

The owner saw missions created in each window appear in both while using Google and GitHub. Settings now lists linked providers and has an expandable Account ID. Matching IDs confirm the windows share one Astral account. The provider names alone do not establish identity. Whether the windows used separate browser profiles and whether changes appeared without refocusing remains unconfirmed.

## Cross-device verification

The owner confirmed that the Android browser retrieved the laptop's test mission and that completion changes synced both ways between the laptop and phone. USB forwarding served the same Phase 2 build to each browser. This verifies cross-device sync with hosted data. Immediate background delivery and a second desktop computer were not tested. The phone was used only as a test client.

## Outage rehearsal and hosted check

A disposable PostgreSQL test and two simulated browser profiles exercised an actual loopback socket interruption after the insert committed. The client displayed an unconfirmed write, then recovered it by UUID without another POST. Simulated offline mode disabled submission, kept the draft and retrieved a second profile's change on reconnect. The owner also completed the Chrome DevTools Offline → No throttling check on the laptop. The screenshot after reconnect showed Synced, one visible test mission and HTTP 200 for the task request. This was a browser-level outage test.

For the hosted timestamp check, create one new mission named `Astral Sync Check 7318`, wait for Synced, then complete it a few seconds later. Run [the read-only check](supabase/checks/verify_task_timestamp.sql) in the project's SQL editor. Expect an enabled trigger, one matching row and “Timestamp advanced”. The query reports no account identifiers or task content. This is evidence of timestamp behavior and trigger configuration. It does not isolate the trigger from other possible writers. After verifying across clients, delete only the test mission you created.

## Remaining checks

1. With a controlled account in two independent desktop profiles, confirm changes appear when returning to the tab, reconnecting and clicking the sync indicator. Test an expired session and simultaneous edits. Verify the hosted update trigger changes timestamps.
2. Optional additional coverage on a second desktop computer. Confirm stale and interrupted operations never transfer data between accounts or silently repeat writes.
3. Resolve remaining Phase 1 rollout checks before release. Keep the previous unowned browser caches untouched. Decide separately whether to add a user-confirmed legacy import or offline write queue. Realtime subscriptions belong to Phase 3 after hosted validation.
