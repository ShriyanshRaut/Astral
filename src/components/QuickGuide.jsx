import { CalendarDays, Pencil, Timer, ChartColumn, X, ArrowRight } from "lucide-react";
import { PanelDialog } from "./PanelDialog";

const steps = [
  [CalendarDays, "Choose a day", "Select a date in Orbit calendar. Press N to enter a mission, then Enter to save."],
  [Pencil, "Plan the details", "Use the pencil to edit a mission, add steps or repeat it. Smart entry can fill in dates and priorities before you save."],
  [Timer, "Start a focus round", "Choose Focus Mode, pick a mission and set your timer. Ask Astral can split your available time across open missions."],
  [ChartColumn, "Review your week", "Open Analytics for daily and monthly reports. Focus and completion history stay in this browser."],
];

export function QuickGuide({theme,close,compose}) {
  return <PanelDialog label="Astral guide" theme={theme} close={close} wide>
    <div className="flex items-center justify-between">
      <h2 className="text-2xl font-bold">Getting started</h2>
      <button aria-label="Close guide" onClick={close} className={`p-2 rounded-full ${theme.button}`}><X size={17}/></button>
    </div>
    <ol className="space-y-5 my-6">
      {steps.map(([Icon,title,description])=><li key={title} className="flex gap-4">
        <span className={`rounded-xl p-3 self-start border bg-white/5 border-white/10 ${theme.subtle}`}><Icon size={19}/></span>
        <div><h3 className="font-semibold">{title}</h3><p className="text-sm opacity-80 mt-1 leading-relaxed">{description}</p></div>
      </li>)}
    </ol>
    <div className="flex gap-3 flex-wrap text-xs mb-6">
      {[[ "N","New mission"],["/","Search"],["?","Guide"],["Esc","Close"]].map(([key,label])=>
        <span key={key}><kbd className="inline-block mr-1 rounded border border-white/25 py-1 px-2">{key}</kbd>{label}</span>)}
    </div>
    <button className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 font-semibold bg-gradient-to-r ${theme.accent} ${theme.accentText}`}
      onClick={()=>{ close(); requestAnimationFrame(compose); }}>Go to new mission <ArrowRight size={17}/></button>
  </PanelDialog>;
}
