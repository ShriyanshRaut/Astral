# Phase 1 · Account isolation and task persistence

**24 December 2026 · The owner confirmed persistence and account isolation in a two-account desktop test. Database hardening and production rollout remain pending.**

The branch starts from main at 382095f. The desktop dashboard now uses one Zustand store per authenticated session. Tasks are held in memory and persisted in PostgreSQL. Settings and wallpaper are scoped by account on the current device. The previous shared task caches stay untouched, with no automatic recovery. User identity and browser-local sign-out are available in Settings.

## Live desktop test

The owner confirmed all five steps on the local preview connected to Supabase. Account A created a mission, and the mission survived a refresh. After sign-out, Account B could not see it. Switching back to A restored it. The Google account chooser also worked. This covers the browser workflow. No independent inspection of the hosted row or its owner was performed during this test.

## Changed files

- `src/lib/session.js`, `src/Root.jsx`, `src/lib/supabase.js` and `src/components/AuthModal.jsx` handle session restoration, errors, sign-out and account changes.
- `src/store/useStore.js` scopes reads and writes, paginates, checks server responses and discards work from previous sessions. UUIDs are generated in the browser. Completion checks the last observed update timestamp when available.
- `src/App.jsx`, `src/components/UserProfile.jsx` and `src/components/SyncIndicator.jsx` connect the existing dashboard to account data and expose recovery actions. Daily totals no longer depend on search or filters.
- `tests/auth.test.js`, `tests/store.test.js` and `package.json` add Node tests with the existing dependencies. `.gitignore` and `.env.example` document public configuration.
- `supabase/migrations/20261224000100_harden_task_access.sql` is staged for review only. It limits task grants to authenticated CRUD and explicitly checks the user ID on both sides of updates. It stops if unfamiliar policies exist. It assumes the audited schema. No hosted database or deployment change has been made.

## Test record

- The local Vite preview and existing Vercel homepage both returned HTTP 200. Supabase Auth health returned 200. Google and GitHub sign-in requests returned 302 redirects with the expected Supabase callback. These checks stopped before provider sign-in. The Vercel site still serves the previous version.
- All fourteen tests, lint and the production build passed. Vite flagged the 613.11 kB JavaScript bundle, and Browserslist reported outdated data.
- The repeatable checks are `npm test`, `npm run lint` and `npm run build`. Fourteen tests cover provider redirects, account changes, session cleanup, OAuth errors, logout failures, cache isolation, pagination, CRUD, failed writes, concurrent operations and scoped bulk deletion.
- In a disposable PostgreSQL test, an unexpected policy stopped the migration and rollback preserved the original grants and policies. With the expected policies, the migration ran twice. RLS stayed enabled, anonymous reads and writes were denied, authenticated TRUNCATE privileges were absent, both fixture users could manage their own rows and neither could change the other's data or transfer ownership.
- A separate React integration run used the production-mode bundle in jsdom with synthetic auth callbacks, the installed Supabase SDK and a loopback API backed by that database. A → B → A, refresh, preference isolation, task creation, tags, time, completion, scoped clear, deletion, failed insert recovery and local logout were exercised. No real provider consent, visual browser rendering, production data or production trigger was involved.

## Follow-up on multi-tab sign-out

GitHub reported a successful Vercel check for `36552ff`. The local preview, production homepage, Supabase Auth health and both provider redirects were rechecked. The Vercel check covers the earlier commit only.

A local simulation reproduced a second tab showing private missions after the server rejected sign-out. Tabs now listen for the pending sign-out entry in shared browser storage, clear the matching store and show a retry option. A pending sign-out in one account does not block a new account. This depends on storage being available across tabs on the same origin. A failed logout still requires a successful retry to end the session.

The four-tab simulation passed after the fix, including a rejected sign-out and retry. A separate run delayed an A task response until after B signed in. B's dashboard remained isolated. Both used jsdom, synthetic identities and a disposable database. The simultaneous multi-tab case still needs a real browser test.

## Google account selection

After local sign-out, Google could reuse its existing browser session. The login button now requests `prompt=select_account` for Google only. The SDK regression test checks repeated sign-in and the redirect origin. The live Supabase redirect to accounts.google.com included that prompt and the expected callback. GitHub received no prompt. The local simulated sign-out and account switch still passed. The owner then confirmed account selection and switching in the browser.

## Before release

1. Complete a GitHub sign-in. Verify callback failure, expiry, an offline sign-out and retry. Test two tabs, including switching identities during a slow request.
2. Verify the stored owner in Supabase and read the test mission from an independent browser profile. Check the reverse direction with a test mission created by B. Verify completion, deletion and date-scoped clearing against stored rows.
3. Review existing grants, extra policies and dependencies. Back up the database and validate the migration on staging before production rollout. Verify all owner operations and denials in the hosted environment. Keep RLS enabled.
4. Verify layout, animations, audio, calendar and wallpaper on desktop. Check the production bundle size warning, outdated browser data and previously flagged development dependencies separately. Offline replay, Realtime and a user-confirmed legacy import remain outside this change.
