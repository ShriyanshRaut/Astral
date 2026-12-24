# Phase 3 · Live mission updates

Branch `feature/phase-3-realtime` starts at Phase 2 commit `3f97519`. Same-browser updates are enabled locally. Staging broadcasts are installed and verified across browser sessions. Physical cross-device verification passed on staging. Production rollout is pending.

## Local behavior

- After a confirmed task write, a BroadcastChannel tells other windows in the same origin, account and browser profile to refresh. No task content travels over the channel.
- When enabled, a private Supabase channel listens on `astral:tasks:<user id>`. A database statement emits a random change ID per affected owner, including on bulk deletion. The client remembers the last 128 IDs and ignores duplicates. It never renders a message payload as a task.
- Signals within 250 ms share a read. An active save finishes first. Hidden tabs catch up when visible. A new subscription or reconnect requests a fresh snapshot. This approach trades a full owner-scoped read for simpler reconciliation. Echoes outside that window may cause another read.
- Sign-out, account changes and cached navigation cancel timers and dispose subscriptions. On channel failure, retry starts at two seconds and backs off to one minute. Focus, reconnect and manual refresh still work. Live means the private channel joined. It does not prove the database trigger delivered an event.

## Verification

All automated tests, lint and production build passed. Vite flagged the 612.32 kB minified JS bundle. Tests include a simulated Realtime schema in disposable PostgreSQL. They check the preflight, migration repeatability, account boundaries, client insert denial, grouped changes and failed delivery. Extra local checks used a loopback WebSocket server with the installed SDK and a two-window jsdom test. These verified reconnect, duplicate suppression, channel cleanup and propagation of inserts, completion, bulk clear, deletion and sign-out. No hosted data or schema changed during these tests.

The owner confirmed that a mission appeared in the second visible Chrome window without switching focus or refreshing. This verifies same-profile mission creation.

On 2026-12-24 the owner ran the read-only readiness check on production. Both RLS flags were true, both Realtime helper signatures were present, and the query found zero other permissive policies in scope and zero enabled Astral broadcast triggers. These results establish the production baseline. The owner subsequently shared the same six expected results from Astral-Staging after initialization. The owner confirmed all five [staging access checks](supabase/checks/staging_access.sql) passed. The staging bundle inserts the [bootstrap guard](supabase/staging/broadcast_guard.sql) immediately after BEGIN in the broadcast migration and appends the readiness query. The Astral-Staging result after installation showed four true flags, zero policies to review and three active Astral triggers.

The owner confirmed live creation, completion and deletion between regular and Incognito windows on localhost:5174 using the same staging account without refreshing or focusing the receiving window. The owner also confirmed that two distinct staging accounts each displayed only their own mission after refresh with both windows Live. This checks visible mission isolation. The owner confirmed that after going offline and reconnecting, the missed mission appeared once without a reload, both windows displayed Synced and Live, and a subsequent mission synced. The staging check passed on December 24, 2026. The signed-in account joined its own private channel and Supabase denied a randomly generated non-owner topic.

The owner confirmed all four laptop and Android checks on staging with the same account and no manual refresh. A mission created on the laptop appeared on Android, completion on Android synced to the laptop, deletion on the laptop removed it from Android, and a mission created on Android appeared on the laptop.

## Hosted rollout

For a brand-new staging project only, run [empty project setup](supabase/staging/empty_project.sql) followed by [task access](supabase/migrations/20261224000100_harden_task_access.sql). Verify [grants and policies](supabase/checks/task_access.sql) before enabling broadcasts. Never run the empty project setup on production.

1. Preserve the [Phase 1 backup and staging requirements](PHASE1.md). Use a separate staging project and controlled identities. Run [the read-only preflight](supabase/checks/realtime_readiness.sql). Expect four true flags, zero unrelated permissive policies and zero Astral triggers before setup. Stop for review if any prerequisite is missing or an existing policy needs review. Do not remove unrelated policies.
2. After task ownership protections are validated, review and apply [the private broadcast migration](supabase/migrations/20261224000200_private_task_broadcast.sql) in staging. Check for three enabled triggers. The migration does not add tasks to a publication. It uses [Supabase Broadcast](https://supabase.com/docs/guides/realtime/broadcast) and [Realtime authorization](https://supabase.com/docs/guides/realtime/authorization).
3. Configure the staging public URL and anon key and set `VITE_ASTRAL_REALTIME=true` in the staging build. Restart Vite or rebuild. Never put a service-role key in Vite. Open two different browser profiles with the same account. Wait for Live and test in both directions without changing focus. Check a second account cannot subscribe to the first account's topic. Test disconnect, reconnect, account switch, batch clearing and deletion. Confirm grants, triggers and message delivery using the hosted service.
4. To disable client subscriptions, set the flag to false and rebuild. Database triggers remain installed until separately removed. Keep production disabled pending review and verified staging results.

## Local staging sign-in

Use a dedicated worktree with the staging URL and publishable key in the ignored .env.staging.local file, following .env.example with VITE_ASTRAL_REALTIME=true. Run `npm run dev -- --mode staging --host localhost --port 5174 --strictPort`. Only the staging dev server shows email/password login for a confirmed test user. The staging Auth settings reported email enabled and both OAuth providers disabled. Keep credentials out of logs and Git. Test delivery across separate profiles to exclude same-profile BroadcastChannel updates.

### Check private channel access

While signed in on the laptop, open [the staging check](http://localhost:5174/staging-check.html) in a separate tab. The page verifies the current user, joins and leaves the owner's private channel, then requests a channel with a random unrelated UUID. It sends no broadcasts and fetches no missions. A pass requires an explicit authorization denial and the same verified user at the end. The random topic checks the non-owner rule without using another person's identifier. A timeout or network error is inconclusive. If the unrelated join succeeds, keep production broadcasts disabled and inspect the Realtime policies. The page is excluded from the production build.
