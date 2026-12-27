# ✨ Astral

A cinematic futuristic productivity cockpit built with React, Vite, TailwindCSS, Framer Motion, and immersive animated UI systems.

Designed to feel less like a todo app and more like a personalized mission-control operating system 🌌

---

## 🚀 Live Demo

🔗 https://flashy-todo.vercel.app

---

## ⚡ Features

- 🌌 Futuristic glassmorphism interface
- 🖱️ Smooth cinematic cursor glow system
- 🎨 Dynamic multi-theme engine
- 🖼️ Custom wallpaper themes
- ✨ Automatic wallpaper color extraction
- 📅 Interactive orbit calendar
- ✅ Mission/task management system
- 🔍 Live mission search
- 🎛️ Active / Done / All filters
- 📌 Priority-based task organization
- 🏷️ Custom tags & due times
- 🎵 Ambient background soundtracks
- 📊 Animated productivity metrics
- 🌠 Floating particle atmosphere
- 💾 Account-specific browser preferences and Supabase-backed missions
- ✨ Framer Motion powered transitions
- 🖥️ Desktop browser layout

---

## 🎨 Themes

Astral currently includes:

- 🌑 Dark Neon
- 💗 Pink Pulse
- 🟤 Beige Gold
- 🖼️ Fully Custom Wallpaper Mode

Wallpaper mode dynamically adapts:
- UI glow colors
- Cursor aura
- Progress gradients
- Accent lighting
- Ambient visual effects

based on the uploaded image palette.

---

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| React | UI Framework |
| Vite | Build Tool |
| TailwindCSS | Styling |
| Framer Motion | Motion & Layout Animations |
| Lucide React | Icons |
| Zustand | Active account, missions and sync state |
| Supabase | Google and GitHub OAuth, PostgreSQL and RLS |
| LocalStorage API | Per-account settings and wallpaper |
| Vercel | Deployment |

---

## 📦 Installation

Clone the repository:

```bash
git clone https://github.com/ShriyanshRaut/astral.git
```

Move into the project:

```bash
cd astral
```

Use Node.js 24 and npm. Install locked dependencies and create a local configuration if you do not already have one.

```bash
npm ci
cp -n .env.example .env.local
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the ignored file. Use only a public publishable or legacy anon key. Vite exposes these values to the browser. Keep privileged keys out of this project. Enable Google and GitHub in Supabase Auth and allow the app origins, including `http://localhost:5173` for local testing.

The app expects an existing `public.tasks` table with UUID primary key `id`, a required UUID `user_id` referencing `auth.users(id)`, required `text`, boolean `completed`, text fields `date`, `priority` and `due_time`, text array `tags`, and timestamp fields `created_at` and `updated_at`. The project uses a trigger to maintain `updated_at`. The migration in `supabase/migrations/` hardens the existing table. Review grants and back up the project before applying it. It does not initialize a blank database.

Start development server:

```bash
npm run dev
```

---

## Account behavior

Supabase restores the session. Missions load on sign-in, after a page refresh, when you return to the tab and when your connection returns. Click the sync indicator to refresh manually. The app confirms inserts, completion changes and deletes with the database. After an uncertain write, use **Reload missions** to reconcile the list before repeating an action. **Clear done** removes up to 100 currently visible completed missions for the selected day. Sign out from **Settings** to end the current browser session.

The old `flashy-todo-v4` and `astral-store-v1` lists have no reliable account ownership. They remain untouched in their original browser and origin. No automatic import runs. Preserve those local records privately until their owner can review them.

Visible tabs in the same browser profile and origin refresh after a confirmed task change. A tab returning from the background checks again. Cross-device broadcasts require the [Phase 3 staging setup](PHASE3.md). Manual refresh stays available through the sync indicator. Writes are never queued offline. See [Phase 1 verification](PHASE1.md) and the [Phase 2 test record](PHASE2.md).

## 🧪 Build For Production

```bash
npm test
npm run lint
npm run build
```

Preview production build:

```bash
npm run preview
```

---

## 🌌 UI Systems

### ✨ Cursor Glow Engine

- Large ambient spotlight glow
- Trailing neon ring
- Real-time smoothing
- Dynamic theme adaptation
- Blend-mode powered lighting

---

### 🪐 Mission Control Dashboard

- Orbit-style calendar
- Holographic task cards
- Animated productivity metrics
- Interactive transitions
- Glassmorphism containers
- Dynamic glow borders

---

### 🖼️ Wallpaper Intelligence System

Upload any wallpaper and Astral automatically:

- Extracts dominant colors
- Generates adaptive UI accents
- Applies cinematic overlays
- Updates cursor & glow styling
- Creates a personalized workspace atmosphere

---

### 🌠 Atmospheric Effects

- Floating particle system
- Gradient motion backgrounds
- Theme transition blur effects
- Parallax wallpaper movement
- Ambient depth layering

---

## 📁 Project Structure

```txt
src/
 ├── App.jsx
 ├── Root.jsx
 ├── main.jsx
 ├── index.css
 ├── App.css
 ├── assets/
 ├── components/
 │   ├── AuthModal.jsx
 │   ├── UserProfile.jsx
 │   └── SyncIndicator.jsx
 ├── lib/
 │   ├── account.js
 │   ├── missionUpdates.js
 │   ├── missionRefresh.js
 │   ├── session.js
 │   └── supabase.js
 └── store/
     └── useStore.js
tests/
 ├── account.test.js
 ├── auth.test.js
 ├── database.test.js
 ├── realtime.test.js
 ├── refresh.test.js
 └── store.test.js
supabase/
 ├── checks/
 └── migrations/
```

---

## 🚀 Deployment

Use the matching public Supabase URL and key for each environment and register its exact origin in Supabase Auth. For production, set `ASTRAL_PRODUCTION_REF` and follow the [release checklist](PHASE9.md).

Astral is optimized for deployment on:

- Vercel
- Netlify
- GitHub Pages

### Deploy on Vercel

```bash
npm install -g vercel
```

```bash
vercel
```

---

## Browser release roadmap

Astral’s first release focuses on individual users. The [Phase 5 planner](PHASE5.md) and [Phase 6 focus and reporting tools](PHASE6.md) are implemented on the development branches.

| Phase | Scope | Status |
| --- | --- | --- |
| [7 · Core mission tools](PHASE7.md) | Editing, notes, checklists, recurrence, Trash, undo, JSON transfer and keyboard shortcuts | Core workflow verified on staging |
| [8 · Desktop experience](PHASE8.md) | Optional guide, keyboard navigation, desktop layout and performance | Verified locally in Chrome and Firefox |
| [9 · Release](PHASE9.md) | Backups and restore tests, production migrations, authentication checks, release testing, deployment and rollback | Production migrations committed. Frontend verification and deployment pending |
| 10 · Collaborative workspaces | Shared missions, invites, roles and team permissions | Deferred until after launch |

Focus and reporting history currently stay in the browser. Synchronizing them across devices remains a separate follow-up.

---

## 👨‍💻 Author

### Shriyansh Raut

Built with neon gradients, cinematic blur, and an unhealthy amount of UI obsession.

GitHub:  
https://github.com/ShriyanshRaut

---

## 📜 License

MIT License

Feel free to fork, modify, and build your own productivity universe ✨
