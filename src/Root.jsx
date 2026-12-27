import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useStore } from "zustand";
import { supabase } from "./lib/supabase";
import { watchPageSession } from "./lib/session";
import { AuthModal } from "./components/AuthModal";
import { watchMissionRefresh } from "./lib/missionRefresh";
const App = lazy(()=>import("./App"));

function Gate({ children, retry, signOut }) {
  return (
    <main className="min-h-screen grid place-items-center bg-[#1a1208] text-white">
      <section className="max-w-sm rounded-3xl border border-white/10 bg-white/5 p-8 text-center">
        <h1 className="text-2xl font-black">Astral ✨</h1>
        <p className="mt-3 text-sm text-white/70" role="status">{children}</p>
        {retry && <button className="mt-5 rounded-xl bg-amber-300 text-black px-4 py-2" onClick={retry}>Retry</button>}
        {signOut && <button className="mt-5 ml-3 rounded-xl border border-white/20 px-4 py-2" onClick={signOut}>Sign out</button>}
      </section>
    </main>
  );
}

function Dashboard({ store, user, signOut }) {
  const loaded = useStore(store, s => s.loaded);
  const busy = useStore(store, s => s.busy);
  const error = useStore(store, s => s.error);
  const fetchCloudTasks = useStore(store, s => s.fetchCloudTasks);
  useEffect(() => {
    if (!loaded) return watchMissionRefresh(store, fetchCloudTasks);
  }, [store, loaded, fetchCloudTasks]);
  if (!loaded) {
    return <Gate retry={!busy && error ? fetchCloudTasks : null} signOut={signOut}>{error || "Loading missions…"}</Gate>;
  }
  return <Suspense fallback={<Gate>Opening your dashboard…</Gate>}><App store={store} user={user} signOut={signOut} /></Suspense>;
}

export default function Root() {
  const [session, setSession] = useState({ status: "checking" });
  const controller = useRef(null);

  useEffect(() => {
    if (!supabase) return;
    const watcher = watchPageSession(supabase, setSession, window, flushSync);
    controller.current = watcher;
    return () => watcher.close();
  }, []);

  const signOut = () => controller.current.signOut();
  if (!supabase) return <Gate>Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local and restart Vite.</Gate>;
  switch (session.status) {
    case "anonymous": return <AuthModal />;
    case "callbackError": return <AuthModal initialError="Sign-in could not be completed. Please try again." />;
    case "unavailable": return <Gate retry={() => window.location.reload()}>Unable to restore your session.</Gate>;
    case "signingOut": return <Gate>Signing out…</Gate>;
    case "logoutPending": return <Gate retry={signOut}>Sign-out started in another tab. Retry here if it doesn't finish.</Gate>
    case "logoutError": return <Gate retry={signOut}>Sign-out failed. Reconnect and retry before leaving this computer.</Gate>;
    case "ready": return <Dashboard key={session.user.id} store={session.store} user={session.user} signOut={signOut} />;
    default: return <Gate>Checking your session…</Gate>;
  }
}
