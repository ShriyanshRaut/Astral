import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChartColumn, ChevronLeft, ChevronRight, X, CheckCircle2, Timer, CalendarDays } from "lucide-react";
import { completionHistory } from "../lib/workspace";
import { tagStats, activityDays, calendarGrid, chartBars, completionPrefix, localDate, periodStart, ranges, readCompletions, totals } from "../lib/productivityReports.js";
import { durationLabel } from "../lib/focus";

const fmt = (iso,options) => localDate(iso).toLocaleDateString("en-US",options);
const dayName = iso => fmt(iso,{weekday:"short",month:"short",day:"numeric"});
const periodName = (iso,yearly) => fmt(iso,yearly?{year:"numeric"}:{month:"long",year:"numeric"});
const months = Array.from({length:12},(_,i)=>new Date(2024,i,1).toLocaleString("en-US",{month:"short"}));
const describe = day => day ? day.done+" completed · "+durationLabel(day.seconds)+" focused" : "No activity recorded";

function load(owner) {
  try { return readCompletions(localStorage,owner); }
  catch { return null; }
}

function Metric({icon:Icon,label,value,previous,time}) {
  const delta = value-previous;
  const format = n => time ? durationLabel(n) : n;
  return <div className="report-panel">
    <div className="flex items-center gap-2 text-sm"><Icon size={16}/>{label}</div>
    <strong className="block text-2xl mt-2 tabular-nums">{format(value)}</strong>
    <span className="text-xs opacity-75">{delta ? (delta>0?"+":"−")+format(Math.abs(delta)) : "No change"} · previous {format(previous)}</span>
  </div>;
}

function ActivityChart({bars,yearly,select,selected}) {
  const [metric,setMetric] = useState("done");
  const [hover,setHover] = useState(null);
  const peak = Math.max(1,...bars.map(b=>b[metric]));
  const current = bars.find(b=>!b.future && b.iso===hover) || bars.find(b=>b.iso===selected);
  return <section className="report-panel">
    <div className="flex items-center justify-between flex-wrap gap-2">
      <h3>Activity by {yearly?"month":"day"}</h3>
      <div className="report-switch">
        <button aria-pressed={metric==="done"} onClick={()=>setMetric("done")}>Missions</button>
        <button aria-pressed={metric==="seconds"} onClick={()=>setMetric("seconds")}>Focus time</button>
      </div>
    </div>
    <p className="text-xs mt-3 opacity-80">{current ? (yearly?periodName(current.iso,false):dayName(current.iso))+" · "+describe(current)
      : yearly?"Select a month to explore its days.":"Select a bar for session and completion times."}</p>
    <div className="report-bars" onMouseLeave={()=>setHover(null)} onBlur={()=>setHover(null)}>
      {bars.map((b,i)=>{
        const label = yearly ? months[i] : String(i+1);
        return <button key={b.iso} disabled={b.future} aria-pressed={selected===b.iso}
          aria-label={(yearly?periodName(b.iso,false):dayName(b.iso))+" · "+describe(b)}
          onMouseEnter={()=>setHover(b.future?null:b.iso)} onFocus={()=>setHover(b.iso)} onClick={()=>select(b.iso)}>
          <span><i style={{height:b[metric]?Math.max(4,100*b[metric]/peak)+"%":"2px",opacity:b[metric]?1:0.28}}/></span>
          <small>{yearly || i%5===0 ? label : ""}</small>
        </button>;
      })}
    </div>
  </section>;
}

