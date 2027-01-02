import { durationMinutes } from "../lib/productivity";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Timer, History, ArrowLeft, Maximize, Minimize, X, Pause, Play, Coffee, Check, SkipForward } from "lucide-react";
import { elapsed, durationLabel, focusStats, formatClock, remaining } from "../lib/focus";
import { prepareBell } from "../lib/reminderAudio";
import { getLocalIsoDate } from "../lib/productivity";

function Countdown({active, total, compact=false}) {
  const [now,setNow] = useState(Date.now);
  const ticking = active?.started ?? active?.until;
  useEffect(()=>{
    if (!ticking) return;
    const refresh = ()=>setNow(Date.now());
    const timer = setInterval(refresh,500);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[ticking]);
  const seconds = active?.stopwatch ? Math.floor(elapsed(active,now)/1000) : active ? Math.ceil(remaining(active,now)/1000) : total;
  if (compact) return <span className="tabular-nums">{formatClock(seconds)}</span>;
  return <div className="focus-clock">
    <svg viewBox="0 0 260 260" aria-hidden="true">
      <circle cx="130" cy="130" r="124" fill="none" stroke="currentColor" opacity=".1" strokeWidth="4"/>
      <circle cx="130" cy="130" r="124" fill="none" stroke="var(--focus-color)" strokeWidth="4"
        pathLength="1" strokeDasharray="1" strokeDashoffset={active?.stopwatch ? 1-(seconds%60)/60 : total ? 1-seconds/total : 1} strokeLinecap="round" transform="rotate(-90 130 130)"/>
      <circle cx="130" cy="130" r="114" fill="none" stroke="currentColor" opacity=".35" strokeWidth="3"
        pathLength="60" strokeDasharray=".09 .91"/>
    </svg>
    <span className="text-xs font-semibold uppercase tracking-[.22em] opacity-75">
      {!active ? "Ready" : !(active.started ?? active.until) ? "Paused" : active.phase === "break" ? "Break" : "Focusing"}
    </span>
    <strong role="timer" className="font-medium tabular-nums tracking-tight">{formatClock(seconds)}</strong>
  </div>;
}

export function FocusHistory({history,start,end,theme}) {
  const stats = focusStats(history,start,end);
  return <details className="mt-3 text-xs">
    <summary className={`cursor-pointer font-semibold ${theme.subtle}`}>Focus history · {durationLabel(stats.seconds)} this week</summary>
    <HistoryList stats={stats} theme={theme}/>
  </details>;
}

function HistoryList({stats,theme,allTime=false}) {
  const {seconds,sessions,subjects} = stats;
  return <div className={`mt-3 rounded-xl border p-3 space-y-3 ${theme.card}`}>
      {!seconds ? <p>{allTime ? "No focus sessions yet." : "No focus sessions ended this week."}</p> : <>
        <h3 className="font-semibold">Time by subject</h3>
        {subjects.map(row=><div key={row.subject}>
          <div className="flex justify-between gap-3"><span className="break-all">{row.subject}</span>
            <span className="shrink-0">{durationLabel(row.seconds)}</span></div>
          <div className="mt-1 h-1 bg-current/10 rounded-full overflow-hidden">
            <div className={`h-full bg-gradient-to-r ${theme.progress}`} style={{width:100*row.seconds/seconds+"%"}}/>
          </div>
        </div>)}
        <h3 className="font-semibold">Sessions · {sessions.length}</h3>
        <ol className="max-h-44 overflow-auto space-y-2">
          {sessions.map((s,i)=><li key={i} className="flex justify-between gap-3">
            <span className="break-all">{s.subject} · {durationLabel(s.seconds)}{!s.complete && " · Ended early"}</span>
            <time className="shrink-0">{new Date(s.end).toLocaleString([], {...(allTime ? {year:"numeric",month:"short",day:"numeric"} : {weekday:"short"}),hour:"2-digit",minute:"2-digit"})}</time>
          </li>)}
        </ol>
      </>}
      <p className={theme.subtle}>Saved in this browser for your account. Breaks and pauses excluded.</p>
    </div>;

}

function AllHistory({history,theme}) {
  const stats = focusStats(history);
  return <>
    <p className={theme.subtle}>All time · {durationLabel(stats.seconds)} focused</p>
    <HistoryList stats={stats} theme={theme} allTime/>
  </>;
}

function FocusScreen({focus,tasks,theme,close}) {
  const {state,dispatch,error} = focus;
  const {active,notice,history} = state;
  const modal = useRef(null);
  const [showHistory,setShowHistory] = useState(false);
  const [full,setFull] = useState(false);
  const [mission,setMission] = useState(active?.mission || "");
  const [subject,setSubject] = useState(active?.subject || "");
  const [stopwatch,setStopwatch] = useState(!!active?.stopwatch);
  const [work,setWork] = useState(state.work);
  const [rest,setRest] = useState(state.rest);
  const open = tasks.filter(task=>!task.completed);
  const selected = open.find(task=>task.id===mission);
  const missionTitle = tasks.find(task=>task.id===active?.mission)?.text;
  const onBreak = active?.phase === "break";
  const total = active ? (onBreak ? state.rest : state.work) : stopwatch ? 0 : Number(work);
  const today = getLocalIsoDate();
  const stats = focusStats(history,today,today);
  const button = "rounded-full p-3 flex items-center justify-center gap-2 " + theme.button;
  const primary = "rounded-full px-7 py-3 font-semibold flex items-center gap-2 bg-gradient-to-r " + theme.accent + " " + theme.accentText;
  useEffect(()=>{
    const node = modal.current;
    node.showModal();
    const changed = ()=>setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange",changed);
    return ()=>{
      document.removeEventListener("fullscreenchange",changed);
      node.close();
      if (node.dataset.entered === "yes" && document.fullscreenElement) document.exitFullscreen().catch(()=>{});
    };
  },[]);
  async function expand() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        modal.current.dataset.entered = "yes";
        await document.documentElement.requestFullscreen();
      }
    } catch { /* The dialog still fills the viewport. */ }
  }
  function start(e) {
    e.preventDefault();
    prepareBell(window);
    dispatch({type:"start",tags:selected?.tags,stopwatch,work:stopwatch?state.work:Number(work),rest:stopwatch?state.rest:Number(rest),mission:selected?.id || null,
      subject:subject.trim() || selected?.text || "General focus"});
  }
  return <dialog ref={modal} aria-label="Focus Mode" onCancel={event=>{
      if (showHistory) {
        event.preventDefault();
        setShowHistory(false);
      } else close();
    }}
    className={`focus-screen ${theme.background}`} style={{"--focus-color":theme.isCustom?"#ddd":theme.particleColor,
      backgroundColor:theme.isCustom?"#101019":theme.bg,backgroundImage:"radial-gradient(ellipse at center,"+theme.gradBlob1+",transparent 70%)"}}>
    <header className="flex items-center gap-3 p-5">
      <Timer size={20}/><h2 className="font-semibold mr-auto">Focus Mode</h2>
      {document.fullscreenEnabled && <button className={button} aria-label={full?"Exit full screen":"Full screen"} onClick={expand}>
        {full?<Minimize size={17}/>:<Maximize size={17}/>}</button>}
      <button className={button} aria-label="Return to dashboard" onClick={close}><X size={17}/></button>
    </header>
    {showHistory ? <section aria-label="Focus history" className="mx-auto w-full max-w-xl p-5 text-sm">
      <button className={button} onClick={()=>setShowHistory(false)}><ArrowLeft size={16}/>Back to timer</button>
      <h3 className="mt-6 text-2xl font-semibold">Focus history</h3>
      <AllHistory history={history} theme={theme}/>
      {error && <p role="alert">Couldn’t update history. Check browser storage and retry.</p>}
      {history.length>0 && <button type="button" className="mt-5 rounded-full border border-red-300/30 px-4 py-2 text-red-200 hover:bg-red-400/10" onClick={()=>{
        if (window.confirm("Clear focus history here and on devices using workspace sync?")) dispatch({type:"clear"});
      }}>Clear focus history</button>}
    </section> : <div className="focus-center">
      <p className={`text-xs tracking-wide ${theme.subtle}`}>Today · {durationLabel(stats.seconds)} focused · {stats.sessions.length} sessions</p>
      {notice && <p role="status" className="font-semibold">{notice}</p>}
      {error && <p role="alert">Couldn’t save focus data. Check browser storage and retry.</p>}
      {active && <h3 className="text-2xl font-semibold break-words max-w-full">{onBreak?"Stretch and rest your eyes":active.subject}</h3>}
      {!onBreak && missionTitle && missionTitle!==active.subject && <p className="break-words max-w-full">{missionTitle}</p>}
      <Countdown key={(active?.started ?? active?.until) || "idle"} active={active} total={total>=1 && total<=180 ? Math.round(total*60) : 0}/>
      {active ? <>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button className={primary} onClick={()=>{prepareBell(window);dispatch({type:(active.started ?? active.until)?"pause":"resume"});}}>
            {(active.started ?? active.until)?<><Pause size={17}/>Pause</>:<><Play size={17}/>Resume</>}</button>
          <button className={button} onClick={()=>dispatch({type:"finish"})}>
            {onBreak?<><SkipForward size={16}/>Skip break</>:<><Check size={16}/>{active.stopwatch?"Stop and save":"Finish early"}</>}</button>
        </div>
        <p className={`text-sm ${theme.subtle}`}>{active.stopwatch?"Stop to save your time. No automatic break.":onBreak?"Start the next round when you’re ready.":state.rest+" min break starts automatically. You can return to the dashboard."}</p>
      </> : <form onSubmit={start} className="w-full max-w-md space-y-4">
        <div className="flex gap-2 justify-center">
          {["Pomodoro","Stopwatch"].map(mode=><button type="button" key={mode}
            aria-pressed={stopwatch===(mode==="Stopwatch")}
            className={stopwatch===(mode==="Stopwatch")?primary:button}
            onClick={()=>setStopwatch(mode==="Stopwatch")}>{mode}</button>)}
        </div>
        <div className="grid grid-cols-2 gap-3 text-left text-xs">
          <label>Mission<select value={selected?.id || ""} onChange={e=>{
            setMission(e.target.value);
            const tag = open.find(t=>t.id===e.target.value)?.tags.find(t=>durationMinutes(t));
            setWork(durationMinutes(tag) || state.work);
            setSubject(open.find(t=>t.id===e.target.value)?.text || "");
          }}>
            <option value="">Free focus</option>
            {open.map(task=><option key={task.id} value={task.id}>{task.text}</option>)}
          </select></label>
          <label>Subject<input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="General focus" maxLength={160}/></label>
          {!stopwatch && <><label>Focus (min)<input required type="number" min="1" max="180" value={work} onChange={e=>setWork(e.target.value)}/></label>
          <label>Break (min)<input required type="number" min="1" max="60" value={rest} onChange={e=>setRest(e.target.value)}/></label></>}
        </div>
        <button type="submit" className={primary+" mx-auto"}><Play size={17}/>{stopwatch?"Start stopwatch":"Start focus"}</button>
        <p className={`text-xs ${theme.subtle}`}>Keep Astral open for alerts. Sound and desktop banners follow reminder settings. History stays local unless you enable workspace sync.</p>
        <button type="button" className={button+" mx-auto text-sm"} onClick={()=>setShowHistory(true)}>
          <History size={16}/>Check history
        </button>
      </form>}
    </div>}
  </dialog>;
}

export function FocusMode({focus,tasks,theme}) {
  const [visible,setVisible] = useState(false);
  const {active,notice} = focus.state;
  return <>
    <button className={`mb-3 inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-semibold ${active?theme.activeCalendar:theme.button}`}
      onClick={()=>setVisible(true)}>
      {active?.phase==="break"?<Coffee size={15}/>:<Timer size={15}/>}
      {active ? <>{(active.started ?? active.until) ? active.phase==="break"?"Break":"Focus" : "Paused"} <Countdown key={active.until} active={active} compact/></> : "Focus Mode"}
    </button>
    {!visible && notice && <div role="status" className="mb-3 basis-full flex items-center justify-between text-sm">
      {notice}<button className="p-1" aria-label="Dismiss focus reminder" onClick={()=>focus.dispatch({type:"dismiss"})}><X size={16}/></button>
    </div>}
    {visible && createPortal(<FocusScreen focus={focus} tasks={tasks} theme={theme} close={()=>setVisible(false)}/>, document.body)}
  </>;
}
