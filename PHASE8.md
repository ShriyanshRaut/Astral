# Desktop dashboard

The centered workspace grows to 1560 CSS pixels. Calendar and entry stay on the left, with search, filters and missions on the right. Narrow windows stack the panels below 866 pixels.

Press **?** for the optional guide, **N** to focus the new mission field and **/** to search. Shortcuts pause while typing or using a dialog. Press Escape to dismiss the guide. Settings includes reduced effects.

Search and sorting apply to the whole selected day before pagination. Each page contains up to 30 missions. Clear done applies only to the current page. Daily totals still cover the full day.

The dashboard loads after sign-in. The initial HTML offers a reload link if startup stalls. A render failure shows a recovery screen.

## Verification

Run `npm test`, `npm run lint` and `npm run build`. With a staging account, open the guide, focus the new mission field, search, open settings and check keyboard focus. Check a day with over 30 missions for page navigation and filter changes.

Local checks used synthetic missions in headless Chrome at 880, 960, 1366 and 1920 pixels and Firefox at 1440 pixels. Simulated interactions covered the guide, settings, paging, mission edits, Trash, focus and reports. Live sign-in and production deployment are separate release checks.