function Heatmap({year,today,days,select,selected}) {
  const cells = useMemo(()=>calendarGrid(year),[year]);
  const [hover,setHover] = useState(null);
  const columns = Math.ceil(cells.length/7);
  function move(event,index) {
    const step = {ArrowUp:-1,ArrowDown:1,ArrowLeft:-7,ArrowRight:7}[event.key];
    if (!step) return;
    event.preventDefault();
    const next = cells[index+step];
    if (next?.startsWith(year) && next<=today) {
      select(next);
      event.currentTarget.parentElement.querySelector('[data-day="'+next+'"]')?.focus();
    }
  }
  const title = iso=>dayName(iso)+" · "+describe(days.get(iso));
  return <section className="report-panel">
    <div className="flex justify-between items-center flex-wrap gap-2">
      <h3>{year} activity</h3>
      <div className="flex items-center gap-1 text-xs">Less {[0,1,2,3,4].map(n=><i key={n} className={"heat-cell heat-"+n}/>)} More</div>
    </div>
    <div className="overflow-x-auto mt-3 pb-2">
      <div className="heat-layout" style={{"--weeks":columns}}>
        {months.map((name,i)=><span key={name} style={{gridRow:1,gridColumn:2+Math.floor(cells.indexOf(year+"-"+String(i+1).padStart(2,"0")+"-01")/7)}}>{name}</span>)}
        {["Mon","Wed","Fri","Sun"].map((name,i)=><span key={name} style={{gridRow:2+i*2,gridColumn:1}}>{name}</span>)}
        {cells.map((iso,i)=>{
          if (!iso.startsWith(year)) return null;
          const day = days.get(iso);
          const score = day ? day.done+day.seconds/1500 : 0;
          const level = score===0?0:score<=1?1:score<=2?2:score<=4?3:4;
          return <button key={iso} className={"heat-cell heat-"+level} disabled={iso>today}
            style={{gridRow:i%7+2,gridColumn:2+Math.floor(i/7)}} aria-label={title(iso)} title={title(iso)}
            data-day={iso} tabIndex={iso===selected?0:-1} onKeyDown={e=>move(e,i)}
            aria-pressed={iso===selected} onFocus={()=>setHover(iso)} onBlur={()=>setHover(null)}
            onMouseEnter={()=>setHover(iso)} onMouseLeave={()=>setHover(null)} onClick={()=>select(iso)}/>;
        })}
      </div>
    </div>
    <p className="text-xs opacity-75">{hover ? title(hover) : "Each completed mission or 25 minutes of focus adds one unit of activity."}</p>
  </section>;
}

