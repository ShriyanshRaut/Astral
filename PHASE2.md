# Phase 2 · Cloud synchronization

**Local development branch `feature/phase-2-cloud-sync`, based on `fee0c2f`. Hosted verification pending.** Phase 1 has a successful Vercel branch check. Its database migration and production rollout remain pending.

## Behavior

- Returning to a visible tab, restoring it from browser history or reconnecting schedules a read. Related events within 250 ms trigger one refresh. A read waits for an active task operation to finish. Signing out removes listeners and cancels work for the previous account.
- Click the sync indicator to refresh manually. The last confirmed list stays visible if a refresh fails. The dashboard blocks writes until a read succeeds.
- An unfinished draft stays editable during a background read. A save with a missing acknowledgement keeps its draft locked until a successful reload. If the UUID already exists on the server the draft clears, otherwise the user can retry. The app never replays writes automatically. A full page reload still loses unsaved input.
- A single deletion now checks the last observed update timestamp when available, as completion changes already do. If a newer version prevents the operation, refresh and review the current list. This depends on the database maintaining updated_at. Bulk clear still checks selected IDs, owner, date and completion.

## Verification

Run `npm ci`, `npm test`, `npm run lint` and `npm run build` with the public configuration described in README. Twenty automated tests passed in the local checkout. New coverage includes event coalescing, first-load recovery, cleanup, delayed reads, stale deletion and reconciliation of uncertain writes. The build still reports a large JavaScript chunk.

Additional tests used a production-mode bundle, simulated desktop tabs in jsdom, the Supabase SDK and a disposable PostgreSQL fixture. Two independent profiles shared one synthetic identity. Focus fetched another profile's insert once, preserved an unsent draft, rejected a stale deletion, loaded an external deletion on reconnect and recovered from a read failure. A deliberately lost acknowledgement after an insert resulted in one stored mission and one POST. Account switching, delayed responses, sign-out retry, date and tag filters, priority and clearing were rechecked. These separate simulations are outside the npm test suite.

## Remaining checks

1. With a controlled account in two independent desktop profiles, confirm changes appear when returning to the tab, reconnecting and clicking the sync indicator. Test an expired session and simultaneous edits. Verify the hosted update trigger changes timestamps.
2. Check behavior across two desktop computers. Confirm stale and interrupted operations never transfer data between accounts or silently repeat writes.
3. Resolve remaining Phase 1 rollout checks before release. Keep the previous unowned browser caches untouched. Decide separately whether to add a user-confirmed legacy import or offline write queue. Realtime subscriptions belong to Phase 3 after hosted validation.
