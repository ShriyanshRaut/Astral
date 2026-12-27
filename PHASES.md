# Astral development history

These notes record each phase as it happened. See the [README](README.md) for current setup instructions and release status.

1. [Account isolation and task persistence](#phase-1)
2. [Cloud synchronization](#phase-2)
3. [Live mission updates](#phase-3)
4. [Desktop productivity](#phase-4)
5. [Smart entry](#phase-5)
6. [Focus Mode](#phase-6)
7. [Core mission tools](#phase-7)
8. [Desktop dashboard](#phase-8)
9. [Release readiness](#phase-9)

<a id="phase-1"></a>

## Phase 1 · Account isolation and task persistence

**24 December 2026 · The owner confirmed persistence and account isolation in a two-account desktop test. Database hardening and production rollout remain pending.**

The branch starts from main at 382095f. The desktop dashboard now uses one Zustand store per authenticated session. Tasks are held in memory and persisted in PostgreSQL. Settings and wallpaper are scoped by account on the current device. The previous shared task caches stay untouched, with no automatic recovery. User identity and browser-local sign-out are available in Settings.

### Live desktop test

The owner confirmed all five steps on the local preview connected to Supabase. Account A created a mission, and the mission survived a refresh. After sign-out, Account B could not see it. Switching back to A restored it. The Google account chooser also worked. The owner then verified GitHub login with the expected profile and confirmed that creation, completion and deletion carried over between two browser profiles on the same account after refresh. This covers the browser workflow. No independent inspection of the hosted row or its owner was performed during this test.

### Changed files

- `src/lib/session.js`, `src/Root.jsx`, `src/lib/supabase.js` and `src/components/AuthModal.jsx` handle session restoration, errors, sign-out and account changes.
- `src/store/useStore.js` scopes reads and writes, paginates, checks server responses and discards work from previous sessions. UUIDs are generated in the browser. Completion checks the last observed update timestamp when available.
- `src/App.jsx`, `src/components/UserProfile.jsx` and `src/components/SyncIndicator.jsx` connect the existing dashboard to account data and expose recovery actions. Daily totals no longer depend on search or filters.
- `tests/auth.test.js`, `tests/store.test.js` and `package.json` add Node tests with the existing dependencies. `.gitignore` and `.env.example` document public configuration.
- `supabase/migrations/20261224000100_harden_task_access.sql` is staged for review only. It limits task grants to authenticated CRUD and explicitly checks the user ID on both sides of updates. It stops if unfamiliar policies exist. It assumes the audited schema. No production schema change or merge to main has been made. The read-only query in `supabase/checks/task_access.sql` shows the live grants, policies, RLS flag and active trigger names without returning user records.

### Test record

- The local Vite preview and existing Vercel homepage both returned HTTP 200. Supabase Auth health returned 200. Google and GitHub sign-in requests returned 302 redirects with the expected Supabase callback. These checks stopped before provider sign-in. The Vercel site still serves the previous version.
- All fourteen tests, lint and the production build passed. Vite flagged the 608.14 kB JavaScript bundle. Updating only development tools in package-lock.json within the existing ranges reduced npm audit findings from 30 to zero. Production dependencies were unchanged and had zero findings throughout.
- The repeatable checks are `npm test`, `npm run lint` and `npm run build`. Fourteen tests cover provider redirects, account changes, session cleanup, OAuth errors, logout failures, cache isolation, pagination, CRUD, failed writes, concurrent operations and scoped bulk deletion.
- In a disposable PostgreSQL test, an unexpected policy stopped the migration and rollback preserved the original grants and policies. With the expected policies, the migration ran twice and preserved two pre-existing fixture rows unchanged. The read-only check returned the expected grants and policies. RLS stayed enabled, anonymous reads and writes were denied, authenticated TRUNCATE privileges were absent, both fixture users could manage their own rows and neither could change the other's data or transfer ownership.
- A separate React integration run used the production-mode bundle in jsdom with synthetic auth callbacks, the installed Supabase SDK and a loopback API backed by that database. A → B → A, refresh, preference isolation, task creation, tags, time, completion, scoped clear, deletion, failed insert recovery and local logout were exercised. A further run covered critical priority, active/done/all filters, tag and text search, calendar dates, reopen, filtered clearing and reciprocal account isolation. All five audio links returned MPEG data for range requests. The simulations did not exercise real provider consent, visual browser rendering, playback, production data or the production trigger.

### Follow-up on multi-tab sign-out

GitHub reported successful Vercel checks for `36552ff` and `ea6b631`. The local preview, production homepage, Supabase Auth health and both provider redirects were rechecked. Branch checks do not establish production deployment.

A local simulation reproduced a second tab showing private missions after the server rejected sign-out. Tabs now listen for the pending sign-out entry in shared browser storage, clear the matching store and show a retry option. A pending sign-out in one account does not block a new account. This depends on storage being available across tabs on the same origin. A failed logout still requires a successful retry to end the session.

The four-tab simulation passed after the fix, including a rejected sign-out and retry. A separate run delayed an A task response until after B signed in. B's dashboard remained isolated. Both used jsdom, synthetic identities and a disposable database. The simultaneous multi-tab case still needs a real browser test.

### Google account selection

After local sign-out, Google could reuse its existing browser session. The login button now requests `prompt=select_account` for Google only. The SDK regression test checks repeated sign-in and the redirect origin. The live Supabase redirect to accounts.google.com included that prompt and the expected callback. GitHub received no prompt. The local simulated sign-out and account switch still passed. The owner then confirmed account selection and switching in the browser.

### Before release

The owner confirmed that neither a backup nor a staging database is available yet. The last hosted audit found extra privileges including TRUNCATE. No database admin session was available for this pass.

1. Run [the read-only check](supabase/checks/task_access.sql) in the Supabase SQL editor and review current role grants, policy expressions, dependencies and triggers. Keep RLS enabled. Do not paste database credentials, backups or personal rows into chat.
2. Follow the [Supabase backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). Store the export privately outside the project and verify restoration in an isolated environment. Use a separate staging instance with the matching schema and synthetic users to validate the migration.
3. After staging validation and approval, apply the migration once in production. Repeat the read-only check. Expect RLS enabled, four owner policies for authenticated users, no anonymous task permissions, authenticated CRUD only and no TRUNCATE or extra grants for either client role. Check the update trigger and verify owner-only operations with controlled accounts. Stop and investigate unexpected results before releasing.
4. Finish real desktop checks for cancellation, expiry, failed sign-out and retry in two tabs, filtered clearing, wallpaper, animations and playback. Confirm the deployed origin is allowed in Supabase Auth. After merging to main, check the deployed commit, production callbacks and task persistence. The branch preview alone does not confirm production.

Offline replay, Realtime and automatic legacy data imports are outside Phase 1.

<a id="phase-2"></a>

## Phase 2 · Cloud synchronization

**Local development branch `feature/phase-2-cloud-sync`, based on `fee0c2f`. The three planned live sync checks passed.** Phase 1 has a successful Vercel branch check. Its database migration and production rollout remain pending.

### Behavior

- Returning to a visible tab, restoring it from browser history or reconnecting schedules a read. Related events within 250 ms trigger one refresh. A read waits for an active task operation to finish. Signing out removes listeners and cancels work for the previous account.
- Click the sync indicator to refresh manually. The last confirmed list stays visible if a refresh fails. The dashboard blocks writes until a read succeeds.
- An unfinished draft stays editable during a background read. A save with a missing acknowledgement keeps its draft locked until a successful reload. If the UUID already exists on the server the draft clears, otherwise the user can retry. The app never replays writes automatically. A full page reload still loses unsaved input.
- Single deletions and completion changes check both the observed update timestamp and completion state. When the timestamp is null, the server must still report a null timestamp and matching completion state. If a newer version prevents the operation, refresh and review the current list. Detecting other changes, including a task toggled twice, still depends on the database maintaining updated_at. Bulk clear still checks selected IDs, owner, date and completion.

### Recovery and data integrity

- A delayed insert can commit after a reload. Retrying an unchanged draft in the same session reuses its UUID until the save is confirmed. A changed draft has a fresh UUID. This protection does not survive a page reload or account switch.
- When the exact task count changes between pages, Astral rejects that read and keeps the previous list until a successful retry. Null elements in a stored tag list no longer break search.
- When the browser caches a page for Back or Forward navigation, Astral removes the old dashboard before freezing. Returning starts a fresh session check. As with a full page reload, unsaved inputs are lost on this path. A token refresh after an expiry error schedules a read, never an automatic write. An uncertain insert awaiting a status check still uses the normal draft reconciliation path.

### Verification

Run `npm ci`, `npm test`, `npm run lint` and `npm run build` with the public configuration described in README. Thirty-three automated tests passed in the local checkout. New coverage includes event coalescing, first-load recovery, cleanup, delayed reads, stale deletion and reconciliation of uncertain writes. The build still reports a large JavaScript chunk.

The npm test suite includes a disposable PostgreSQL database through the development dependency PGlite. It applies the project migration twice, compares rows and grants, and verifies rollback on an unexpected policy, anonymous denial, cross-account isolation and legitimate owner operations. The database runs in memory with synthetic roles and requires no hosted database credentials.

Additional tests used a production-mode bundle, simulated desktop tabs in jsdom, the Supabase SDK and a disposable PostgreSQL fixture. Two independent profiles shared one synthetic identity. Focus fetched another profile's insert once, preserved an unsent draft, rejected a stale deletion, loaded an external deletion on reconnect and recovered from a read failure. A deliberately lost acknowledgement after an insert resulted in one stored mission and one POST. Account switching, delayed responses, sign-out retry, date and tag filters, priority and clearing were rechecked. Simulated browser history events hid a cached dashboard immediately, restored the active account and respected sign-out while away. Returning to login re-enabled provider buttons. jsdom cannot perform real provider navigation. Two simultaneous completion attempts produced a single update and a conflict. Both views agreed after refresh. A stale bulk clear preserved a reopened mission. These checks also passed on fixture rows with null timestamps. These separate simulations are outside the npm test suite.

### Desktop feedback

The owner saw missions created in each window appear in both while using Google and GitHub. Settings now lists linked providers and has an expandable Account ID. Matching IDs confirm the windows share one Astral account. The provider names alone do not establish identity. Whether the windows used separate browser profiles and whether changes appeared without refocusing remains unconfirmed.

### Cross-device verification

The owner confirmed that the Android browser retrieved the laptop's test mission and that completion changes synced both ways between the laptop and phone. USB forwarding served the same Phase 2 build to each browser. This verifies cross-device sync with hosted data. Immediate background delivery and a second desktop computer were not tested. The phone was used only as a test client.

### Outage rehearsal and hosted check

A disposable PostgreSQL test and two simulated browser profiles exercised an actual loopback socket interruption after the insert committed. The client displayed an unconfirmed write, then recovered it by UUID without another POST. Simulated offline mode disabled submission, kept the draft and retrieved a second profile's change on reconnect. The owner also completed the Chrome DevTools Offline → No throttling check on the laptop. The screenshot after reconnect showed Synced, one visible test mission and HTTP 200 for the task request. This was a browser-level outage test.

The owner ran a read-only query in the hosted Supabase SQL Editor. For `Astral Sync Check 7318`, the screenshot showed `trigger_enabled=true`, `matching_rows=1`, `completed=true` and `timestamp_advanced=true`. The update trigger was enabled and the completed row had a later update time than creation time. This verifies the expected behavior without isolating the trigger from every possible writer. The [read-only check](supabase/checks/verify_task_timestamp.sql) tests equivalent conditions.

### Before release

The planned reconnect, cross-device and hosted timestamp checks passed. Phase 3 can proceed on a separate development branch. Additional desktop checks for expired sessions, simultaneous edits and manual refresh remain worthwhile. Complete the Phase 1 backup, staging validation, permissions migration and production rollout checks before release. Keep unowned legacy browser caches untouched.

<a id="phase-3"></a>

## Phase 3 · Live mission updates

Branch `feature/phase-3-realtime` starts at Phase 2 commit `3f97519`. Same-browser updates are enabled locally. Staging broadcasts are installed and verified across browser sessions. Physical cross-device verification passed on staging. Production rollout is pending.

### Local behavior

- After a confirmed task write, a BroadcastChannel tells other windows in the same origin, account and browser profile to refresh. No task content travels over the channel.
- When enabled, a private Supabase channel listens on `astral:tasks:<user id>`. A database statement emits a random change ID per affected owner, including on bulk deletion. The client remembers the last 128 IDs and ignores duplicates. It never renders a message payload as a task.
- Signals within 250 ms share a read. An active save finishes first. Hidden tabs catch up when visible. A new subscription or reconnect requests a fresh snapshot. This approach trades a full owner-scoped read for simpler reconciliation. Echoes outside that window may cause another read.
- Sign-out, account changes and cached navigation cancel timers and dispose subscriptions. On channel failure, retry starts at two seconds and backs off to one minute. Focus, reconnect and manual refresh still work. Live means the private channel joined. It does not prove the database trigger delivered an event.

### Verification

All automated tests, lint and production build passed. Vite flagged the 612.32 kB minified JS bundle. Tests include a simulated Realtime schema in disposable PostgreSQL. They check the preflight, migration repeatability, account boundaries, client insert denial, grouped changes and failed delivery. Extra local checks used a loopback WebSocket server with the installed SDK and a two-window jsdom test. These verified reconnect, duplicate suppression, channel cleanup and propagation of inserts, completion, bulk clear, deletion and sign-out. No hosted data or schema changed during these tests.

The owner confirmed that a mission appeared in the second visible Chrome window without switching focus or refreshing. This verifies same-profile mission creation.

On 2026-12-24 the owner ran the read-only readiness check on production. Both RLS flags were true, both Realtime helper signatures were present, and the query found zero other permissive policies in scope and zero enabled Astral broadcast triggers. These results establish the production baseline. The owner subsequently shared the same six expected results from Astral-Staging after initialization. The owner confirmed all five [staging access checks](supabase/checks/staging_access.sql) passed. The staging bundle inserts the [bootstrap guard](supabase/staging/broadcast_guard.sql) immediately after BEGIN in the broadcast migration and appends the readiness query. The Astral-Staging result after installation showed four true flags, zero policies to review and three active Astral triggers.

The owner confirmed live creation, completion and deletion between regular and Incognito windows on localhost:5174 using the same staging account without refreshing or focusing the receiving window. The owner also confirmed that two distinct staging accounts each displayed only their own mission after refresh with both windows Live. This checks visible mission isolation. The owner confirmed that after going offline and reconnecting, the missed mission appeared once without a reload, both windows displayed Synced and Live, and a subsequent mission synced. The staging check passed on December 24, 2026. The signed-in account joined its own private channel and Supabase denied a randomly generated non-owner topic.

The owner confirmed all four laptop and Android checks on staging with the same account and no manual refresh. A mission created on the laptop appeared on Android, completion on Android synced to the laptop, deletion on the laptop removed it from Android, and a mission created on Android appeared on the laptop.

### Hosted rollout

For a brand-new staging project only, run [empty project setup](supabase/staging/empty_project.sql) followed by [task access](supabase/migrations/20261224000100_harden_task_access.sql). Verify [grants and policies](supabase/checks/task_access.sql) before enabling broadcasts. Never run the empty project setup on production.

1. Preserve the [Phase 1 backup and staging requirements](#phase-1). Use a separate staging project and controlled identities. Run [the read-only preflight](supabase/checks/realtime_readiness.sql). Expect four true flags, zero unrelated permissive policies and zero Astral triggers before setup. Stop for review if any prerequisite is missing or an existing policy needs review. Do not remove unrelated policies.
2. After task ownership protections are validated, review and apply [the private broadcast migration](supabase/migrations/20261224000200_private_task_broadcast.sql) in staging. Check for three enabled triggers. The migration does not add tasks to a publication. It uses [Supabase Broadcast](https://supabase.com/docs/guides/realtime/broadcast) and [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization).
3. Configure the staging public URL and anon key and set `VITE_ASTRAL_REALTIME=true` in the staging build. Restart Vite or rebuild. Never put a service-role key in Vite. Open two different browser profiles with the same account. Wait for Live and test in both directions without changing focus. Check a second account cannot subscribe to the first account's topic. Test disconnect, reconnect, account switch, batch clearing and deletion. Confirm grants, triggers and message delivery using the hosted service.
4. To disable client subscriptions, set the flag to false and rebuild. Database triggers remain installed until separately removed. Keep production disabled pending review and verified staging results.

### Local staging sign-in

Use a dedicated worktree with the staging URL and publishable key in the ignored .env.staging.local file, following .env.example with VITE_ASTRAL_REALTIME=true. Run `npm run dev -- --mode staging --host localhost --port 5174 --strictPort`. Only the staging dev server shows email/password login for a confirmed test user. The staging Auth settings reported email enabled and both OAuth providers disabled. Keep credentials out of logs and Git. Test delivery across separate profiles to exclude same-profile BroadcastChannel updates.

#### Check private channel access

While signed in on the laptop, open [the staging check](http://localhost:5174/staging-check.html) in a separate tab. The page verifies the current user, joins and leaves the owner's private channel, then requests a channel with a random unrelated UUID. It sends no broadcasts and fetches no missions. A pass requires an explicit authorization denial and the same verified user at the end. The random topic checks the non-owner rule without using another person's identifier. A timeout or network error is inconclusive. If the unrelated join succeeds, keep production broadcasts disabled and inspect the Realtime policies. The page is excluded from the production build.

<a id="phase-4"></a>

## Phase 4 · Desktop productivity

Local branch `feature/phase-4-productivity` builds on Phase 3 commit `437d6b2`. No schema changes are needed.

### What changed

- Orbit calendar shows Monday through Sunday. Week arrows preserve the selected weekday. Today returns to the current local date.
- Weekly breakdown shows completion by scheduled date, days with completed missions, goal days and the previous week's totals. Counts include all retained missions regardless of list filters. Moving, reopening, deleting or clearing missions changes the totals. The current goal applies across the week. There is no historical completion timestamp.
- The current streak counts consecutive local dates with a completed mission. Forgiving mode lets an unfinished today keep yesterday's streak.
- Use the calendar icon on an active mission to change its scheduled date and optional local time. Saving selects the destination day and clears list filters. Concurrent changes require a reload. Sorting and tag filters leave stored task order and existing labels intact.
- Today's due and past-due counts link to today's active missions. Settings → Due reminders is opt-in per account and browser profile. It uses the browser's local clock and groups reminders for the same minute. Notification text excludes mission details. Other tabs with reminders enabled may refresh while hidden to pick up changes. Browser throttling, sleep, connection loss and closing the app can prevent delivery. No push service is installed.

### Verification

56 tests passed with Node in Asia/Kolkata. The scheduling and productivity tests also passed in America/New_York. Lint and a production build using fixture configuration passed. Vite warned about a 623.77 kB minified JS chunk. Simulated browser checks covered navigation, totals, moving a mission, clearing its time and a mock notification.

### Remaining staging checks

1. Use two independent sessions on the same staging test account. Create an active test mission. Move it to tomorrow, select tomorrow in the other session and confirm its time without reloading.
2. Check the weekly breakdown against the test mission, toggle its completion and verify both totals. Reopen the mission to edit it again.
3. In one browser profile, enable Due reminders if desired. Set the test mission for today two minutes ahead. Leave Astral open and synced. Verify one generic notification and the due indicator. Turn off reminders if desired.
4. Keep production unchanged until staging review and release approval.

### Staging follow-up

The owner confirmed a date change across sessions. The time was unclear and no desktop notification was confirmed. Mission cards now show a due time or “No time set” below the title. The schedule dialog offers “In 2 minutes” using the local clock. Settings shows browser permission status and an immediate test when reminders are on. This test does not count as a scheduled notification.

57 tests, lint and the fixture build passed. Two simulated windows verified time display, the shortcut, and mock notification delivery. Live time sync and Ubuntu banner delivery still need confirmation.

### Reminder sound

With due reminders enabled, the Reminder sound switch defaults to On. The app plays one amplified bell per due minute, independently of ambient music. Astral requests a silent desktop banner when browser audio is available to avoid a second tone. Turning Reminder sound off silences both. The test button uses the same bell without consuming the scheduled reminder. Sound preferences are scoped to the signed-in account and browser. Muted tabs, site autoplay restrictions and system audio settings can prevent playback.

The original bell, edited single ring and attribution ship together in public/astral-reminder.ogg, public/astral-reminder-single.ogg and public/astral-reminder.LICENSE.txt.

### Staging reminder verification

The user confirmed a scheduled desktop banner and a single audible bell on Ubuntu after the final sound adjustment. The 64-test suite, lint and build passed. Cross-window date changes were observed live. The exact rescheduled time was checked in simulated windows only.

<a id="phase-5"></a>

## Phase 5 · Smart entry

The first increment adds an optional browser-side parser. It runs locally with no model, new service, schema change or network request. The existing Supabase task write handles saving.

1. Turn on **Smart entry** above the new mission field.
2. Type `Study DSA tomorrow at 6pm #Study !high`.
3. Review the suggested title, date, priority, time and tags. **Apply fields** or Enter fills the draft. Smart entry stays on for the next mission. Editing the title reopens the preview.
4. Adjust the fields or calendar as needed, then choose **Add task** to save. Ordinary entry preserves the text you type.

Use trailing instructions separated by spaces. Dates can be today, tomorrow, a full weekday name or YYYY-MM-DD. Weekdays mean the next occurrence after today. Date and time follow the browser's local clock. Relative times such as `Take a break in 20 minutes` or `Review in 2 hours #Work` use the current local clock, even when another day is selected. The preview updates each minute until you apply the fields. For ordinary clock times, omitting a date keeps the selected calendar date. Times take the form `at 6pm`, `at 6:30 pm` or `at 18:30`. Priorities are !low, !medium, !high and !critical. Tags such as #Work and #Deep-focus merge with the tag field. Numeric references such as #1 stay in the title.

This parser handles a limited grammar. Check the preview for unrecognized text. It does not interpret recurring schedules or arbitrary sentences.

Local checks passed for parsing, draft-only application, a single simulated save and plain-text entry. A live staging save remains to be verified.

### Suggested times

In the ordinary draft or after Apply fields, choose **Suggest times**. Pick one of up to three local times to fill the draft. Only **Add task** saves it. Suggestions use quarter-hour increments, leave five minutes of lead time and stay at least 30 minutes from active timed missions across all dates and filters. They favor the entered time, the current time today or 09:00 on future dates. These are reminder times. Astral has no information about mission duration or external calendars.

The user confirmed Smart entry works. The suggested-time preview and single save passed a simulated browser check. Live verification of suggested times remains open.

### Productivity insights

Open **Orbit calendar → Productivity insights**. The four rows show weeks by Monday start date. The current week compares Monday through today across all four weeks. Past weeks use all seven days. Future weeks show workload only. A dash means no missions were scheduled in that period. Percentage point changes compare the two most recent displayed rates.

The full-week workload highlights all days tied for the most unfinished missions. Selecting one clears search and tag filters and opens that day's active list. Counts reflect the current status of missions by scheduled date, including reschedules. Cleared missions disappear from the figures. No completion history or extra database writes are required.

### Daily summary

The collapsible summary above the mission list follows the selected calendar day. It uses all missions scheduled for that date, including those hidden by search, tags or status filters. It shows progress toward the daily goal, counts of open missions by timing, and the next timed mission. **View open** clears search and tags and selects Active.

The recap names finished and open missions even when none have a due time. Each group lists up to five titles with a length limit, then counts any extras. The summary reflects the current status of retained missions. Completing, clearing or moving a mission updates the summary for its scheduled date. Astral does not record the actual completion date. The summary uses local time and existing synced data without additional requests, database changes or AI services.

### Ask Astral

Open **Ask Astral** above Daily summary. The chat reads the selected day's synced missions and daily goal, including missions hidden by filters. Try “Plan 45 minutes”, “Start with DBMS”, “What next?” or “Show deadlines”. Responses are advisory. Chat has no store mutation methods. Closing the dialog, changing days or switching accounts discards the conversation. Saved priorities and manual sorting remain available.

Summary and deadline answers come from mission data. Session plans use saved priorities to divide whole minutes across open missions. Critical, high, medium and low receive weights of 5, 4, 3 and 2. Earlier due times break priority ties. An explicit starting mission can change the order. Each block includes a concrete action, and “What next?” keeps the allocated time. Other questions can use an available local browser language model. MiniLM matches the question and up to 128 open mission titles and tags to guided planning steps. These are suggested time blocks, not duration predictions. Basic templates work if the model cannot load. Chat does not send questions to a hosted AI API.

The dev and build scripts prepare a pinned MiniLM export and tokenizer with SHA-256 verification under public/models. See public/models/NOTICE.txt for the source and license. Run npm run model:prepare to provision manually or set ASTRAL_SKIP_MODEL_DOWNLOAD=1 to skip automatic provisioning. The browser requests about 39 MB of local model and runtime assets on first use of guided planning before compression and caching. No database migration or API key is required.

Validation includes the selected date, completion, time budgets, follow-ups, chat reset and the bundled MiniLM worker with simulated missions. The native browser model and signed-in staging flow still need live verification.

<a id="phase-6"></a>

## Phase 6 · Focus Mode

Open Focus Mode beside Ask Astral. Select an open mission on the calendar date or choose Free focus. The subject defaults to the mission title. Reuse a subject across missions to group their time. Work lasts 1–180 minutes and breaks last 1–60 minutes. Defaults are 25 and 5.

The clock fills the viewport. The expand button requests browser full screen where available. Returning to the dashboard leaves the clock running. Finish early saves whole seconds of active work. Finishing a round leaves mission completion under your control. A completed round starts a break automatically. The next work round requires a click.

Keep Astral open for alerts. In-app notices appear at both boundaries. The bell respects the sound preference and desktop notifications require enabled due reminders and browser permission. Suspended tabs can delay alerts. The timer reconciles elapsed time on resume or reload and skips stale sounds. Time away counts until the scheduled end unless you pause first.

Orbit calendar → Focus history shows the displayed week's sessions and totals grouped by subject. The entire round counts toward the local date when it ended. Ask Astral → Focus advice uses the past seven days, typical finished round length and time logged on equally urgent open missions.

The active timer, duration settings, mission IDs and subject labels use account-specific local storage on this browser and origin. This includes mission titles used as subjects. The history survives task deletion and sign-out. Choose Check history on the idle timer to review all sessions by date and subject. Clear focus history is available there after confirmation. Back to timer preserves your draft. There is no cross-device focus sync or Supabase schema change.

### Analytics

Open Analytics beside Settings. Monthly bars select a day. Yearly bars open the chosen month. Switch between mission counts and focus time. Select a day on the annual heatmap to review the local time of individual completions and focus sessions. Arrow keys move one day vertically and one week horizontally. Each completed mission or 25 minutes of focus adds one heatmap unit.

The current month or year compares with the same elapsed part of the previous period, clamped to the last available date. Past reports compare full periods. Active days include either kind of activity. Top days use completion counts, then focus time. Subjects use finished focus rounds, then time spent, including early finishes.

A confirmed completion saves an account-scoped mission ID and timestamp in this browser, using the timestamp returned by the update or the local confirmation time if missing. Reopening here retracts the entry. Clearing a finished task retains the timestamp without storing its title. Older completed rows and completions made in other browser profiles have no reliable local timestamp and are excluded. This differs from the existing scheduled-date breakdown. Clearing site data removes local analytics and focus history.

<a id="phase-7"></a>

## Phase 7 · Core mission tools

Use the pencil on a mission to change its title, date, time, priority or tags. Press N to focus the new mission field or / to search when outside a dialog or text field. Settings → Mission data exports a JSON file and previews imports. Confirming adds only new missions to the signed-in account. Exact duplicates are skipped. The export excludes Trash, account IDs and local analytics. Treat exported files as private.

### Staging rollout

1. In Astral-Staging, open SQL Editor and run [the mission tools migration](supabase/migrations/20261227000100_mission_tools.sql). It adds columns to the existing tasks table, a unique successor index, and a completion trigger. It preserves existing task content and ownership policies. Test on staging before any production rollout.
2. Reload the Phase 7 preview. Create a disposable mission if the list is empty. Open its pencil, add notes and two checklist steps and choose Daily. Save and check a step. Refresh to verify persistence.
3. Complete it and check tomorrow for exactly one copy with unchecked steps. Reopen and complete the original again. The successor should still appear only once. Reopening does not cancel an existing future mission. Change repeat on the next open mission to end the series. Repeats advance from the scheduled date by one occurrence. Weekdays skip weekends and monthly repeats preserve the day when possible.
4. Delete the new mission and try Undo. Delete it again and use Trash → Restore. Clear done also moves missions to Trash. Permanent removal needs confirmation. Old clients do not recognize archived rows, so upgrade all clients before using Trash.
5. Test a second account and confirm only its own missions appear. Test a second tab with the same account and verify edits propagate. Recheck import previews and confirm that exporting and reimporting the same list adds no duplicates.

Before the migration, basic edits and JSON transfer for ordinary missions work. Deletion and Clear done explicitly ask before permanent removal. The editor indicates which tools require the database update. Imported notes, repeats and checklists require the migration. A mission export is not a database backup.

### Validation

The automated suite runs the migration twice in disposable PostgreSQL, exercises ownership policies and recurrence boundaries, and checks store updates and JSON validation.

On 27 December 2026, the project owner confirmed all three migration checks passed on Astral-Staging and reported success after testing mission editing, notes, daily recurrence, checklist reset and Trash restoration. The local suite passed 107 tests. Live cross-account, second-tab and JSON round-trip checks for Phase 7 remain unconfirmed.

<a id="phase-8"></a>

## Phase 8 · Desktop dashboard

The centered workspace grows to 1560 CSS pixels. Calendar and entry stay on the left, with search, filters and missions on the right. Narrow windows stack the panels below 866 pixels.

Press **?** for the optional guide, **N** to focus the new mission field and **/** to search. Shortcuts pause while typing or using a dialog. Press Escape to dismiss the guide. Settings includes reduced effects.

Search and sorting apply to the whole selected day before pagination. Each page contains up to 30 missions. Clear done applies only to the current page. Daily totals still cover the full day.

The dashboard loads after sign-in. The initial HTML offers a reload link if startup stalls. A render failure shows a recovery screen.

### Verification

Run `npm test`, `npm run lint` and `npm run build`. With a staging account, open the guide, focus the new mission field, search, open settings and check keyboard focus. Check a day with over 30 missions for page navigation and filter changes.

Local checks used synthetic missions in headless Chrome at 880, 960, 1366 and 1920 pixels and Firefox at 1440 pixels. Simulated interactions covered the guide, settings, paging, mission edits, Trash, focus and reports. Live sign-in and production deployment are separate release checks.

<a id="phase-9"></a>

## Phase 9 · Release readiness

### Production progress · 27 December 2026

The operator confirmed all three production migrations committed in order. The final inventory showed six mission fields, one recurrence trigger, a valid unique successor index, three broadcast triggers, the timestamp trigger and four task policies. Both row security flags were enabled. Anonymous task privileges were absent and authenticated privileges were limited to CRUD. The migrations preserved the three existing missions, including one completed mission.

The operator verified the encrypted archive by restoring core records into isolated PostgreSQL 17 and rehearsing migrations there with simulated Realtime helpers. Full hosted disaster recovery remains untested.

A local release preview was built against production with Realtime enabled. Both OAuth providers reported enabled. The operator reported that the production-connected localhost preview passed the sign-in, mission visibility, Live indicator, editing, checklist, Trash and cross-profile sync checks. Private channel denial was tested on staging. Production channel denial, deployment configuration, rollback target and public URL verification remain open.

### Local evidence

Run `npm run lint`, `npm test` and `npm run build`. The [database rehearsal](tests/database.test.js) snapshots a disposable PostgreSQL instance, restores it, applies the three migrations, checks ownership, recurrence and private messages, and restores again from the original snapshot. Supabase Auth and Realtime use local stand-ins. This covers the migration sequence but leaves hosted recovery unverified.

### Before releasing

1. Record the current deployment ID, source commit, environment settings and rollback target privately. Confirm a maintenance window that prevents writes from existing clients. Keep writes paused until migration checks pass.
2. In the production SQL editor run the read-only [inventory](supabase/checks/release_inventory.sql), [access report](supabase/checks/task_access.sql) and [Realtime check](supabase/checks/realtime_readiness.sql). Investigate missing owners, unexpected grants or policies, disabled row security, a missing timestamp trigger or partial migrations before continuing.
3. Follow the [Supabase backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore) for the hosted project. Keep the backup encrypted outside Git. Verify the backup covers the user identities referenced by missions. Restore into a separate restricted recovery environment with outbound integrations disabled. Preserve the existing staging project. Compare reports with the source snapshot and compare actual mission records privately. Counts alone cannot verify content. Record the backup time, restore duration, verification result and recovery point.
4. Rehearse on the restored copy first. Review which migrations are already present. Apply only missing migrations in order, checking each transaction before moving on.
   - [Task access](supabase/migrations/20261224000100_harden_task_access.sql)
   - [Private broadcasts](supabase/migrations/20261224000200_private_task_broadcast.sql)
   - [Mission tools](supabase/migrations/20261227000100_mission_tools.sql)
5. Repeat all three reports. Expect unchanged mission, owner and completion totals, zero missing owners, four authenticated owner policies, no anonymous access, authenticated CRUD only, six tool fields, one timestamp trigger, one recurrence trigger, three broadcast triggers and a valid unique successor index. Review policy expressions as well as counts. Expect zero unrelated permissive Realtime policies. Test with two controlled accounts.
6. After production approval, take a fresh verified backup if writes resumed, then repeat the reviewed migration sequence and checks on production. Never run the empty staging setup there.

### Build and verify

Set `ASTRAL_PRODUCTION_REF` independently from the production project dashboard. Set `VITE_SUPABASE_URL` to the matching HTTPS project origin and `VITE_SUPABASE_ANON_KEY` to its public key. After staging authorization and production-connected preview checks, Vercel production defaults to the verified Seoul project reference and enables private broadcasts. Set `VITE_ASTRAL_REALTIME=false` explicitly and rebuild to disable subscriptions. Preview builds do not inherit these defaults. Vite checks release configuration when `VERCEL_ENV=production` or `ASTRAL_RELEASE=1`. Set the latter explicitly on production hosts that omit the former. Local Linux release check with production settings supplied separately:

```sh
ASTRAL_RELEASE=1 npm run build
```

This checks configuration format and project origin. A publishable key still needs a live connection test. Ordinary local builds and staging previews remain independent.

Confirm the exact app origin in Supabase Auth. Test Google and GitHub login, cancellation, refresh, sign-out and account switching. Verify mission creation, rescheduling, completion, recurrence, Trash and restore using disposable records. Verify another account cannot see the records. Test offline recovery and cross-profile refresh. Enable Realtime in a new build only after checking private channel authorization. Verify the served commit, browser console, keyboard navigation, reminders and focus history in Chrome and Firefox.

### Rollback

If a database step fails, stop and inspect the reports. Each migration commits separately. Keep writes paused while reconciling earlier steps. If the browser release fails, restore the recorded compatible deployment and its settings. Check that older clients respect Trash before resuming writes. Disable the Realtime flag and rebuild for subscription failures. Avoid dropping columns or restoring over live data. If data recovery is needed, preserve the current state, restore separately and reconcile writes since the snapshot before an approved cutover. Repeat ownership, sign-in and mission checks.
