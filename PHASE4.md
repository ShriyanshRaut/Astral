# Phase 4 · Desktop productivity

Local branch `feature/phase-4-productivity` builds on Phase 3 commit `437d6b2`. No schema changes are needed.

## What changed

- Orbit calendar shows Monday through Sunday. Week arrows preserve the selected weekday. Today returns to the current local date.
- Weekly breakdown shows completion by scheduled date, days with completed missions, goal days and the previous week's totals. Counts include all retained missions regardless of list filters. Moving, reopening, deleting or clearing missions changes the totals. The current goal applies across the week. There is no historical completion timestamp.
- The current streak counts consecutive local dates with a completed mission. Forgiving mode lets an unfinished today keep yesterday's streak.
- Use the calendar icon on an active mission to change its scheduled date and optional local time. Saving selects the destination day and clears list filters. Concurrent changes require a reload. Sorting and tag filters leave stored task order and existing labels intact.
- Today's due and past-due counts link to today's active missions. Settings → Due reminders is opt-in per account and browser profile. It uses the browser's local clock and groups reminders for the same minute. Notification text excludes mission details. Other tabs with reminders enabled may refresh while hidden to pick up changes. Browser throttling, sleep, connection loss and closing the app can prevent delivery. No push service is installed.

## Verification

56 tests passed with Node in Asia/Kolkata. The scheduling and productivity tests also passed in America/New_York. Lint and a production build using fixture configuration passed. Vite warned about a 623.77 kB minified JS chunk. Simulated browser checks covered navigation, totals, moving a mission, clearing its time and a mock notification.

## Remaining staging checks

1. Use two independent sessions on the same staging test account. Create an active test mission. Move it to tomorrow, select tomorrow in the other session and confirm its time without reloading.
2. Check the weekly breakdown against the test mission, toggle its completion and verify both totals. Reopen the mission to edit it again.
3. In one browser profile, enable Due reminders if desired. Set the test mission for today two minutes ahead. Leave Astral open and synced. Verify one generic notification and the due indicator. Turn off reminders if desired.
4. Keep production unchanged until staging review and release approval.

## Staging follow-up

The owner confirmed a date change across sessions. The time was unclear and no desktop notification was confirmed. Mission cards now show a due time or “No time set” below the title. The schedule dialog offers “In 2 minutes” using the local clock. Settings shows browser permission status and an immediate test when reminders are on. This test does not count as a scheduled notification.

57 tests, lint and the fixture build passed. Two simulated windows verified time display, the shortcut, and mock notification delivery. Live time sync and Ubuntu banner delivery still need confirmation.

## Reminder sound

With due reminders enabled, the Reminder sound switch defaults to On. The app plays one amplified bell per due minute, independently of ambient music. Astral requests a silent desktop banner when browser audio is available to avoid a second tone. Turning Reminder sound off silences both. The test button uses the same bell without consuming the scheduled reminder. Sound preferences are scoped to the signed-in account and browser. Muted tabs, site autoplay restrictions and system audio settings can prevent playback.

The original bell, edited single ring and attribution ship together in public/astral-reminder.ogg, public/astral-reminder-single.ogg and public/astral-reminder.LICENSE.txt.

## Staging reminder verification

The user confirmed a scheduled desktop banner and a single audible bell on Ubuntu after the final sound adjustment. The 64-test suite, lint and build passed. Cross-window date changes were observed live. The exact rescheduled time was checked in simulated windows only.