function DayDetail({iso,day}) {
  return <section className="report-panel" aria-label="Day details">
    <h3>{dayName(iso)}</h3>
    <p className="text-xs opacity-75 mt-1">{describe(day)}</p>
    <ol className="mt-3 max-h-48 overflow-auto space-y-2 text-sm">
      {day?.events.map((item,i)=><li key={i} className="flex gap-3 items-baseline">
        <time className="opacity-70 tabular-nums shrink-0">{new Date(item.end).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</time>
        <span className="break-words min-w-0">{item.title ? "Completed · "+item.title : item.subject+" · "+durationLabel(item.seconds)}</span>
      </li>)}
    </ol>
  </section>;
}

function Report({activity,owner,history,tasks,today,theme,close,analyticsError}) {
  const dialog = useRef(null);
  const [records,setRecords] = useState(()=>load(owner));
  const [yearly,setYearly] = useState(false);
  const [anchor,setAnchor] = useState(today);
  const [selected,setSelected] = useState(today);
  useEffect(()=>{
    const node = dialog.current;
    node.showModal();
    function sync(e) {
      if (!e.key || e.key.startsWith(completionPrefix(owner)) || e.key.startsWith("astral-tags-v1:"+owner+":")) setRecords(load(owner));
    }
    window.addEventListener("storage",sync);
    return ()=>{ window.removeEventListener("storage",sync); node.close(); };
  },[owner]);
  const days = useMemo(()=>activityDays(completionHistory(records??[],activity ?? []),history,tasks),[records,activity,history,tasks]);
  const range = ranges(anchor,yearly,today);
  const tags = tagStats(days,tasks,range);
  const current = totals(days,range.start,range.end);
  const prior = totals(days,range.previous,range.previousEnd);
  const bars = chartBars(days,range,yearly);
  const year = anchor.slice(0,4);
  const chooseDay = iso=>{ setSelected(iso); setAnchor(iso); };
  function navigate(iso,annual) {
    setYearly(annual);
    const {start,end} = ranges(iso,annual,today);
    chooseDay(totals(days,start,end).best[0]?.iso ?? end);
  }
  return <dialog ref={dialog} onCancel={close} aria-labelledby="analytics-title"
    className={`report ${theme.background}`} style={{backgroundColor:theme.isCustom?"#13131c":theme.bg,
      "--accent":theme.isCustom?"#d3d0ff":theme.particleColor,"--tint":theme.gradBlob1}}>
    <header className="flex items-center gap-3 mb-5">
      <ChartColumn size={24} style={{color:"var(--accent)"}}/>
      <h2 className="text-2xl font-bold mr-auto" id="analytics-title">Analytics</h2>
      <div className="report-switch">
        <button aria-pressed={!yearly} onClick={()=>navigate(anchor,false)}>Monthly</button>
        <button aria-pressed={yearly} onClick={()=>navigate(anchor,true)}>Yearly</button>
      </div>
      <button className={`rounded-full p-2 ${theme.button}`} aria-label="Close analytics" onClick={close}><X size={17}/></button>
    </header>
    <div className="flex items-center flex-wrap gap-3">
      <button aria-label="Previous period" className={`rounded-lg p-2 ${theme.button}`} onClick={()=>navigate(range.previous,yearly)}><ChevronLeft size={16}/></button>
      <h3 className="text-lg">{periodName(anchor,yearly)}</h3>
      <button aria-label="Next period" className={`rounded-lg p-2 disabled:opacity-30 ${theme.button}`} disabled={range.last>=today}
        onClick={()=>navigate(periodStart(anchor,yearly,1),yearly)}><ChevronRight size={16}/></button>
      <button className="text-sm underline underline-offset-4" onClick={()=>chooseDay(today)}>Today</button>
      <span className="ml-auto text-xs opacity-75">Compared with {periodName(range.previous,yearly)}{range.partial && " through "+fmt(range.previousEnd,{month:"short",day:"numeric"})}</span>
    </div>
    {(analyticsError || !records) && <p role="alert">Browser storage unavailable. Completion history may be incomplete.</p>}
    <div className="grid grid-cols-3 gap-3 my-4">
      <Metric icon={CheckCircle2} label="Missions completed" value={current.done} previous={prior.done}/>
      <Metric icon={Timer} label="Focus time" value={current.seconds} previous={prior.seconds} time/>
      <Metric icon={CalendarDays} label="Active days" value={current.active} previous={prior.active}/>
    </div>
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[1.8fr_1fr]">
        <ActivityChart bars={bars} yearly={yearly} selected={yearly?periodStart(selected,false):selected}
          select={iso=>yearly?navigate(iso,false):chooseDay(iso)}/>
        <DayDetail iso={selected} day={days.get(selected)}/>
      </div>
      <Heatmap key={year} year={year} today={today} days={days} select={chooseDay} selected={selected}/>
      <div className="grid grid-cols-2 gap-4">
        <section className="report-panel">
          <h3>Most productive days</h3>
          <p className="text-xs opacity-75 my-2">Ranked by completions, then focus time</p>
          {current.best.length===0 && <p className="text-sm">No activity recorded this period.</p>}
          {current.best.slice(0,5).map(day=><button key={day.iso} onClick={()=>chooseDay(day.iso)}
            className="flex justify-between w-full text-left gap-2 py-2 hover:underline text-sm">
            <span>{dayName(day.iso)}</span><span>{day.done} done · {durationLabel(day.seconds)}</span>
          </button>)}
        </section>
        <section className="report-panel">
          <h3>Top subjects</h3>
          <p className="text-xs opacity-75 my-2">Ranked by finished rounds, then focus time</p>
          {!current.subjects.length && <p className="text-sm">Start a focus session to see subjects here.</p>}
          {current.subjects.slice(0,5).map(row=><div key={row.subject} className="flex justify-between gap-2 py-2 text-sm">
            <span className="break-all">{row.subject}</span><span className="shrink-0">{row.finished}/{row.rounds} finished · {durationLabel(row.seconds)}</span>
          </div>)}
        </section>
      </div>
      <section className="report-panel">
        <h3>Activity by tag</h3>
        <p className="text-xs opacity-75 my-2">Recorded tags where available, otherwise current tags. Each tag gets the full session time.</p>
        {!tags.length && <p className="text-sm">Add a tag to a mission in this period to see it here.</p>}
        {tags.map(row=><div key={row.label} className="flex justify-between gap-2 py-2 text-sm">
          <span className="break-all">#{row.label}</span>
          <span className="shrink-0">{row.done} done · {durationLabel(row.seconds)}</span>
        </div>)}
      </section>
      <p className="opacity-70 text-xs">Includes recorded activity available to this account. Reopening removes the count. Clearing completed missions preserves it. Focus time uses the session end date.</p>
    </div>
  </dialog>;
}

export function Analytics(props) {
  const [open,setOpen] = useState(false);
  return <>
    <button className={`rounded-xl px-3 py-2 text-xs inline-flex gap-2 items-center ${props.theme.button}`} onClick={()=>setOpen(true)}>
      <ChartColumn size={15}/>Analytics
    </button>
    {open && createPortal(<Report {...props} close={()=>setOpen(false)}/>,document.body)}
  </>;
}
