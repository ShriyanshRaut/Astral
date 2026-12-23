# Phase 1 · Account isolation and task persistence

**24 December 2026 · Local checks passed. Live account testing pending.**

The branch starts from main at 382095f. The desktop dashboard now uses one Zustand store per authenticated session. Tasks are held in memory and persisted in PostgreSQL. Settings and wallpaper are scoped by account on the current device. The previous shared task caches stay untouched, with no automatic recovery. User identity and browser-local sign-out are available in Settings.

## Changed files

- `src/lib/session.js`, `src/Root.jsx`, `src/lib/supabase.js` and `src/components/AuthModal.jsx` handle session restoration, errors, sign-out and account changes.
- `src/store/useStore.js` scopes reads and writes, paginates, checks server responses and discards work from previous sessions. UUIDs are generated in the browser. Completion checks the last observed update timestamp when available.
- `src/App.jsx`, `src/components/UserProfile.jsx` and `src/components/SyncIndicator.jsx` connect the existing dashboard to account data and expose recovery actions. Daily totals no longer depend on search or filters.
- `tests/auth.test.js`, `tests/store.test.js` and `package.json` add Node tests with the existing dependencies. `.gitignore` and `.env.example` document public configuration.
- `supabase/migrations/20261224000100_harden_task_access.sql` is staged for review only. It limits task grants to authenticated CRUD and explicitly checks the user ID on both sides of updates. It stops if unfamiliar policies exist. It assumes the audited schema. No hosted database or deployment change has been made.

## Test record

- The local Vite preview and existing Vercel homepage both returned HTTP 200. Supabase Auth health returned 200. Google and GitHub sign-in requests returned 302 redirects with the expected Supabase callback. These checks stopped before provider sign-in. The Vercel site still serves the previous version.
- All ten tests, lint and the production build passed. Vite flagged the 612.59 kB JavaScript bundle, and Browserslist reported outdated data.
- The repeatable checks are `npm test`, `npm run lint` and `npm run build`. Ten tests cover account changes, session cleanup, OAuth errors, logout failures, cache isolation, pagination, CRUD, failed writes, concurrent operations and scoped bulk deletion.
- In a separate disposable PostgreSQL test, the migration ran twice. RLS stayed enabled, anonymous reads and writes were denied, authenticated TRUNCATE privileges were absent, both fixture users could manage their own rows and neither could change the other's data or transfer ownership.
- A separate React integration run used the production-mode bundle in jsdom with synthetic auth callbacks, the installed Supabase SDK and a loopback API backed by that database. A → B → A, refresh, preference isolation, task creation, tags, time, completion, scoped clear, deletion, failed insert recovery and local logout were exercised. No real provider consent, visual browser rendering, production data or production trigger was involved.

## Before release

1. Inspect desktop rendering and sign in with controlled Google and GitHub accounts. Verify callback failure, reloading, expiry, an offline sign-out and retry. Test two tabs, including switching identities during a slow request.
2. Confirm Account A Test belongs to A in Supabase. Sign out through Settings and enter B. Check for any flash of A's data. Add Account B Test, reload, return to A and repeat from a second browser profile. Verify completion, deletion and date-scoped clearing against stored rows.
3. Review existing grants, extra policies and dependencies. Back up the database and validate the migration on staging before production rollout. Verify all owner operations and denials in the hosted environment. Keep RLS enabled.
4. Verify layout, animations, audio, calendar and wallpaper on desktop. Check the production bundle size warning, outdated browser data and previously flagged development dependencies separately. Offline replay, Realtime and a user-confirmed legacy import remain outside this change.
