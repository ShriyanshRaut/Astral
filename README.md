# ✨ Astral

A personal planner for desktop browsers. Turn a list of tasks into a daily plan, focus on one mission at a time, and review how you spent your week.

**[Open Astral](https://flashy-todo.vercel.app/)** · [Run locally](#run-locally) · [Release notes](#release-status)

## Plan your first focus session

1. Sign in with Google or GitHub. Astral opens directly on the dashboard with the **Orbit calendar** and **Missions** side by side.
2. Open **Ask Astral** in Missions and type `add finish DBMS notes tomorrow at 6pm`. Review the title, date and time. Choose **Add** to save or **Cancel** to discard the preview. If you leave out the date, Astral uses the selected day.
3. Select tomorrow in the calendar. Ask “What next?” or “I have 45 minutes. How should I split them?” to plan your open missions.
4. Open **Focus Mode**, choose a mission and start the timer. The default round includes 25 minutes of work followed by a 5-minute break. Finishing a round leaves you in control of marking the mission complete.
5. Open **Analytics** to see your focus time, completed missions and activity by day.

| Shortcut | Action |
| --- | --- |
| `N` | Focus the new mission field |
| `/` | Search missions |
| `?` | Open the getting-started guide |
| `Esc` | Close the guide |

Shortcuts pause while you type or use a dialog.

## Study tools

- **Stopwatch** in Focus Mode counts up until you choose **Stop and save**. Paused time is excluded. Select a mission first to credit its tags.
- **Duration** beside Suggest times adds an estimate such as `30min` to the mission tags. It syncs with the task, independently of its due time. Selecting the mission in Pomodoro mode fills in the focus length. Edit or remove the duration tag to change it.
- **Reuse tag** lists tags from your non-trashed missions across dates. **Analytics → Activity by tag** shows completed missions and focus time for the selected period, including scheduled tags with no activity. Each tag receives the full amount. New focus sessions capture the tags when you start. This browser captures completion tags when you finish, and the activity migration records them for other devices. Older records without snapshots use current tags.
- **Settings → Weekday goals and rest days** lets you override the default target for each weekday in this browser. Blank uses the default. Zero preserves the streak without adding a day. The schedule applies to past weeks too.

## What you can do

- **Use Smart entry.** In the new mission field, turn on **Smart entry** and type `Study DSA tomorrow at 6pm #Study !high`. Choose **Apply fields**, review the details, then choose **Add task**.
- **Organize missions.** The priority picker remembers your last selection for this account in this browser. Add notes, checklists, tags, priorities and due times. Search titles, notes, checklist steps and tags. Filter by status or sort by priority, due time or creation date. Drag the six-dot handle above or below another mission, or focus it and press ↑ or ↓. This selects **Manual order**. Enable Workspace sync to share each day’s order.
- **Bring tasks forward.** If earlier tasks are still open, today’s Missions panel offers **Move to today**, **Pick some** or **Leave them**. Nothing moves automatically. Moving an open mission to a later day keeps its due time and sets it to Critical. The original day’s completion percentage includes moved missions. Workspace sync includes moves recorded after the activity migration. Earlier moves stay in browsers that observed them. Weekly totals count each mission once. Only the latest occurrence of a recurring series is eligible. Leaving tasks dismisses the prompt for today on this browser.
- **Schedule recurring work.** Choose daily, weekdays, weekly or monthly repeats. Completing a recurring mission creates its next occurrence with a fresh checklist. Reopening the original keeps the next occurrence in place.
- **Review your day.** Use **Active** or **Done** to filter the mission list. For a recap of the whole day, open **Ask Astral** and type “What’s left?”
- **Get reminders.** Enable **Settings → Due reminders** and allow browser notifications. Sound is optional. Keep Astral open and synced for reminders. Closing the tab, sleep or browser throttling can prevent delivery.
- **Track focus.** Customize work and break lengths, focus on a mission or choose free focus, and review history by subject. Analytics includes a contribution heatmap and monthly and yearly comparisons.
- **Recover and transfer missions.** Undo a deletion or restore from Trash. **Clear done** moves only completed missions on the current page to Trash. Each page holds up to 30 missions. Use **Settings → Mission data** to export JSON or preview an import.
- **Personalize your workspace.** Choose Beige, Pink or Dark, or use a wallpaper to generate matching accents. Adjust ambient audio and reduce visual effects in Settings.

## What syncs

| Data | Where it lives |
| --- | --- |
| Missions, notes, checklists, repeat settings and Trash | Supabase PostgreSQL, scoped to the signed-in account with row-level security |
| Custom wallpaper | Local by default. One compressed image per account in Supabase when you opt in |
| Reminder settings, display preferences and running timers | This browser, scoped to the account |
| Daily goals, weekday targets, forgiving streaks, sort order, reusable tags and finished sessions | Local by default. Optional Workspace sync shares these across signed-in devices |
| Task moves and completions | Browser history plus server events recorded after the workspace migration |
| Ask Astral conversation | In memory until you close the chat, change days or switch accounts |

### Workspace sync (staging)

Enable **Settings → Workspace sync** separately in each browser. Existing account goals and orders take precedence when connecting. Local focus history including subject names and tags merges with the account. Clearing synced focus history also clears older sessions on other connected devices when they refresh. The running timer remains on the original device. Revisit Astral or click **Refresh** in Settings to pull changes. A conflicting edit to a goal or order requires reviewing and retrying against the latest version.

With the migration installed, the database records new task moves and completions, including tag snapshots, even when the workspace switch is off. The switch controls browser uploads and retrieval. Disabling it leaves saved cloud records in place. Old completion dates cannot be reconstructed from task modification times.

For a fresh staging database with mission tools installed, apply [the workspace migration](supabase/migrations/20270102000100_workspace.sql) once. For existing installations use the [read-only check](supabase/checks/workspace.sql) separately. Check all three results, then test two profiles and a separate account before production rollout.

Open **Custom → Sync this wallpaper** in the browser that has your image. Other browsers signed in to that account load it when you open or return to Astral. If a browser has a local override, choose **Use account wallpaper** there. Removing the synced copy leaves local copies intact.

Private Realtime channels signal when Astral should refresh missions. You can also click the sync indicator to refresh manually. Offline writes aren’t queued. If a save is interrupted, choose **Reload missions** before trying again.

Ask Astral runs locally. Type “add finish DBMS notes tomorrow at 6pm” or “add call Sam” to preview a task. A title without a date uses the selected day. Only **Add** saves it. **Cancel** discards the preview. Chat cannot modify or delete existing missions. When **Manual order** is selected, Ask Astral follows your list from top to bottom, skips completed missions and uses priority to divide the time. You can request a different order in chat without changing the list. Optional on-device models support guided answers. See [how the planner works](PHASES.md#phase-5).

Mission exports exclude Trash, account IDs and local analytics. Keep exported files private. Legacy lists under `flashy-todo-v4` and `astral-store-v1` remain untouched because their account ownership is unknown.

## Run locally

Use Node.js 24, npm and a separate Supabase development project.

```bash
git clone https://github.com/ShriyanshRaut/Astral.git
cd Astral
npm ci
cp -n .env.example .env.local
```

### Set up a fresh development database

In the Supabase SQL Editor, run the following files in order. The first script is for an empty development or staging project only. For an existing database, review [the migration and recovery checklist](PHASES.md#phase-9) first.

1. [Create the tasks table, indexes and timestamp trigger](supabase/staging/empty_project.sql)
2. [Restrict task access to each owner](supabase/migrations/20261224000100_harden_task_access.sql)
3. [Install private change broadcasts](supabase/migrations/20261224000200_private_task_broadcast.sql)
4. [Add notes, checklists, recurrence and Trash](supabase/migrations/20261227000100_mission_tools.sql)
5. [Enable optional account wallpaper sync](supabase/migrations/20261227000200_account_wallpapers.sql)

Enable Google and GitHub in Supabase Auth and allow `http://localhost:5173` as a redirect URL. For email-based staging tests, see [the staging guide](PHASES.md#phase-3).

### Configure the browser client

Edit the ignored `.env.local` file using your development project’s values.

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-key
VITE_ASTRAL_REALTIME=true
```

Use a publishable or legacy anon key. Vite exposes `VITE_` values to the browser. Never use a database password, secret key or service-role key here. Set Realtime to `false` if private broadcasts haven’t been installed.

```bash
npm run dev
```

Open [localhost:5173](http://localhost:5173). Development and production builds try to download and verify the optional MiniLM assets. To skip the download on Ubuntu, run `ASTRAL_SKIP_MODEL_DOWNLOAD=1 npm run dev`. Run `npm run model:prepare` later to fetch the model.

## Development

Astral uses React, Vite, Tailwind CSS, Framer Motion, Lucide, Zustand and Supabase. The local planner uses a Web Worker and ONNX Runtime Web.

| Location | Purpose |
| --- | --- |
| [src/Root.jsx](src/Root.jsx) | Session restoration and account lifecycle |
| [src/App.jsx](src/App.jsx) | Dashboard, calendar, mission entry and filters |
| [src/components](src/components) | Authentication, Ask Astral, focus, analytics and settings |
| [src/store/useStore.js](src/store/useStore.js) | Account-scoped state and mission operations |
| [src/lib](src/lib) | Sync, scheduling, planning and analytics logic |
| [supabase](supabase) | Database checks, migrations and staging scripts |
| [tests](tests) | Automated checks, including isolated PostgreSQL migration rehearsals |

```bash
npm test
npm run lint
npm run build
npm run preview
```

## Release status

[Phases 1–9](https://github.com/ShriyanshRaut/Astral/pull/1) were merged into `main` and [deployed to Vercel](https://flashy-todo.vercel.app/) on December 27, 2026. All three production database migrations committed. The release passed 113 automated tests, lint and the production build.

The deployed assets matched the locally tested build. Google and GitHub redirected to their sign-in pages. Full sign-in and cross-profile sync were verified on the production-connected local preview and still need confirmation on the public URL.

### Deployment configuration

Set the Supabase URL and public key separately for each Vercel environment, including Preview, and register the corresponding redirect URLs in Supabase Auth. For forks, set `ASTRAL_PRODUCTION_REF` to your own production project reference. Vercel production defaults to Astral’s verified project reference and enables private broadcasts. Set `VITE_ASTRAL_REALTIME=false` and rebuild to disable them.

See the [release and rollback checklist](PHASES.md#phase-9) before deploying database changes. The [development history](PHASES.md) records all nine phases, including checks that were pending at the time.

| Phase | Development notes |
| --- | --- |
| 1–3 | [Account stability](PHASES.md#phase-1) · [Cloud sync](PHASES.md#phase-2) · [Private Realtime](PHASES.md#phase-3) |
| 4–6 | [Scheduling and reminders](PHASES.md#phase-4) · [Smart entry and Ask Astral](PHASES.md#phase-5) · [Focus and analytics](PHASES.md#phase-6) |
| 7–9 | [Mission tools](PHASES.md#phase-7) · [Desktop experience](PHASES.md#phase-8) · [Release readiness](PHASES.md#phase-9) |

## Author and license

Built by [Shriyansh Raut](https://github.com/ShriyanshRaut) · MIT License
