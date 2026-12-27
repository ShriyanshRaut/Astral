# Phase 7 · Core mission tools

Use the pencil on a mission to change its title, date, time, priority or tags. Press N to focus the new mission field or / to search when outside a dialog or text field. Settings → Mission data exports a JSON file and previews imports. Confirming adds only new missions to the signed-in account. Exact duplicates are skipped. The export excludes Trash, account IDs and local analytics. Treat exported files as private.

## Staging rollout

1. In Astral-Staging, open SQL Editor and run [the mission tools migration](supabase/migrations/20261227000100_mission_tools.sql). It adds columns to the existing tasks table, a unique successor index, and a completion trigger. It preserves existing task content and ownership policies. Test on staging before any production rollout.
2. Reload the Phase 7 preview. Create a disposable mission if the list is empty. Open its pencil, add notes and two checklist steps and choose Daily. Save and check a step. Refresh to verify persistence.
3. Complete it and check tomorrow for exactly one copy with unchecked steps. Reopen and complete the original again. The successor should still appear only once. Reopening does not cancel an existing future mission. Change repeat on the next open mission to end the series. Repeats advance from the scheduled date by one occurrence. Weekdays skip weekends and monthly repeats preserve the day when possible.
4. Delete the new mission and try Undo. Delete it again and use Trash → Restore. Clear done also moves missions to Trash. Permanent removal needs confirmation. Old clients do not recognize archived rows, so upgrade all clients before using Trash.
5. Test a second account and confirm only its own missions appear. Test a second tab with the same account and verify edits propagate. Recheck import previews and confirm that exporting and reimporting the same list adds no duplicates.

Before the migration, basic edits and JSON transfer for ordinary missions work. Deletion and Clear done explicitly ask before permanent removal. The editor indicates which tools require the database update. Imported notes, repeats and checklists require the migration. A mission export is not a database backup.

## Validation

The automated suite runs the migration twice in disposable PostgreSQL, exercises ownership policies and recurrence boundaries, and checks store updates and JSON validation.

On 27 December 2026, the project owner confirmed all three migration checks passed on Astral-Staging and reported success after testing mission editing, notes, daily recurrence, checklist reset and Trash restoration. The local suite passed 107 tests. Live cross-account, second-tab and JSON round-trip checks for Phase 7 remain unconfirmed.
