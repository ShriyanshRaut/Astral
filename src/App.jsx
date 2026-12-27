import { useEffect, createContext, useContext, useMemo, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useSpring } from "framer-motion";
import {
  Pencil, CalendarDays, Check, ChevronLeft, ChevronRight,
  Plus, Search, Sparkles, Trash2, Volume2, VolumeX, SkipForward,
  Flame, Target, AlertCircle, Tag, Clock, Settings, X, User, Sliders, ShieldCheck,
  ChevronDown, ImagePlus, Trash, UploadCloud
} from "lucide-react";

import { useStore } from "zustand";
import { themeOrder } from "./store/useStore.js";
import { supabase } from "./lib/supabase";
import { watchMissionRefresh } from "./lib/missionRefresh";
import { SyncIndicator } from "./components/SyncIndicator";
import { PointerEffects } from "./components/PointerEffects";
import { MissionEditor, TrashSheet, MissionTransfer } from "./components/MissionTools";
import { repeatOptions } from "./lib/missionTools";
import { ScheduleDialog } from "./components/ScheduleDialog";
import { Analytics } from "./components/ProductivityReport";
import { FocusMode, FocusHistory } from "./components/FocusMode";
import { useFocus } from "./lib/useFocus";
import { AskAstral } from "./components/AskAstral";
import { DailySummary } from "./components/DailySummary";
import { ProductivityInsights } from "./components/ProductivityInsights";
import { WeekInsights } from "./components/WeekInsights";
import { ReminderSettings, ReminderDelivery } from "./components/Reminders";
import { distinctTags, matchesTag, sortMissions } from "./lib/missionList";
import { suggestMission } from "./lib/smartEntry";
import { dueCounts, suggestTimes } from "./lib/schedule";
import { UserProfile } from "./components/UserProfile";

import { countByDay, getLocalIsoDate, shiftDay, streakDays, weekSummary } from "./lib/productivity";

const AUDIO_TRACKS = [
  { name: "Lo-Fi Study",   url: "https://cdn.pixabay.com/audio/2022/05/27/audio_1808fbf07a.mp3" },
  { name: "Chill Beats",   url: "https://cdn.pixabay.com/audio/2026/03/24/audio_cff6ecc835.mp3" },
  { name: "Night Rain",    url: "https://cdn.pixabay.com/audio/2025/05/31/audio_41498a0307.mp3" },
  { name: "Coffee Shop",   url: "https://cdn.pixabay.com/audio/2022/11/22/audio_febc508520.mp3" },
  { name: "Ambient Space", url: "https://cdn.pixabay.com/audio/2026/03/05/audio_4bcdfdf1cb.mp3" },
];

const PRIORITY_OPTIONS = [
  { value: "low",      label: "Low Priority",  dot: "bg-gray-400"   },
  { value: "medium",   label: "Med Priority",  dot: "bg-blue-400"   },
  { value: "high",     label: "High Priority", dot: "bg-orange-400" },
  { value: "critical", label: "Critical",      dot: "bg-red-400"    },
];

const themes = {
  dark: {
    bg: "#030712",
    gradBlob1: "rgba(91,33,182,0.18)", gradBlob2: "rgba(6,182,212,0.10)",
    particleColor: "#a78bfa", ringColor: "rgba(167,139,250,0.7)",
    glowColor: "rgba(139,92,246,0.25)", glowColor2: "rgba(109,40,217,0.12)",
    ringBoxShadow: "0 0 45px rgba(139,92,246,0.55),inset 0 0 12px rgba(109,40,217,0.2)",
    background: "bg-[#030712] text-white",
    card: "border-white/10 bg-white/[0.06] text-white shadow-[0_20px_60px_rgba(0,0,0,0.4)] backdrop-blur-md",
    subtle: "text-white/70", input: "bg-white/5 border-white/10 placeholder:text-white/35",
    button: "border border-white/10 bg-white/5 text-white hover:bg-white/10",
    accent: "from-cyan-400 via-violet-500 to-fuchsia-500",
    activeCalendar: "border-cyan-400/40 bg-gradient-to-br from-cyan-500/30 via-violet-500/30 to-fuchsia-500/30 shadow-[0_0_20px_rgba(34,211,238,0.25)]",
    progress: "from-cyan-400 to-fuchsia-500", progressStart: "#22d3ee", progressEnd: "#d946ef",
    cardHoverGlow: "rgba(139,92,246,0.25)", accentText: "text-white",
    overlayColor: "rgba(3,7,18,0.55)",
    transitionBoxShadow: "0 0 0 1px rgba(139,92,246,0.7),0 0 40px rgba(139,92,246,0.45),0 0 80px rgba(109,40,217,0.25)",
  },
  pink: {
    bg: "#14040f",
    gradBlob1: "rgba(255,0,128,0.18)", gradBlob2: "rgba(236,72,153,0.12)",
    particleColor: "#f472b6", ringColor: "rgba(244,114,182,0.75)",
    glowColor: "rgba(236,72,153,0.25)", glowColor2: "rgba(217,70,239,0.12)",
    ringBoxShadow: "0 0 45px rgba(236,72,153,0.55),inset 0 0 12px rgba(217,70,239,0.2)",
    background: "bg-[#14040f] text-pink-50",
    card: "border-pink-300/10 bg-pink-200/[0.06] text-pink-50 shadow-[0_20px_60px_rgba(0,0,0,0.4)] backdrop-blur-md",
    subtle: "text-pink-100/70", input: "bg-pink-200/10 border-pink-200/10 placeholder:text-pink-100/40",
    button: "border border-pink-300/20 bg-pink-200/10 text-pink-50 hover:bg-pink-200/20",
    accent: "from-pink-400 via-fuchsia-500 to-rose-500",
    activeCalendar: "border-pink-400/40 bg-gradient-to-br from-pink-500/30 via-fuchsia-500/30 to-rose-500/30 shadow-[0_0_20px_rgba(236,72,153,0.25)]",
    progress: "from-pink-400 to-rose-500", progressStart: "#f472b6", progressEnd: "#f43f5e",
    cardHoverGlow: "rgba(236,72,153,0.25)", accentText: "text-white",
    overlayColor: "rgba(20,4,15,0.55)",
    transitionBoxShadow: "0 0 0 1px rgba(236,72,153,0.75),0 0 40px rgba(236,72,153,0.5),0 0 80px rgba(217,70,239,0.3)",
  },
  beige: {
    bg: "#1a1208",
    gradBlob1: "rgba(180,130,60,0.22)", gradBlob2: "rgba(140,95,30,0.15)",
    particleColor: "#d4a94f", ringColor: "rgba(184,133,42,0.65)",
    glowColor: "rgba(200,150,50,0.35)", glowColor2: "rgba(180,130,40,0.18)",
    ringBoxShadow: "0 0 18px rgba(180,120,30,0.35),inset 0 0 8px rgba(212,169,79,0.15)",
    background: "bg-[#1a1208] text-[#f0e6d0]",
    card: "border-[#c8a96a]/20 bg-[#2e2010]/70 text-[#f0e6d0] shadow-[0_20px_50px_rgba(0,0,0,0.45)] backdrop-blur-md",
    subtle: "text-[#c8a96a]", input: "bg-[#241a0a] border-[#8a6a30]/40 placeholder:text-[#c8a96a]/50",
    button: "border border-[#8a6a30]/30 bg-[#2e2010]/60 text-[#f0e6d0] hover:bg-[#3d2c10]/80",
    accent: "from-[#c49a3c] via-[#b8852a] to-[#9e6e1a]",
    activeCalendar: "border-[#b8852a] bg-gradient-to-br from-[#d4aa55] via-[#c49535] to-[#a87820] shadow-[0_0_20px_rgba(180,130,40,0.35)]",
    progress: "from-[#c49a3c] to-[#9e6e1a]", progressStart: "#c49a3c", progressEnd: "#9e6e1a",
    cardHoverGlow: "rgba(196,154,60,0.25)", accentText: "text-[#1a1208]",
    overlayColor: "rgba(26,18,8,0.55)",
    transitionBoxShadow: "0 0 0 1px rgba(212,169,79,0.75),0 0 40px rgba(196,154,60,0.55),0 0 80px rgba(180,130,40,0.3)",
  },
};

