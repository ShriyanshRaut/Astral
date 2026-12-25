# Phase 5 · Smart entry

The first increment adds an optional browser-side parser. It runs locally with no model, new service, schema change or network request. The existing Supabase task write handles saving.

1. Turn on **Smart entry** above the new mission field.
2. Type `Study DSA tomorrow at 6pm #Study !high`.
3. Review the suggested title, date, priority, time and tags. **Apply fields** or Enter fills the draft and switches back to ordinary entry.
4. Adjust the fields or calendar as needed, then choose **Add task** to save. Ordinary entry preserves the text you type.

Use trailing instructions separated by spaces. Dates can be today, tomorrow, a full weekday name or YYYY-MM-DD. Weekdays mean the next occurrence after today. Date and time follow the browser's local clock. Relative times such as `Take a break in 20 minutes` or `Review in 2 hours #Work` use the current local clock, even when another day is selected. The preview updates each minute until you apply the fields. For ordinary clock times, omitting a date keeps the selected calendar date. Times take the form `at 6pm`, `at 6:30 pm` or `at 18:30`. Priorities are !low, !medium, !high and !critical. Tags such as #Work and #Deep-focus merge with the tag field. Numeric references such as #1 stay in the title.

This parser handles a limited grammar. Check the preview for unrecognized text. It does not interpret recurring schedules or arbitrary sentences.

Local checks passed for parsing, draft-only application, a single simulated save and plain-text entry. A live staging save remains to be verified.

## Suggested times

In the ordinary draft or after Apply fields, choose **Suggest times**. Pick one of up to three local times to fill the draft. Only **Add task** saves it. Suggestions use quarter-hour increments, leave five minutes of lead time and stay at least 30 minutes from active timed missions across all dates and filters. They favor the entered time, the current time today or 09:00 on future dates. These are reminder times. Astral has no information about mission duration or external calendars.

The user confirmed Smart entry works. The suggested-time preview and single save passed a simulated browser check. Live verification of suggested times remains open.

## Productivity insights

Open **Orbit calendar → Productivity insights**. The four rows show weeks by Monday start date. The current week compares Monday through today across all four weeks. Past weeks use all seven days. Future weeks show workload only. A dash means no missions were scheduled in that period. Percentage point changes compare the two most recent displayed rates.

The full-week workload highlights all days tied for the most unfinished missions. Selecting one clears search and tag filters and opens that day's active list. Counts reflect the current status of missions by scheduled date, including reschedules. Cleared missions disappear from the figures. No completion history or extra database writes are required.

## Daily summary

The collapsible summary above the mission list follows the selected calendar day. It uses all missions scheduled for that date, including those hidden by search, tags or status filters. It shows progress toward the daily goal, counts of open missions by timing, and the next timed mission. **View open** clears search and tags and selects Active.

The recap names finished and open missions even when none have a due time. Each group lists up to five titles with a length limit, then counts any extras. The summary reflects the current status of retained missions. Completing, clearing or moving a mission updates the summary for its scheduled date. Astral does not record the actual completion date. The summary uses local time and existing synced data without additional requests, database changes or AI services.

## AI priority

In Missions, turn **AI priority · Off** on. Open missions in the selected, filtered view are ranked first. The colored badge shows the saved priority. The line below shows rank, proposed level and reason. Choose **Apply** on a single card to save the proposal. **Undo** restores its previous priority while the same card and saved revision are still in view. Turning the preview off restores the previous sort. Choosing another sort exits the preview. Neither action reverts saved changes.

The classifier runs in browser memory. It uses three-nearest-neighbor classification on distinct title words and tags. It weights votes by squared cosine similarity, discards weights below 0.36 and requires 65% of the retained vote. The thresholds are heuristics. The current account's retained, completed missions supply labeled examples. When they give no clear prediction, 46 built-in English examples provide a starting point. Clearing completed missions removes those personal examples. No AI endpoint, API key, additional storage, schema change or deployment setting is needed.

Medium is the default level and also the only level eligible for text-based suggestions. Without a match, the saved level stands. A separate deadline rule raises timed missions that are overdue or due within an hour to at least High. Equal levels use the earliest deadline and then the previous sort. The classifier relies on overlapping words and tags. It may miss synonyms, misread negation or reflect the default Medium labels on older missions. Review the explanation before applying.

The preview never writes to Supabase. Applying or undoing updates only priority through the existing account store, checking ownership, ID, date, current priority, completion state and revision. A conflict requires reloading missions. No history or model is shared across accounts.

### Verification

The changes cover src/App.jsx, src/components/PriorityAdvice.jsx, src/lib/priorityModel.js, src/store/useStore.js and the priority model and store tests. Lint, the fixture build and 86 tests passed. A simulated browser verified preview ordering, completed exclusions, zero preview writes, single-priority apply and undo, filters and restoring the original order. The existing bundle size warning remains. Live verification of a priority change across two signed-in staging sessions is pending.

For a live check, add two untimed Medium missions on the same day in staging, such as “Submit assignment” and “Sort photos”. Turn on AI priority. On an account without similar history, expect High and Low respectively. Apply one suggestion, confirm the saved badge updates in another session on the same account, then undo in the first window and check both badges again.

The daily recap changes cover src/components/DailySummary.jsx, src/lib/dailySummary.js and tests/dailySummary.test.js. All 88 tests, lint and the fixture build passed. Simulated browser checks covered five untimed subjects, completing one under the Active filter, collapsing the summary, switching dates and previewing AI priorities.
