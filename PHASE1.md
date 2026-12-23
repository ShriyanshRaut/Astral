# Phase 1 · Account isolation and task persistence

**24 December 2026 · The owner confirmed persistence and account isolation in a two-account desktop test. Database hardening and production rollout remain pending.**

The branch starts from main at 382095f. The desktop dashboard now uses one Zustand store per authenticated session. Tasks are held in memory and persisted in PostgreSQL. Settings and wallpaper are scoped by account on the current device. The previous shared task caches stay untouched, with no automatic recovery. User identity and browser-local sign-out are available in Settings.

## Live desktop test

The owner confirmed all five steps on the local preview connected to Supabase. Account A created a mission, and the mission survived a refresh. After sign-out, Account B could not see it. Switching back to A restored it. The Google account chooser also worked. The owner then verified GitHub login with the expected profile and confirmed that creation, completion and deletion carried over between two browser profiles on the same account after refresh. This covers the browser workflow. No independent inspection of the hosted row or its owner was performed during this test.

## Changed files

- `src/lib/session.js`, `src/Root.jsx`, `src/lib/supabase.js` and `src/components/AuthModal.jsx` handle session restoration, errors, sign-out and account changes.
- `src/store/useStore.js` scopes reads and writes, paginates, checks server responses and discards work from previous sessions. UUIDs are generated in the browser. Completion checks the last observed update timestamp when available.
- `src/App.jsx`, `src/components/UserProfile.jsx` and `src/components/SyncIndicator.jsx` connect the existing dashboard to account data and expose recovery actions. Daily totals no longer depend on search or filters.
- `tests/auth.test.js`, `tests/store.test.js` and `package.json` add Node tests with the existing dependencies. `.gitignore` and `.env.example` document public configuration.
- `supabase/migrations/20261224000100_harden_task_access.sql` is staged for review only. It limits task grants to authenticated CRUD and explicitly checks the user ID on both sides of updates. It stops if unfamiliar policies exist. It assumes the audited schema. No production schema change or merge to main has been made. The read-only query in `supabase/checks/task_access.sql` shows the live grants, policies, RLS flag and active trigger names without returning user records.

## Test record

- The local Vite preview and existing Vercel homepage both returned HTTP 200. Supabase Auth health returned 200. Google and GitHub sign-in requests returned 302 redirects with the expected Supabase callback. These checks stopped before provider sign-in. The Vercel site still serves the previous version.
- All fourteen tests, lint and the production build passed. Vite flagged the 608.14 kB JavaScript bundle. Updating only development tools in package-lock.json within the existing ranges reduced npm audit findings from 30 to zero. Production dependencies were unchanged and had zero findings throughout.
- The repeatable checks are `npm test`, `npm run lint` and `npm run build`. Fourteen tests cover provider redirects, account changes, session cleanup, OAuth errors, logout failures, cache isolation, pagination, CRUD, failed writes, concurrent operations and scoped bulk deletion.
- In a disposable PostgreSQL test, an unexpected policy stopped the migration and rollback preserved the original grants and policies. With the expected policies, the migration ran twice and preserved two pre-existing fixture rows unchanged. The read-only check returned the expected grants and policies. RLS stayed enabled, anonymous reads and writes were denied, authenticated TRUNCATE privileges were absent, both fixture users could manage their own rows and neither could change the other's data or transfer ownership.
- A separate React integration run used the production-mode bundle in jsdom with synthetic auth callbacks, the installed Supabase SDK and a loopback API backed by that database. A → B → A, refresh, preference isolation, task creation, tags, time, completion, scoped clear, deletion, failed insert recovery and local logout were exercised. A further run covered critical priority, active/done/all filters, tag and text search, calendar dates, reopen, filtered clearing and reciprocal account isolation. All five audio links returned MPEG data for range requests. The simulations did not exercise real provider consent, visual browser rendering, playback, production data or the production trigger.

## Follow-up on multi-tab sign-out

GitHub reported successful Vercel checks for `36552ff` and `ea6b631`. The local preview, production homepage, Supabase Auth health and both provider redirects were rechecked. Branch checks do not establish production deployment.

A local simulation reproduced a second tab showing private missions after the server rejected sign-out. Tabs now listen for the pending sign-out entry in shared browser storage, clear the matching store and show a retry option. A pending sign-out in one account does not block a new account. This depends on storage being available across tabs on the same origin. A failed logout still requires a successful retry to end the session.

The four-tab simulation passed after the fix, including a rejected sign-out and retry. A separate run delayed an A task response until after B signed in. B's dashboard remained isolated. Both used jsdom, synthetic identities and a disposable database. The simultaneous multi-tab case still needs a real browser test.

## Google account selection

After local sign-out, Google could reuse its existing browser session. The login button now requests `prompt=select_account` for Google only. The SDK regression test checks repeated sign-in and the redirect origin. The live Supabase redirect to accounts.google.com included that prompt and the expected callback. GitHub received no prompt. The local simulated sign-out and account switch still passed. The owner then confirmed account selection and switching in the browser.

## Before release

The owner confirmed that neither a backup nor a staging database is available yet. The last hosted audit found extra privileges including TRUNCATE. No database admin session was available for this pass.

1. Run [the read-only check](supabase/checks/task_access.sql) in the Supabase SQL editor and review current role grants, policy expressions, dependencies and triggers. Keep RLS enabled. Do not paste database credentials, backups or personal rows into chat.
2. Follow the [Supabase backup and restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). Store the export privately outside the project and verify restoration in an isolated environment. Use a separate staging instance with the matching schema and synthetic users to validate the migration.
3. After staging validation and approval, apply the migration once in production. Repeat the read-only check. Expect RLS enabled, four owner policies for authenticated users, no anonymous task permissions, authenticated CRUD only and no TRUNCATE or extra grants for either client role. Check the update trigger and verify owner-only operations with controlled accounts. Stop and investigate unexpected results before releasing.
4. Finish real desktop checks for cancellation, expiry, failed sign-out and retry in two tabs, filtered clearing, wallpaper, animations and playback. Confirm the deployed origin is allowed in Supabase Auth. After merging to main, check the deployed commit, production callbacks and task persistence. The branch preview alone does not confirm production.

Offline replay, Realtime and automatic legacy data imports are outside Phase 1.