function buildCustomTheme(imageUrl, palette) {
  const p = palette.primary;
  const s = palette.secondary;
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const hex  = (c) => "#" + c.map(v => v.toString(16).padStart(2,"0")).join("");
  return {
    isCustom: true,
    wallpaperUrl: imageUrl,
    bg: "transparent",
    gradBlob1: rgba(p,0.28), gradBlob2: rgba(s,0.18),
    particleColor: hex(p),
    ringColor: rgba(p,0.75),
    glowColor: rgba(p,0.35), glowColor2: rgba(p,0.15),
    ringBoxShadow: `0 0 45px ${rgba(p,0.55)},inset 0 0 12px ${rgba(s,0.2)}`,
    background: "text-white",
    card: "border-white/15 bg-white/[0.03] text-white shadow-[0_20px_60px_rgba(0,0,0,0.55)] backdrop-blur-2xl",
    subtle: "text-white/65",
    input: "bg-white/[0.08] border-white/15 placeholder:text-white/40 backdrop-blur-xl",
    button: "border border-white/15 bg-white/[0.08] text-white hover:bg-white/[0.18] backdrop-blur-xl",
    accent: "from-white/30 via-white/20 to-white/10",
    accentGradient: `linear-gradient(135deg,${hex(p)},${hex(s)})`,
    activeCalendar: "border-white/40 bg-white/20",
    progress: "from-white/70 to-white/40",
    progressStart: hex(p), progressEnd: hex(s),
    cardHoverGlow: rgba(p,0.35), accentText: "text-white",
    overlayColor: "rgba(0,0,0,0.45)",
    transitionBoxShadow: `0 0 0 1px ${rgba(p,0.75)},0 0 40px ${rgba(p,0.5)},0 0 80px ${rgba(s,0.3)}`,
  };
}

function extractPalette(imgEl) {
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 80;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(imgEl, 0, 0, 80, 80);
    const data = ctx.getImageData(0, 0, 80, 80).data;
    const buckets = {};
    for (let i = 0; i < data.length; i += 16) {
      const r = Math.round(data[i]   / 32) * 32;
      const g = Math.round(data[i+1] / 32) * 32;
      const b = Math.round(data[i+2] / 32) * 32;
      const key = `${r},${g},${b}`;
      buckets[key] = (buckets[key] || 0) + 1;
    }
    const sorted = Object.entries(buckets)
      .sort((a,b) => b[1]-a[1])
      .map(([k]) => k.split(",").map(Number))
      .filter(([r,g,b]) => { const l=0.299*r+0.587*g+0.114*b; return l>30 && l<225; });
    resolve({
      primary:   sorted[0] || [120,80,200],
      secondary: sorted[3] || [60,40,160],
      light:     sorted[6] || [200,160,240],
    });
  });
}

const PARTICLES = Array.from({ length: 24 }, () => ({
  left:`${Math.random()*100}%`, top:`${Math.random()*100}%`,
  size:`${Math.random()*3+1}px`, duration:`${Math.random()*15+10}s`,
  delay:`-${Math.random()*10}s`, opacity:Math.random()*0.6+0.15, glow:Math.random()*6+3,
  tx1:`${Math.random()>0.5?"":"-"}${Math.floor(Math.random()*40+10)}px`,
  ty1:`-${Math.floor(Math.random()*60+20)}px`,
  tx2:`${Math.random()>0.5?"":"-"}${Math.floor(Math.random()*30+5)}px`,
  ty2:`-${Math.floor(Math.random()*80+30)}px`,
  ty3:`-${Math.floor(Math.random()*100+40)}px`,
}));

function Particle({ data, color }) {
  return (
    <div className="absolute rounded-full pointer-events-none"
      style={{ left:data.left, top:data.top, width:data.size, height:data.size,
        opacity:data.opacity, background:color, boxShadow:`0 0 ${data.glow}px ${color}`,
        animationName:"floatParticle", animationDuration:data.duration,
        animationDelay:data.delay, animationTimingFunction:"ease-in-out",
        animationIterationCount:"infinite", animationDirection:"alternate" }} />
  );
}

function ProgressRing({ progress, t }) {
  const r = 52, circ = 2 * Math.PI * r;
  return (
    <div className="relative flex items-center justify-center transition-all duration-500" style={{ width:130, height:130 , borderRadius:"9999px",boxShadow:t.ringBoxShadow}}>
      <svg width="130" height="130" style={{ transform:"rotate(-90deg)" }}>
        <circle cx="65" cy="65" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="8" />
        <motion.circle cx="65" cy="65" r={r} fill="none" stroke={`url(#${"progressGradient"})`}
          strokeWidth="8" strokeLinecap="round" strokeDasharray={circ}
          animate={{ strokeDashoffset: circ - (progress/100)*circ }}
          transition={{ type:"spring", stiffness:60, damping:14 }} />
        <defs>
          <linearGradient id={"progressGradient"} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%"   stopColor={t.progressStart} />
            <stop offset="100%" stopColor={t.progressEnd}   />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute flex flex-col items-center justify-center">
        <span className="text-xl font-black leading-none">{progress}%</span>
        <span className={`text-[10px] tracking-widest uppercase ${t.subtle}`}>done</span>
      </div>
    </div>
  );
}

const ReducedEffects = createContext(false);

function MagneticButton({ children, className, onClick, strength=0.35, title, style, disabled }) {
  const reduced = useContext(ReducedEffects);
  const center = useRef(null);
  const x = useSpring(0,{stiffness:250,damping:24});
  const y = useSpring(0,{stiffness:250,damping:24});
  function onMove(e) {
    // Measure the resting center once per hover. Measuring the moving button
    // on every event forces layout and feeds its own translation back into it.
    if (!center.current || center.current.scrollY !== window.scrollY) {
      const rect = e.currentTarget.getBoundingClientRect();
      center.current = {
        scrollY: window.scrollY,
        x: rect.left + rect.width/2 - x.get(),
        y: rect.top + rect.height/2 - y.get(),
      };
    }
    x.set((e.clientX - center.current.x) * strength);
    y.set((e.clientY - center.current.y) * strength);
  }
  function onLeave() {
    center.current = null;
    x.set(0);
    y.set(0);
  }
  return (
    <motion.button style={{x,y,...style,transitionProperty:"color, background-color, border-color, opacity"}}
      onMouseMove={reduced ? undefined : onMove}
      onMouseLeave={onLeave} onClick={onClick} className={className}
      whileTap={{ scale:0.96 }} title={title} disabled={disabled}>
      {children}
    </motion.button>
  );
}

function GlowCard({ children, className, glowColor, transitionGlow, style }) {
  return (
    <div className={`relative glow-panel ${className}`} style={style}>
      <div aria-hidden="true" className="panel-highlight pointer-events-none absolute inset-0 rounded-[inherit]"
        style={{
          opacity: transitionGlow ? 1 : undefined,
          boxShadow: transitionGlow || `0 0 0 1px ${glowColor},0 0 30px ${glowColor}`,
          background: `radial-gradient(circle at 50% 0%,${glowColor} 0%,transparent 70%)`,
        }}/>
      <div className="relative z-10">{children}</div>
    </div>
  );
}

