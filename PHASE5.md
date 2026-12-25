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

## Ask Astral

Open **Ask Astral** above Daily summary. The chat reads the selected day's synced missions and daily goal, including missions hidden by filters. Try “Plan 45 minutes”, “Start with DBMS”, “What next?” or “Show deadlines”. Responses are advisory. Chat has no store mutation methods. Closing the dialog, changing days or switching accounts discards the conversation. Saved priorities and manual sorting remain available.

Summary and deadline answers come from mission data. Session plans use saved priorities to divide whole minutes across open missions. Critical, high, medium and low receive weights of 5, 4, 3 and 2. Earlier due times break priority ties. An explicit starting mission can change the order. Each block includes a concrete action, and “What next?” keeps the allocated time. Other questions can use an available local browser language model. MiniLM matches the question and up to 128 open mission titles and tags to guided planning steps. These are suggested time blocks, not duration predictions. Basic templates work if the model cannot load. Chat does not send questions to a hosted AI API.

The dev and build scripts prepare a pinned MiniLM export and tokenizer with SHA-256 verification under public/models. See public/models/NOTICE.txt for the source and license. Run npm run model:prepare to provision manually or set ASTRAL_SKIP_MODEL_DOWNLOAD=1 to skip automatic provisioning. The browser requests about 39 MB of local model and runtime assets on first use of guided planning before compression and caching. No database migration or API key is required.

Validation includes the selected date, completion, time budgets, follow-ups, chat reset and the bundled MiniLM worker with simulated missions. The native browser model and signed-in staging flow still need live verification.
