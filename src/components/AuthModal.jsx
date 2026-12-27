import { useState } from "react";
import { useReducedMotion, motion, AnimatePresence } from "framer-motion";
import { GitBranch, Sparkles, Loader2 } from "lucide-react";
import { PointerEffects } from "./PointerEffects";
import { supabase } from "../lib/supabase";
import { signInWithProvider } from "../lib/session";

const PARTICLES = Array.from({ length: 24 }, () => ({
  left:     `${Math.random() * 100}%`,
  top:      `${Math.random() * 100}%`,
  size:     `${Math.random() * 3 + 1}px`,
  duration: `${Math.random() * 12 + 8}s`,
  delay:    `-${Math.random() * 8}s`,
  opacity:  Math.random() * 0.5 + 0.15,
  glow:     Math.random() * 5 + 2,
}));

const CURSOR = {
  gradBlob1: "rgba(186,133,36,0.22)", gradBlob2: "rgba(178,102,48,0.14)",
  glowColor:  "rgba(217,153,57,0.25)",
  glowColor2: "rgba(178,102,48,0.12)",
  ringColor:  "rgba(212,169,79,0.7)",
  ringBoxShadow: "0 0 45px rgba(217,153,57,0.55), inset 0 0 12px rgba(178,102,48,0.2)",
};

export function AuthModal({ initialError = null }) {
  const reduced = useReducedMotion();
  const staging = import.meta.env.DEV && import.meta.env.MODE === "staging";
  const [loading, setLoading] = useState(null);
  const [error, setError]     = useState(initialError);

  const signIn = async (provider) => {
    setLoading(provider);
    setError(null);
    try {
      const { error } = await signInWithProvider(supabase, provider, window.location.origin);
      if (error) throw error;
    } catch {
      setError("Sign-in failed. Check your connection and try again.");
      setLoading(null);
    }
  };

  return (
    <>
      <div className="min-h-screen w-full flex items-center justify-center relative overflow-hidden bg-[#1a1208] cursor-none">

        <style>{`
          @keyframes floatParticle {
            0%   { transform: translate(0, 0) scale(1); }
            33%  { transform: translate(12px, -30px) scale(1.2); }
            66%  { transform: translate(-8px, -60px) scale(0.9); }
            100% { transform: translate(4px, -100px) scale(1.1); opacity: 0; }
          }
        `}</style>

        {/* Reactive BG */}
        <PointerEffects theme={CURSOR} reduced={reduced}/>

        {/* Static BG glows */}
        <div className="pointer-events-none absolute inset-0 z-0">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] rounded-full bg-amber-600/10 blur-[100px]" />
          <div className="absolute bottom-0 right-0 w-72 h-72 rounded-full bg-orange-500/10 blur-3xl" />
          <div className="absolute top-1/2 left-0 w-60 h-60 rounded-full bg-amber-500/10 blur-3xl" />
        </div>

        {/* Particles */}
        <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden">
          {!reduced && PARTICLES.map((p, i) => (
            <div key={i} className="absolute rounded-full"
              style={{ left: p.left, top: p.top, width: p.size, height: p.size,
                opacity: p.opacity, background: "#d4a94f",
                boxShadow: `0 0 ${p.glow}px #d4a94f`,
                animationName: "floatParticle", animationDuration: p.duration,
                animationDelay: p.delay, animationTimingFunction: "ease-in-out",
                animationIterationCount: "infinite", animationDirection: "alternate" }} />
          ))}
        </div>

        {/* Glass card */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
          className="relative z-10 w-full max-w-sm mx-4 rounded-[2rem] border border-white/10 bg-white/[0.06] backdrop-blur-xl shadow-[0_30px_80px_rgba(0,0,0,0.5)] p-10"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-[1.2rem] bg-gradient-to-br from-amber-200 to-amber-500 text-amber-950 shadow-[0_0_40px_rgba(217,153,57,0.5)]">
              <Sparkles className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-3xl font-black tracking-tight text-white">Astral</h1>
            <p className="mt-2 text-sm text-white/75 text-center">Plan your day and focus on one mission at a time.</p>
          </div>

          <div className="flex items-center gap-3 mb-6">
            <div className="flex-1 h-px bg-white/10" />
            <span className="text-[10px] uppercase tracking-widest text-white/70">Sign in to sync</span>
            <div className="flex-1 h-px bg-white/10" />
          </div>

          {staging ? (
            <form className="space-y-3 cursor-auto text-white" onSubmit={async event => {
              event.preventDefault();
              if (loading) return;
              const fields = new FormData(event.currentTarget);
              setLoading("email");
              setError(null);
              try {
                const result = await supabase.auth.signInWithPassword({
                  email: fields.get("email").trim(),
                  password: fields.get("password"),
                });
                if (result.error) throw result.error;
              } catch {
                setError("Check your staging account, password and connection.");
                setLoading(null);
              }
            }}>
              <p className="text-center text-sm text-amber-200">Astral-Staging · Test accounts only</p>
              <label className="block text-sm">Email
                <input className="mt-1 w-full rounded-xl bg-white/10 p-3" name="email" type="email" autoComplete="username" required />
              </label>
              <label className="block text-sm">Password
                <input className="mt-1 w-full rounded-xl bg-white/10 p-3" name="password" type="password" autoComplete="current-password" required />
              </label>
              <button type="submit" disabled={!!loading} className="w-full rounded-xl bg-amber-300 text-black p-3 disabled:opacity-50">
                {loading ? "Signing in…" : "Sign in to staging"}
              </button>
            </form>
          ) : (
          <div className="space-y-3">
            <AuthButton
              label="Continue with Google"
              icon={<GoogleIcon />}
              onClick={() => signIn("google")}
              loading={loading === "google"}
              disabled={!!loading}
            />
            <AuthButton
              label="Continue with GitHub"
              icon={<GitBranch className="h-5 w-5" />}
              onClick={() => signIn("github")}
              loading={loading === "github"}
              disabled={!!loading}
            />
          </div>
          )}

          <AnimatePresence>
            {error && (
              <motion.p role="alert"
                initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="mt-4 text-center text-xs text-red-400"
              >
                {error}
              </motion.p>
            )}
          </AnimatePresence>

          <p className="mt-8 text-center text-xs text-white/70 leading-relaxed">
            Missions sync across devices.<br />Focus history stays in this browser.
          </p>
        </motion.div>
      </div>

    </>
  );
}

function AuthButton({ label, icon, onClick, loading, disabled }) {
  return (
    <motion.button
      whileTap={{ scale: 0.97 }}
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed cursor-none"
    >
      {loading
        ? <Loader2 className="h-4 w-4 animate-spin" />
        : <span className="flex h-5 w-5 items-center justify-center">{icon}</span>
      }
      {label}
    </motion.button>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}