function PrioritySelect({ value, onChange, t }) {
  const [open, setOpen]     = useState(false);
  const [coords, setCoords] = useState({ top:0, left:0 });
  const btnRef = useRef(null);
  const sel    = PRIORITY_OPTIONS.find(o=>o.value===value) || PRIORITY_OPTIONS[1];
  const handleOpen = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setCoords({ top:r.bottom+6, left:r.left });
    }
    setOpen(o=>!o);
  };
  useEffect(()=>{
    const h=(e)=>{
      const dd=document.getElementById("priority-dropdown");
      if(btnRef.current && !btnRef.current.contains(e.target) && dd && !dd.contains(e.target)) setOpen(false);
    };
    document.addEventListener("click",h);
    return ()=>document.removeEventListener("click",h);
  },[]);
  return (
    <>
      <button ref={btnRef} type="button" onClick={handleOpen}
        className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold outline-none cursor-none transition-all duration-200 border ${t.input}`}>
        <span className={`w-2.5 h-2.5 rounded-full ${sel.dot} shrink-0`} />
        <span className="whitespace-nowrap">{sel.label}</span>
        <ChevronDown className={`w-3 h-3 opacity-50 transition-transform ${open?"rotate-180":""}`} />
      </button>
      {open && createPortal(
        <div className="fixed z-[999999]" style={{ top:coords.top, left:coords.left }}>
          <motion.div id="priority-dropdown"
            initial={{ opacity:0,y:-6,scale:0.97 }} animate={{ opacity:1,y:0,scale:1 }}
            exit={{ opacity:0,y:-6,scale:0.97 }} transition={{ duration:0.15 }}
            className={`min-w-[160px] rounded-xl border overflow-hidden shadow-2xl ${t.card}`}
            style={{ backdropFilter:"blur(16px)" }}>
            {PRIORITY_OPTIONS.map(opt=>(
              <button key={opt.value} type="button" onClick={()=>{ onChange(opt.value); setOpen(false); }}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-xs font-semibold transition-all cursor-none ${opt.value===value?"bg-white/10":"hover:bg-white/5"}`}>
                <span className={`w-2.5 h-2.5 rounded-full ${opt.dot} shrink-0`} />
                <span>{opt.label}</span>
                {opt.value===value && <span className="ml-auto text-[10px] opacity-60">✓</span>}
              </button>
            ))}
          </motion.div>
        </div>, document.body
      )}
    </>
  );
}

function WallpaperModal({ isOpen, onClose, onApply, onClear, hasCustom, t }) {
  const [dragging,    setDragging]    = useState(false);
  const [preview,     setPreview]     = useState(null);
  const [loading,     setLoading]     = useState(false);
  const [palPreview,  setPalPreview]  = useState(null);
  const fileRef = useRef(null);

  const processFile = async (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    setLoading(true); setPalPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    const img = new Image();
    img.onload = async () => {
      const pal = await extractPalette(img);
      setPalPreview(pal);
      setLoading(false);
    };
    img.src = url;
  };

  const handleDrop = (e) => {
    e.preventDefault(); setDragging(false);
    processFile(e.dataTransfer.files[0]);
  };

  const handleApply = () => {
    if (!preview || !palPreview) return;
    onApply(preview, palPreview);
    onClose();
  };

  if (!isOpen) return null;
  const swatch = (c) => c ? `rgb(${c[0]},${c[1]},${c[2]})` : "#888";

  return createPortal(
    <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
      className="fixed inset-0 z-[99990] flex items-center justify-center bg-black/70 backdrop-blur-sm px-4"
      onClick={e=>e.target===e.currentTarget && onClose()}>
      <motion.div initial={{ scale:0.93,opacity:0,y:24 }} animate={{ scale:1,opacity:1,y:0 }}
        exit={{ scale:0.93,opacity:0,y:24 }}
        className={`astral-panel w-full max-w-lg rounded-[2rem] border p-8 shadow-2xl relative ${t.card}`}>

        <button onClick={onClose}
          className={`absolute top-6 right-6 p-2 rounded-full border transition-all hover:bg-white/10 ${t.button}`}>
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-2xl font-black mb-2 flex items-center gap-3">
          <ImagePlus className="w-6 h-6" /> Custom Wallpaper
        </h2>
        <p className={`text-sm mb-6 ${t.subtle}`}>
          Upload any image — the UI adapts its glow, cursor aura, and accents to match.
        </p>

        <div
          onDragOver={e=>{ e.preventDefault(); setDragging(true); }}
          onDragLeave={()=>setDragging(false)}
          onDrop={handleDrop}
          onClick={()=>fileRef.current?.click()}
          className={`relative rounded-2xl border-2 border-dashed transition-all duration-300 cursor-pointer overflow-hidden
            ${dragging ? "border-white/60 scale-[1.02]" : "border-white/20 hover:border-white/40"}
            ${preview ? "h-52" : "h-40 flex items-center justify-center"}`}>
          {preview ? (
            <>
              <img src={preview} alt="preview" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                <span className="text-white text-sm font-bold">Change image</span>
              </div>
            </>
          ) : (
            <div className={`flex flex-col items-center gap-3 ${t.subtle}`}>
              <UploadCloud className="w-10 h-10" />
              <span className="text-sm font-semibold">Drop image here or click to browse</span>
              <span className="text-xs opacity-60">PNG, JPG, WEBP — any wallpaper</span>
            </div>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" className="hidden"
          onChange={e=>processFile(e.target.files[0])} />

        <AnimatePresence>
          {palPreview && !loading && (
            <motion.div initial={{ opacity:0,y:8 }} animate={{ opacity:1,y:0 }}
              className="mt-5 flex items-center gap-3">
              <span className={`text-xs font-bold uppercase tracking-widest ${t.subtle}`}>Extracted palette</span>
              <div className="flex gap-2">
                {[palPreview.primary, palPreview.secondary, palPreview.light].map((c,i)=>(
                  <div key={i} className="w-7 h-7 rounded-full border-2 border-white/20"
                    style={{ background:swatch(c), boxShadow:`0 0 12px ${swatch(c)}` }} />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {loading && (
          <div className={`mt-4 text-sm ${t.subtle} flex items-center gap-2`}>
            <motion.div animate={{ rotate:360 }} transition={{ repeat:Infinity,duration:1,ease:"linear" }}
              className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full" />
            Extracting palette…
          </div>
        )}

        <div className="flex gap-3 mt-6">
          <MagneticButton onClick={handleApply} disabled={!preview||!palPreview||loading}
            className="flex-1 rounded-xl py-3 text-sm font-bold transition-all duration-300 disabled:opacity-40 text-white"
            style={palPreview ? { background:`linear-gradient(135deg,rgb(${palPreview.primary}),rgb(${palPreview.secondary}))` } : undefined}>
            {loading ? "Extracting…" : "Apply Wallpaper"}
          </MagneticButton>
          {hasCustom && (
            <MagneticButton onClick={()=>{ onClear(); onClose(); }}
              className={`rounded-xl px-4 py-3 text-sm hover:bg-red-500/20 hover:text-red-400 hover:border-red-400/40 ${t.button}`}>
              <Trash className="w-4 h-4" />
            </MagneticButton>
          )}
        </div>
      </motion.div>
    </motion.div>,
    document.body
  );
}

export default function App({ store, user, signOut }) {
  const {
    tasks: allTasks, importMissions, editTask, moveToTrash, restoreTasks, loaded, analyticsError, settings, setSettings, theme, setTheme, syncStatus, liveStatus, busy, refreshing, error, pendingId: storePending,
    addTask: saveTask, rescheduleTask, toggleTask, deleteTask, clearCompleted, fetchCloudTasks,
  } = useStore(store);
  const tasks = useMemo(()=>allTasks.filter(t=>!t.trashedAt),[allTasks]);
  const trash = useMemo(()=>allTasks.filter(t=>t.trashedAt),[allTasks]);
  const [editor,setEditor] = useState(null);
  const [showTrash,setShowTrash] = useState(false);
  const [undo,setUndo] = useState([]);
  const titleField = useRef(null);
  const searchField = useRef(null);
  const focus = useFocus(user.id);
  const wallpaperKey = "astral-wallpaper-v2:" + user.id;
  const [customTheme, setCustomTheme] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(wallpaperKey));
      return saved?.wallpaperUrl?.startsWith("data:image/") ? saved : null;
    } catch { return null; }
  });
  const [wallpaperError, setWallpaperError] = useState("");
  const [outgoingTheme, setOutgoingTheme] = useState(theme);
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const locked = busy || !!error || !online;

  const [input, setInput]     = useState("");
  const [priority, setPriority] = useState("medium");
  const [tagInput, setTagInput] = useState("");
  const [dueTime, setDueTime]   = useState("");
  const [query, setQuery]       = useState("");
  const [filter, setFilter]     = useState("all");
  const [sortOrder, setSortOrder] = useState("newest");
  const [activeTag, setActiveTag] = useState(null);
  const [selectedDate, setSelectedDate] = useState(() => getLocalIsoDate());
  const [smartEntry, setSmartEntry] = useState(false);
  const [showTimes, setShowTimes] = useState(false);
  const [editing, setEditing] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const today = getLocalIsoDate(now);
  const minute = today + "T" + now.toTimeString().slice(0, 5);
  const { due, overdue } = useMemo(() => dueCounts(tasks, now), [tasks, now]);
  useEffect(() => {
    let timer;
    function checkDate() {
      clearTimeout(timer);
      const now = new Date();
      setNow(now);
      timer = setTimeout(checkDate, 60100 - now.getSeconds() * 1000 - now.getMilliseconds());
    }
    timer = setTimeout(checkDate, 0);
    window.addEventListener("focus", checkDate);
    document.addEventListener("visibilitychange", checkDate);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", checkDate);
      document.removeEventListener("visibilitychange", checkDate);
    };
  }, []);
  function selectDay(iso) {
    setSelectedDate(iso);
    setActiveTag(null);
  }
  const [audioOn, setAudioOn]   = useState(false);
  const [trackIndex, setTrackIndex] = useState(0);
  const [isChangingTheme, setIsChangingTheme] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen]   = useState(false);
  const [isWallpaperOpen, setIsWallpaperOpen] = useState(false);
  const wallpaperRef = useRef(null);
  const t = customTheme || themes[theme];

  const audioRef      = useRef(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = settings.volume;
  }, [settings.volume]);

  useEffect(()=>{
    if(!audioRef.current) return;
    audioRef.current.load();
    if(audioOn) audioRef.current.play().catch(()=>setAudioOn(false));
    else audioRef.current.pause();
  },[audioOn,trackIndex]);

  const removeWallpaper=()=>{
    setCustomTheme(null);
    try {
      localStorage.removeItem(wallpaperKey);
      setWallpaperError("");
    } catch { setWallpaperError("Wallpaper could not be removed from browser storage."); }
  };

  const changeTheme=(next)=>{
    if(next===theme && !customTheme) return;
    setOutgoingTheme(theme);
    setIsChangingTheme(true);
    setTimeout(()=>{
      setTheme(next); removeWallpaper();
      setTimeout(()=>setIsChangingTheme(false),220);
    },80);
  };

  const applyWallpaper=(imageUrl, palette)=>{
    setOutgoingTheme(theme);
    setIsChangingTheme(true);
    fetch(imageUrl).then(r=>r.blob()).then(blob=>new Promise((res,reject)=>{
      const reader=new FileReader(); reader.onload=()=>res(reader.result); reader.onerror=()=>reject(reader.error); reader.readAsDataURL(blob);
    })).then(base64=>{
      const built=buildCustomTheme(base64, palette);
      setCustomTheme(built);
      try {
        localStorage.setItem(wallpaperKey, JSON.stringify(built));
        setWallpaperError("");
      } catch {
        setWallpaperError("Wallpaper applied for this session only. Browser storage is full or unavailable.");
      }
    }).catch(() => setWallpaperError("Could not load that wallpaper.")).finally(() => {
      setTimeout(()=>setIsChangingTheme(false),320);
    });
  };

  const clearWallpaper=()=>{
    setIsChangingTheme(true);
    removeWallpaper();
    setTimeout(()=>setIsChangingTheme(false),220);
  };

  const dailyTasks = useMemo(() => tasks.filter(t => t.date === selectedDate), [tasks, selectedDate]);
  const uniqueTags = useMemo(() => distinctTags(dailyTasks.flatMap(t => t.tags)), [dailyTasks]);
  const tag = uniqueTags.find(label => label.toLowerCase() === activeTag?.toLowerCase()) ?? null;
  const filteredTasks = useMemo(() => sortMissions(dailyTasks.filter(task => {
    const matches = value => value.toLowerCase().includes(query.toLowerCase());
    return (matches(task.text) || matches(task.notes) || task.checklist.some(item=>matches(item.text)) || task.tags.some(matches)) &&
      (filter==="all" || (filter==="active" && !task.completed) || (filter==="done" && task.completed)) &&
      matchesTag(task, tag);
  }), sortOrder), [dailyTasks, query, filter, tag, sortOrder]);
  const completedIds = filteredTasks.filter(task => task.completed).map(task => task.id);

  const counts = useMemo(() => countByDay(tasks), [tasks]);
  const week = useMemo(() => weekSummary(counts, selectedDate), [counts, selectedDate]);
  const currentStreak = useMemo(() => streakDays(counts, today, settings.forgivingStreak),
    [counts, today, settings.forgivingStreak]);
  const completedOnDate = counts.get(selectedDate)?.done ?? 0;
  const progress = dailyTasks.length ? Math.round(completedOnDate / dailyTasks.length * 100) : 0;
  const goalPct = Math.min(100, (completedOnDate / settings.dailyGoal) * 100);

  const resetDraft = useCallback(() => {
    setInput(""); setTagInput(""); setDueTime(""); setPriority("medium"); setShowTimes(false);
  }, []);

  const timeChoices = useMemo(() => showTimes && !smartEntry
    ? suggestTimes(tasks, selectedDate, now, dueTime) : [],
    [showTimes, smartEntry, tasks, selectedDate, now, dueTime]);

  const suggestion = smartEntry && input.trim()
    ? suggestMission({ input, today, now, selectedDate, priority, tagInput, dueTime })
    : null;
  const draftLocked = (busy && !refreshing) || !!storePending;

  async function addTask() {
    if (smartEntry) {
      if (!suggestion || suggestion.error || draftLocked) return;
      setInput(suggestion.text);
      setPriority(suggestion.priority);
      setTagInput(suggestion.tags.join(", "));
      setDueTime(suggestion.dueTime);
      selectDay(suggestion.date);
      setSmartEntry(false);
      return;
    }
    const text = input.trim();
    if (!text || locked) return;
    const tags = distinctTags(tagInput.split(","));
    if (await saveTask({ text, date: selectedDate, priority, tags, dueTime })) resetDraft();
  }

  const reloadMissions = useCallback(async () => {
    const { pendingId } = store.getState();
    if (await fetchCloudTasks() && pendingId && store.getState().tasks.some(t => t.id === pendingId)) {
      resetDraft();
    }
  }, [store, fetchCloudTasks, resetDraft]);

  useEffect(() => watchMissionRefresh(store, reloadMissions, window, 250, {
    owner: user.id,
    client: import.meta.env.VITE_ASTRAL_REALTIME === "true" ? supabase : null,
  }), [store, reloadMissions, user.id]);

  async function saveSchedule(task, date, time) {
    if (!await rescheduleTask(task, date, time)) return false;
    setEditing(null);
    selectDay(date);
    setFilter("all");
    setQuery("");
    return true;
  }

  useEffect(()=>{
    function shortcut(e) {
      if (e.defaultPrevented || e.isComposing || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
        isSettingsOpen || isWallpaperOpen || document.querySelector("dialog[open]") ||
        e.target?.closest?.("input,textarea,select,[contenteditable]")) return;
      const target = e.key === "/" ? searchField.current : e.key === "n" ? titleField.current : null;
      if (target) { e.preventDefault(); target.focus(); }
    }
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[isSettingsOpen,isWallpaperOpen]);

  async function saveEdit(task,draft) {
    if (!await editTask(task,draft)) return false;
    setEditor(null);
    selectDay(draft.date);
    setFilter("all"); setQuery(""); setActiveTag(null);
    return true;
  }
  async function discard(ids,date) {
    if (ids.every(id=>tasks.find(task=>task.id===id)?.extended)) {
      if (await moveToTrash(ids,date)) setUndo(ids);
    } else if (window.confirm("Trash is unavailable until the database update. Permanently delete "+ids.length+" mission(s)?")) {
      if (date) await clearCompleted(date,ids);
      else await deleteTask(ids[0]);
    }
  }
  const restorable=undo.filter(id=>trash.some(task=>task.id===id));
  const cardTransitionGlow=isChangingTheme?t.transitionBoxShadow:undefined;
  const accentStyle=customTheme?.accentGradient?{ background:customTheme.accentGradient, color:"#fff" }:undefined;

  return (
    <ReducedEffects.Provider value={settings.reducedEffects}>
      <ReminderDelivery owner={user.id} minute={minute} due={online && syncStatus === "synced" && due > 0} />
      {editor && <MissionEditor task={editor} theme={t} close={()=>setEditor(null)} locked={locked} error={error} save={saveEdit}/>}
      {showTrash && <TrashSheet tasks={trash} theme={t} close={()=>setShowTrash(false)} locked={locked} error={error}
        restore={restoreTasks} remove={deleteTask}/>}
      {editing && <ScheduleDialog task={editing} today={today} theme={t} locked={locked}
        close={() => setEditing(null)} save={saveSchedule}/>}
      <div className={`app-root ${settings.reducedEffects ? "reduced-effects" : ""} min-h-screen overflow-hidden cursor-none flex items-center justify-center ${t.background}`}
        style={{ backgroundColor: customTheme?"transparent":t.bg }}>
        <style>{`
          @keyframes floatParticle {
            0%{transform:translate(0,0) scale(1);} 33%{transform:translate(15px,-35px) scale(1.2);}
            66%{transform:translate(-10px,-65px) scale(0.9);} 100%{transform:translate(5px,-110px) scale(1.1);opacity:0;}
          }
          .no-scrollbar::-webkit-scrollbar{display:none;} .no-scrollbar{-ms-overflow-style:none;scrollbar-width:none;}
          input[type=range]{-webkit-appearance:none;width:100%;background:transparent;}
          input[type=range]::-webkit-slider-runnable-track{height:6px;background:rgba(255,255,255,0.1);border-radius:3px;}
          input[type=range]::-webkit-slider-thumb{height:18px;width:18px;border-radius:50%;background:#fff;-webkit-appearance:none;margin-top:-6px;box-shadow:0 0 10px rgba(255,255,255,0.5);}
        `}</style>

        <audio ref={audioRef} src={AUDIO_TRACKS[trackIndex].url} loop />

        {customTheme?.wallpaperUrl && (
          <>
            <div ref={wallpaperRef} className="pointer-events-none fixed z-0"
              style={{
                inset:"-40px",
                backgroundImage:`url(${customTheme.wallpaperUrl})`,
                backgroundSize:"cover", backgroundPosition:"center",
                transform: settings.reducedEffects ? "none" : "scale(1.06)",
                willChange:settings.reducedEffects ? "auto" : "transform",
              }} />
            <div className="pointer-events-none fixed inset-0 z-[1]"
              style={{ background:"radial-gradient(ellipse at center,rgba(0,0,0,0.2) 0%,rgba(0,0,0,0.55) 100%)" }} />
          </>
        )}

        <PointerEffects theme={t} custom={!!customTheme} wallpaper={wallpaperRef} reduced={settings.reducedEffects}/>
        {!settings.reducedEffects && (
          <div className="pointer-events-none fixed inset-0 z-[3] overflow-hidden">
            {PARTICLES.map((p,i)=><Particle key={i} data={p} color={t.particleColor} />)}
          </div>
        )}

        <div className={`dashboard-panels ${customTheme ? "has-wallpaper" : ""} flex w-full max-w-[1380px] items-stretch gap-6 px-5 py-5 scale-[0.95] origin-top relative z-10`}>

          <div className="min-w-0 flex-1 flex flex-col gap-5">
            <GlowCard glowColor={t.cardHoverGlow} transitionGlow={cardTransitionGlow}
              className={`glass-card flex-1 rounded-[1.4rem] border p-5 ${t.card}`}>

              <div className="mb-6 flex flex-wrap gap-y-3 items-start justify-between">
                <div>
                  <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-xs">
                    <Sparkles className="h-3.5 w-3.5" /> Welcome back, {settings.userName}.
                  </div>
                  <h1 className="text-3xl font-black tracking-tight leading-tight">Astral ✨</h1>
                  <p className={`mt-3 text-base ${t.subtle}`}>
                    {customTheme
                      ? "Your universe. Your wallpaper. Your rules."
                      : "Mission control for focus, flow, and deep work."}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 z-50">
                  <SyncIndicator liveStatus={liveStatus} status={online ? syncStatus : "offline"} onRefresh={reloadMissions} disabled={busy || !online} />
                  <MagneticButton onClick={()=>setAudioOn(a=>!a)} className={`rounded-full p-2 ${t.button}`}>
                    {audioOn?<Volume2 className="h-4 w-4"/>:<VolumeX className="h-4 w-4"/>}
                  </MagneticButton>
                  <AnimatePresence>
                    {audioOn && (
                      <motion.div initial={{ width:0,opacity:0,scale:0.8 }} animate={{ width:"auto",opacity:1,scale:1 }}
                        exit={{ width:0,opacity:0,scale:0.8 }} className="flex items-center gap-2 origin-left overflow-hidden">
                        <div className={`flex items-center justify-center rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest ${t.button} whitespace-nowrap`}>
                          {AUDIO_TRACKS[trackIndex].name}
                        </div>
                        <MagneticButton onClick={()=>setTrackIndex(i=>(i+1)%AUDIO_TRACKS.length)} className={`rounded-full p-2 ${t.button}`} title="Next Track">
                          <SkipForward className="h-4 w-4"/>
                        </MagneticButton>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div className="w-px h-6 bg-current opacity-20 mx-1"/>

        <div className="flex items-center gap-2 pl-2">
          {themeOrder.map(th=>(
            <MagneticButton
              key={th}
              onClick={()=>changeTheme(th)}
              className={`rounded-full px-4 py-2 text-sm transition-all duration-300 ${
                theme===th&&!customTheme
                  ?`bg-gradient-to-r ${t.accent} ${t.accentText} shadow-lg`
                  :t.button
              }`}
            >
              {th.charAt(0).toUpperCase()+th.slice(1)}
            </MagneticButton>
          ))}
        </div>
                  <MagneticButton
                    onClick={()=>setIsWallpaperOpen(true)}
                    className={`min-w-[130px] rounded-full px-6 py-2 text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-300 ${
                      customTheme
                        ? "border border-white/40 bg-white/15 text-white backdrop-blur-xl"
                        : t.button
                    }`}
                    style={
                      customTheme
                        ? { boxShadow:`0 0 20px ${t.glowColor}` }
                        : undefined
                    }
                  >
                    <ImagePlus className="h-3.5 w-3.5"/>
                    {customTheme ? "Wallpaper ✓" : "Custom"}
                  </MagneticButton>

                  <div className="mx-2 h-8 w-px bg-white/10 shrink-0"/>
                  {loaded && <Analytics owner={user.id} tasks={tasks} history={focus.state.history} today={today} theme={t} analyticsError={analyticsError}/>}
                  <MagneticButton title="Settings" onClick={()=>setIsSettingsOpen(true)} className={`rounded-full p-2 ${t.button}`}>
                    <Settings className="h-4 w-4"/>
                  </MagneticButton>
                </div>
              </div>

              <div className={`rounded-[1.4rem] border p-4 ${t.card}`}>
                <div className="mb-5 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xl font-semibold"><CalendarDays className="h-5 w-5"/> Orbit calendar</div>
                    <p className={`mt-1 text-sm ${t.subtle}`}>{week.days[0].date.toLocaleDateString("en-US",{month:"short",day:"numeric"})} – {week.days[6].date.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})}</p>
                  </div>
                  <div className="flex gap-2">
                    <MagneticButton onClick={()=>selectDay(today)} className={`rounded-xl px-3 text-xs ${t.button}`}>Today</MagneticButton>
                    <MagneticButton title="Previous week" onClick={()=>selectDay(shiftDay(selectedDate,-7))} className={`rounded-xl p-3 ${t.button}`}><ChevronLeft className="h-4 w-4"/></MagneticButton>
                    <MagneticButton title="Next week" onClick={()=>selectDay(shiftDay(selectedDate,7))} className={`rounded-xl p-3 ${t.button}`}><ChevronRight className="h-4 w-4"/></MagneticButton>
                  </div>
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {week.days.map(({iso, date: day, total: dayTasks, done})=>{
                    const isActive=iso===selectedDate;
                    return (
                      <MagneticButton key={iso} title={`${iso} · ${done} of ${dayTasks} completed`} onClick={()=>selectDay(iso)} strength={0.2}
                        className={`rounded-[1rem] border p-3 transition-all duration-300 ${isActive?t.activeCalendar:t.button}`}
                        style={isActive&&customTheme?{ background:"rgba(255,255,255,0.2)", borderColor:"rgba(255,255,255,0.5)", boxShadow:`0 0 20px ${t.glowColor}` }:undefined}>
                        <div className="text-[10px] uppercase tracking-[0.2em] opacity-60">{day.toLocaleDateString("en-US",{weekday:"short"})}</div>
                        <div className="mt-2 text-2xl font-black">{day.getDate()}</div>
                        <div className="mt-2 flex items-center justify-center gap-1 text-xs">
                          <div className={`h-2 w-2 rounded-full bg-gradient-to-r ${t.progress}`}/> {dayTasks}
                        </div>
                      </MagneticButton>
                    );
                  })}
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 text-xs" aria-live="polite">
                  <span className={t.subtle}>Week progress</span>
                  <span className="font-semibold tabular-nums">{week.total ? `${week.done} of ${week.total} done · ${week.percent}%` : "No missions scheduled"}</span>
                </div>
                <div className="mt-2 h-1 overflow-hidden rounded-full bg-current/10">
                  <div className={`h-full rounded-full bg-gradient-to-r transition-all ${t.progress}`} style={{width: `${week.percent}%`}} />
                </div>
                <WeekInsights counts={counts} week={week} goal={settings.dailyGoal} theme={t} selectDay={selectDay}/>
                <FocusHistory history={focus.state.history} start={week.days[0].iso} end={week.days[6].iso} theme={t}/>
                <ProductivityInsights counts={counts} week={week} today={today} theme={t}
                  openActive={iso => { selectDay(iso); setFilter("active"); setQuery(""); }}/>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3 items-stretch">
                <GlowCard glowColor={t.cardHoverGlow} transitionGlow={cardTransitionGlow}
                  className={`glass-card rounded-[1.2rem] border p-4 flex flex-col justify-center ${t.card}`}>
                  <div className={`text-[10px] uppercase font-bold tracking-widest flex items-center gap-2 mb-3 ${t.subtle}`}>
                    <Target className="w-3.5 h-3.5"/> Daily Target
                  </div>
                  <div className="text-3xl font-black leading-none">
                    {completedOnDate} <span className="text-xl font-medium opacity-40">/ {settings.dailyGoal}</span>
                  </div>
                  <div className="w-full bg-black/30 h-1.5 rounded-full mt-4 overflow-hidden relative">
                    <motion.div initial={{ width:0 }} animate={{ width:`${goalPct}%` }}
                      className={`absolute left-0 top-0 h-full bg-gradient-to-r ${t.progress}`}
                      style={customTheme?{ background:customTheme.accentGradient }:undefined}/>
                  </div>
                </GlowCard>
                <GlowCard glowColor={t.cardHoverGlow} transitionGlow={cardTransitionGlow}
                  className={`glass-card rounded-[1.2rem] border p-4 flex flex-col justify-center ${t.card}`}>
                  <div className={`text-[10px] uppercase font-bold tracking-widest flex items-center gap-2 mb-3 ${t.subtle}`}>
                    <Flame className="w-3.5 h-3.5 text-orange-400"/> Current Streak
                  </div>
                  <div className="text-3xl font-black leading-none text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-red-500">
                    {currentStreak} <span className="text-xl font-medium text-white/40">{currentStreak === 1 ? "Day" : "Days"}</span>
                  </div>
                </GlowCard>
                <div className={`glass-card rounded-[1.2rem] border p-2 flex items-center justify-center overflow-hidden ${t.card}`}>
                  <ProgressRing progress={progress} t={t}/>
                </div>
              </div>
            </GlowCard>

            <GlowCard glowColor={t.cardHoverGlow} transitionGlow={cardTransitionGlow}
              className={`glass-card rounded-[1.4rem] border p-5 ${t.card} z-50`}>
              <div className="mb-3 flex items-center justify-between gap-2 flex-wrap">
                <span className={`text-xs ${t.subtle}`}>New mission · {selectedDate}</span>
                <button type="button" aria-pressed={smartEntry} disabled={draftLocked}
                  onClick={() => setSmartEntry(value => !value)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${smartEntry ? t.activeCalendar : t.button}`}>
                  <Sparkles size={14}/> Smart entry · {smartEntry ? "On" : "Off"}
                </button>
              </div>
              <div className="flex gap-3">
                <div className="relative min-w-0 flex-1">
                  <Plus className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60"/>
                  <input ref={titleField} aria-keyshortcuts="N" aria-label="Mission title" disabled={draftLocked} value={input} onChange={e=>setInput(e.target.value)}
                    onKeyDown={e=>{ if (e.key==="Enter" && !e.repeat && !e.nativeEvent.isComposing) addTask(); }}
                    placeholder={smartEntry ? "Study DSA tomorrow at 6pm #Study !high" : "Add a new task"}
                    className={`w-full rounded-xl border py-3 pl-11 pr-4 text-sm outline-none transition-all ${t.input} cursor-none`}/>
                </div>
                <MagneticButton disabled={smartEntry ? draftLocked || !suggestion || !!suggestion.error : locked} onClick={addTask}
                  className={`rounded-xl px-6 py-3 text-sm font-bold transition-all ${customTheme?"text-white":"bg-gradient-to-r "+t.accent+" "+t.accentText}`}
                  style={accentStyle}>
                  {smartEntry ? "Apply fields" : "Add task"}
                </MagneticButton>
              </div>
              {smartEntry && (
                <div role="status" className={`mt-3 rounded-xl border p-3 text-xs leading-relaxed break-words ${t.card}`}>
                  {!suggestion ? "Try “Study DSA tomorrow at 6pm #Study !high” or “Take a break in 20 minutes”." : suggestion.error || (
                    <>
                      <p className="font-semibold">{suggestion.text}</p>
                      <p>{[suggestion.date, suggestion.dueTime, suggestion.priority + " priority", ...suggestion.tags.map(label => "#" + label)].filter(Boolean).join(" · ")}</p>
                    </>
                  )}
                  <p className={`mt-1 ${t.subtle}`}>Apply fills the form. Review it, then choose Add task to save.</p>
                </div>
              )}
              <fieldset disabled={draftLocked} className="flex min-w-0 gap-2 mt-3 overflow-x-auto pb-1 no-scrollbar items-center">
                <PrioritySelect value={priority} onChange={setPriority} t={t}/>
                <div className="relative">
                  <Tag className="absolute left-3 top-1/2 h-3 w-3 -translate-y-1/2 opacity-50"/>
                  <input type="text" value={tagInput} onChange={e=>setTagInput(e.target.value)}
                    placeholder="Tags (e.g. Work, Gym)"
                    className={`rounded-lg py-2 pl-8 pr-3 text-xs font-semibold outline-none w-36 cursor-none ${t.input}`}/>
                </div>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 h-3 w-3 -translate-y-1/2 opacity-50"/>
                  <input type="time" aria-label="Mission due time" value={dueTime} onChange={e=>setDueTime(e.target.value)}
                    className={`rounded-lg py-2 pl-8 pr-3 text-xs font-semibold outline-none cursor-none ${t.input}`}/>
                </div>
              </fieldset>
              {!smartEntry && (
                <div className="mt-2 text-xs">
                  <button type="button" aria-expanded={showTimes} disabled={draftLocked}
                    onClick={() => setShowTimes(open => !open)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-semibold ${t.button}`}>
                    <Clock size={14}/> {showTimes ? "Hide suggestions" : "Suggest times"}
                  </button>
                  {showTimes && (
                    <div role="status" className="mt-2 flex flex-wrap items-center gap-2">
                      {!online || syncStatus !== "synced" ? "Waiting for missions to sync…" :
                        timeChoices.length ? <>
                          {timeChoices.map(time => (
                            <button key={time} type="button" disabled={draftLocked}
                              className={`rounded-lg border px-3 py-2 font-semibold tabular-nums ${t.button}`}
                              onClick={() => { setDueTime(time); setShowTimes(false); }}>{time}</button>
                          ))}
                          <span className={t.subtle}>At least 30 minutes from other active missions.</span>
                        </> : "No suggestions left for this date. Pick another day or set a time manually."}
                    </div>
                  )}
                </div>
              )}
              <div className="w-full h-px bg-white/10 my-4"/>
              <div className="flex items-center gap-4">
                <div className="relative flex-1">
                  <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60"/>
                  <input ref={searchField} aria-keyshortcuts="/" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search missions, notes or tags…"
                    className={`w-full rounded-xl border py-3 pl-11 pr-4 text-sm outline-none transition-all ${t.input} cursor-none`}/>
                </div>
                <div className="flex gap-2">
                  {["all","active","done"].map(type=>(
                    <MagneticButton key={type} onClick={()=>setFilter(type)}
                      className={`rounded-xl px-4 py-3 text-sm transition-all ${filter===type?(customTheme?"text-white border border-white/50 bg-white/20":"bg-gradient-to-r "+t.accent+" "+t.accentText):t.button}`}
                      style={filter===type&&accentStyle?accentStyle:undefined}>
                      {type.charAt(0).toUpperCase()+type.slice(1)}
                    </MagneticButton>
                  ))}
                </div>
                <MagneticButton title="Remove completed missions visible on this date"
                  disabled={locked || !completedIds.length}
                  onClick={() => discard(completedIds.slice(0, 100), selectedDate)} className={`rounded-xl px-4 py-3 text-sm ${t.button}`}>{completedIds.length > 100 ? "Clear 100 done" : "Clear done"}</MagneticButton>
              </div>
            </GlowCard>
          </div>

          <GlowCard glowColor={t.cardHoverGlow} transitionGlow={cardTransitionGlow}
            className={`glass-card w-full max-w-[480px] min-w-[420px] self-stretch rounded-[1.4rem] border p-5 flex flex-col overflow-hidden ${t.card} z-40`}
            >
            <div className="mb-5">
              <div className="flex flex-wrap gap-2 items-center justify-between mb-4">
                <div>
                  <h2 className="text-3xl font-black">Missions</h2>
                  <p className={`mt-1 text-sm ${t.subtle}`}>
                    {(()=>{ const[y,m,d]=selectedDate.split("-"); return new Date(y,m-1,d).toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"}); })()}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <div className={`rounded-full border px-4 py-2 text-sm font-bold ${t.button}`}>{filteredTasks.length} {filter === "active" ? "Active" : filter === "done" ? "Done" : "Shown"}</div>
                  <select aria-label="Sort missions" value={sortOrder} onChange={e => setSortOrder(e.target.value)}
                    className={`text-xs rounded-xl border px-2 py-1 cursor-pointer [color-scheme:dark] ${t.input}`}>
                    <option value="newest">Newest first</option>
                    <option value="priority">Priority first</option>
                    <option value="time">Earliest time</option>
                  </select>
                </div>
              </div>
              {error && (
                <div role="alert" className="mb-3 rounded-xl border border-red-300/30 bg-red-500/10 p-3 text-sm">
                  {error}
                  <button disabled={busy || !online} onClick={reloadMissions} className="ml-2 underline">Reload missions</button>
                </div>
              )}
              {loaded && <div className="flex items-center flex-wrap gap-x-2">
                {allTasks.some(task=>task.extended) && <button onClick={()=>setShowTrash(true)}
                  className={`mb-3 inline-flex gap-1 items-center rounded-full px-3 py-2 text-xs font-semibold ${t.button}`}>
                  <Trash2 size={14}/>Trash ({trash.length})</button>}
                <FocusMode focus={focus} tasks={dailyTasks} theme={t}/>
                <AskAstral historyData={focus.state.history} key={selectedDate} tasks={dailyTasks} date={selectedDate}
                now={now} goal={settings.dailyGoal} theme={t} synced={online && syncStatus === "synced"}/>
              </div>}
              {restorable.length>0 && <div role="status" className={`mb-3 flex items-center gap-3 rounded-xl p-3 text-sm ${t.card}`}>
                <span className="mr-auto">{restorable.length} moved to Trash</span>
                <button className="underline" disabled={locked} onClick={()=>restoreTasks(restorable)}>Undo</button>
                <button aria-label="Dismiss undo" onClick={()=>setUndo([])}><X size={15}/></button>
              </div>}
              {loaded && <DailySummary tasks={dailyTasks} date={selectedDate} now={now} goal={settings.dailyGoal}
                theme={t} showActive={() => { setFilter("active"); setQuery(""); setActiveTag(null); }}/>}
              {(due > 0 || overdue > 0) && (
                <button className={`mb-3 w-full flex items-center gap-2 rounded-xl p-3 text-xs font-semibold ${t.button}`}
                  onClick={() => { selectDay(today); setFilter("active"); setQuery(""); }}>
                  <Clock size={15}/> Today · {[due && due+" due now", overdue && overdue+" past due"].filter(Boolean).join(" · ")}
                  <ChevronRight className="ml-auto" size={14}/>
                </button>
              )}
              {wallpaperError && <p role="alert" className="mb-3 text-sm">{wallpaperError}</p>}
              {uniqueTags.length>0 && (
                <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
                  <button onClick={()=>setActiveTag(null)} className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${tag===null?"bg-white text-black border-white":t.button}`}>All</button>
                  {uniqueTags.map(tg=>(
                    <button key={tg} onClick={()=>setActiveTag(tg)} className={`px-3 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider border ${tag===tg?"bg-white text-black border-white":t.button}`}>{tg}</button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3 flex-1 overflow-y-auto overflow-x-hidden pr-1 no-scrollbar pb-10">
              <AnimatePresence mode="popLayout">
                {filteredTasks.length===0 ? (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className={`rounded-[1.8rem] border border-dashed p-10 text-center ${t.card}`}
                  >
                    <div className="flex flex-col items-center justify-center py-8">

                      <div
                        className="mb-6 flex h-20 w-20 items-center justify-center rounded-[1.6rem]"
                        style={
                          accentStyle
                            ? {
                                ...accentStyle,
                                borderRadius: "1.6rem",
                                boxShadow: "0 0 35px rgba(255,255,255,0.12)",
                              }
                            : undefined
                          }
                        >
                          {!accentStyle && (
                            <div
                              className={`flex h-20 w-20 items-center justify-center rounded-[1.6rem] bg-gradient-to-r ${t.accent} shadow-[0_0_35px_rgba(168,85,247,0.35)]`}
                            >
                              <Sparkles className="h-9 w-9 text-white" />
                        </div>
                      )}

                      {accentStyle && (
                        <Sparkles className="h-9 w-9 text-white" />
                      )}
                    </div>

                    <h3 className="text-3xl font-black tracking-tight">
                        {dailyTasks.length ? "No matching missions" : "No active protocols."}
                    </h3>

                    <p className={`mt-3 text-sm ${t.subtle}`}>
                      {dailyTasks.length ? (
                        <button type="button" className="underline" onClick={() => {
                          setFilter("all"); setQuery(""); setActiveTag(null);
                        }}>Clear search and filters</button>
                      ) : "Your mission queue is currently empty."}
                    </p>

                    </div>
                  </motion.div>
                ):(
                  filteredTasks.map(task=>(
                    <motion.div key={task.id} layout
                      initial={{ opacity:0,y:12,scale:0.97 }} animate={{ opacity:1,y:0,scale:1 }}
                      exit={{ opacity:0,x:24,scale:0.95 }} transition={{ duration:0.28 }}
                      className={`group flex items-start gap-4 rounded-[1.1rem] border p-4 transition-colors ${task.completed?"border-emerald-400/20 bg-emerald-400/5":t.card}`}>
                      <MagneticButton title={task.completed ? "Reopen task" : "Complete task"} disabled={locked} strength={0.4} onClick={()=>toggleTask(task.id)}
                        className={`mt-0.5 flex shrink-0 h-7 w-7 items-center justify-center rounded-full border transition-all ${task.completed?"border-emerald-400 bg-emerald-400 text-white shadow-[0_0_15px_rgba(52,211,153,0.4)]":t.button}`}>
                        <AnimatePresence>
                          {task.completed && (
                            <motion.span initial={{ scale:0,rotate:-90 }} animate={{ scale:1,rotate:0 }}
                              exit={{ scale:0,rotate:90 }} transition={{ type:"spring",stiffness:300,damping:20 }}>
                              <Check className="h-4 w-4"/>
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </MagneticButton>
                      <div className="flex-1 min-w-0">
                        <h3 className={`text-base font-semibold leading-tight break-words ${task.completed?"line-through opacity-50":""}`}>{task.text}</h3>
                        {task.notes && <p className={`mt-2 whitespace-pre-wrap break-words text-xs line-clamp-2 ${t.subtle}`}>{task.notes}</p>}
                        {task.repeat!=="none" && <p className={`mt-2 text-xs ${t.subtle}`}>Repeats · {repeatOptions[task.repeat]}</p>}
                        {task.checklist.length>0 && <details className="mt-2 text-sm">
                          <summary className="cursor-pointer">Checklist · {task.checklist.filter(i=>i.done).length}/{task.checklist.length}</summary>
                          {task.checklist.map((item,i)=><label key={i} className="flex items-start gap-2 my-2">
                            <input type="checkbox" className="mt-1" disabled={locked} checked={item.done}
                              onChange={()=>editTask(task,{...task,dueTime:task.dueTime.slice(0,5),
                                checklist:task.checklist.map((entry,j)=>j===i?{...entry,done:!entry.done}:entry)})}/>
                            <span className={`break-words min-w-0 ${item.done?"line-through opacity-60":""}`}>{item.text}</span>
                          </label>)}
                        </details>}
                        <div className={`mt-2 flex items-center gap-1.5 text-sm font-semibold tabular-nums ${task.dueTime ? "" : t.subtle}`}>
                          <Clock size={15} aria-hidden="true"/>
                          {task.dueTime
                            ? <time dateTime={task.date + "T" + task.dueTime}>Due at {task.dueTime.slice(0, 5)}</time>
                            : <span>No time set</span>}
                        </div>
                        <div className="flex flex-wrap gap-2 mt-2">
                          {task.priority && (
                            <span className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider ${task.priority==="critical"?"border-red-500/40 text-red-400 bg-red-500/10":task.priority==="high"?"border-orange-500/40 text-orange-400 bg-orange-500/10":task.priority==="medium"?"border-blue-500/40 text-blue-400 bg-blue-500/10":"border-gray-400/40 text-gray-400 bg-gray-400/10"}`}>
                              <AlertCircle className="w-2.5 h-2.5"/> {task.priority}
                            </span>
                          )}
                          {distinctTags(task.tags).map(tg=>(
                            <span key={tg} className={`flex items-center gap-1 px-2 py-0.5 rounded border text-[9px] font-bold uppercase tracking-wider ${t.button}`}>
                              <Tag className="w-2.5 h-2.5"/> {tg}
                            </span>
                          ))}

                        </div>
                      </div>
                      <div className="flex gap-1 shrink-0">
                      <MagneticButton title="Edit mission" disabled={locked} strength={0.2} onClick={()=>setEditor(task)}
                        className={`rounded-xl p-2 ${t.button}`}><Pencil size={16}/></MagneticButton>
                      {!task.completed && (
                        <MagneticButton title="Reschedule mission" disabled={locked} strength={0.2}
                          onClick={() => setEditing(task)} className={`rounded-xl p-2.5 ${t.button}`}>
                          <CalendarDays className="h-4 w-4"/>
                        </MagneticButton>
                      )}
                      <MagneticButton title="Delete task" disabled={locked} strength={0.4} onClick={()=>discard([task.id])}
                        className={`rounded-xl p-2.5 transition-all opacity-0 focus-visible:opacity-100 group-hover:opacity-100 hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/30 ${t.button}`}>
                        <Trash2 className="h-4 w-4"/>
                      </MagneticButton>
                      </div>
                    </motion.div>
                  ))
                )}
              </AnimatePresence>
            </div>
          </GlowCard>
        </div>

        <AnimatePresence>
          {isSettingsOpen && (
            <motion.div initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
              className="fixed inset-0 z-[99990] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
              <motion.div initial={{ scale:0.95,opacity:0,y:20 }} animate={{ scale:1,opacity:1,y:0 }}
                exit={{ scale:0.95,opacity:0,y:20 }}
                className={`astral-panel w-full max-w-md max-h-[90vh] overflow-y-auto rounded-[2rem] border p-8 shadow-2xl relative ${t.card}`}>
                <button aria-label="Close settings" onClick={()=>setIsSettingsOpen(false)} className={`absolute top-6 right-6 p-2 rounded-full border ${t.button}`}><X className="w-5 h-5"/></button>
                <h2 className="text-2xl font-black mb-8 flex items-center gap-3"><Settings className="w-6 h-6 text-cyan-400"/> System Config</h2>
                <div className="space-y-6">
                  <UserProfile user={user} signOut={signOut} buttonClass={t.button} />
                  <div className={`p-4 rounded-xl border flex items-center gap-3 justify-between ${t.input}`}>
                    <div>
                      <div className="font-bold">Reduce effects</div>
                      <p className={`text-xs mt-1 ${t.subtle}`}>Use the system cursor and pause particles, parallax and glass blur.</p>
                    </div>
                    <button type="button" role="switch" aria-label="Reduce effects" aria-checked={settings.reducedEffects}
                      onClick={() => setSettings(p => ({...p, reducedEffects: !p.reducedEffects}))}
                      className={`px-3 py-1 rounded-full text-xs ${settings.reducedEffects ? "bg-emerald-700 text-white" : t.button}`}>
                      {settings.reducedEffects ? "On" : "Off"}
                    </button>
                  </div>
                  <p className={`text-xs ${t.subtle}`}>Keyboard shortcuts · N for a new mission · / to search</p>
                  <MissionTransfer tasks={tasks} locked={locked} theme={t} save={importMissions}/>
                  <ReminderSettings owner={user.id} theme={t}/>
                  <div>
                    <label className={`text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2 ${t.subtle}`}><User className="w-4 h-4"/> Operator Designation</label>
                    <input type="text" value={settings.userName} onChange={e=>setSettings(p=>({...p,userName:e.target.value}))}
                      className={`w-full rounded-xl border py-3 px-4 outline-none ${t.input} cursor-none`}/>
                  </div>
                  <div>
                    <label className={`text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2 ${t.subtle}`}><Target className="w-4 h-4"/> Daily Mission Quota</label>
                    <div className="flex items-center gap-4">
                      <button onClick={()=>setSettings(p=>({...p,dailyGoal:Math.max(1,p.dailyGoal-1)}))} className={`w-10 h-10 rounded-full border flex items-center justify-center ${t.button}`}>-</button>
                      <div className="text-3xl font-black w-12 text-center">{settings.dailyGoal}</div>
                      <button onClick={()=>setSettings(p=>({...p,dailyGoal:p.dailyGoal+1}))} className={`w-10 h-10 rounded-full border flex items-center justify-center ${t.button}`}>+</button>
                    </div>
                  </div>
                  <div>
                    <label className={`text-xs font-bold uppercase tracking-widest mb-2 flex items-center gap-2 ${t.subtle}`}><Sliders className="w-4 h-4"/> Ambient Volume</label>
                    <input type="range" min="0" max="1" step="0.05" value={settings.volume}
                      onChange={e=>setSettings(p=>({...p,volume:parseFloat(e.target.value)}))} className="w-full mt-2 cursor-none"/>
                  </div>
                  <div className={`p-4 rounded-xl border flex items-center justify-between ${t.input}`}>
                    <div>
                      <div className="font-bold flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-emerald-400"/> Forgiving Streaks</div>
                      <div className={`text-xs mt-1 max-w-[240px] ${t.subtle}`}>Don't break the streak if today isn't over yet</div>
                    </div>
                    <button onClick={()=>setSettings(p=>({...p,forgivingStreak:!p.forgivingStreak}))}
                      className={`w-14 h-8 rounded-full p-1 transition-colors ${settings.forgivingStreak?"bg-emerald-500":"bg-white/10"}`}>
                      <motion.div layout className="w-6 h-6 bg-white rounded-full shadow-md"
                        animate={{ x:settings.forgivingStreak?24:0 }} transition={{ type:"spring",stiffness:500,damping:30 }}/>
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {isWallpaperOpen && (
          <WallpaperModal isOpen={isWallpaperOpen} onClose={()=>setIsWallpaperOpen(false)}
            onApply={applyWallpaper} onClear={clearWallpaper} hasCustom={!!customTheme} t={t}/>
        )}
      </AnimatePresence>

      {createPortal(
        <>
          <AnimatePresence>
            {isChangingTheme && (
              <motion.div key="theme-flash"
                initial={{ opacity:0 }} animate={{ opacity:1 }} exit={{ opacity:0 }}
                transition={{ duration:0.18 }}
                className="fixed inset-0 pointer-events-none"
                style={{ zIndex:2147483640, background:themes[outgoingTheme]?.overlayColor||"rgba(0,0,0,0.5)", backdropFilter:"blur(8px)", WebkitBackdropFilter:"blur(8px)" }}/>
            )}
          </AnimatePresence>
        </>,
        document.body
      )}
    </ReducedEffects.Provider>
  );
}
