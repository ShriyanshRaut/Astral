import { useState } from "react";
import { orderSession } from "../lib/planner/session";
import { suggestMission } from "../lib/smartEntry";
import { FocusMode } from "./FocusMode";

export function JustOneThing({tasks, today, theme, focus, seeAll, input, setInput,
  save, loaded, pending, locked, online, error, reload, children}) {
  const [choice,setChoice] = useState(null);
  const [feedback,setFeedback] = useState("");
  const options = orderSession(tasks.filter(task => !task.completed).map(task => ({task})));
  const index = Math.max(0, options.findIndex(item => item.task.id === choice));
  const task = options[index]?.task;
  const active = focus.state.active;

  async function submit(event) {
    event.preventDefault();
    if (locked || !input.trim()) return;
    const draft = suggestMission({input, today, now:new Date(), selectedDate:today,
      priority:"medium", tagInput:"", dueTime:"", allowPlain:true});
    if (draft.error) return setFeedback(draft.error);
    if (await save(draft,"quick")) {
      setInput("");
      setFeedback(draft.date === today ? "" : "Added for " + draft.date + ".");
    }
  }

  return <main className="relative z-10 min-h-screen flex items-center justify-center p-6">
    <section className={`w-full max-w-xl rounded-3xl border p-8 ${theme.card}`}>
      <div className="flex items-center justify-between mb-7">
        <div className="inline-flex gap-2 items-center font-semibold">
          <img alt="" width="32" height="32" src="/favicon.svg"/>Astral
        </div>
        <button onClick={seeAll} className={`text-sm rounded-full px-4 py-2 ${theme.button}`}>See all</button>
      </div>
      <h1 className={`text-sm font-semibold ${theme.subtle}`}>Just one thing</h1>
      {error ? <div role="alert" className="my-3 text-sm">{error}
        <button disabled={!online} onClick={reload} className="ml-2 underline">Reload missions</button>
      </div> : !online ? <p role="status">Offline</p> : !loaded && <p role="status">Loading missions…</p>}
      {loaded && <>
        {active ? <div className="mt-2 mb-6">
          <h2 className="text-3xl font-bold break-words">{active.subject}</h2>
          <p className={`mt-2 text-sm ${theme.subtle}`}>{active.phase === "break" ? "Break" : "Current focus"}</p>
        </div> : task ? <div aria-live="polite" className="mt-2 mb-6">
          <h2 className="text-3xl font-bold break-words">{task.text}</h2>
          <p className={`mt-2 text-sm capitalize ${theme.subtle}`}>{task.priority} priority · Today {task.dueTime?.slice(0,5)}</p>
        </div> : <form onSubmit={submit} className="flex gap-2 my-5">
          <input aria-label="What's one thing for today?" placeholder="What's one thing for today?"
            className={`min-w-0 flex-1 rounded-xl border p-3 placeholder:text-current placeholder:opacity-75 ${theme.input}`}
            value={input} onChange={e=>{setInput(e.target.value);setFeedback("");}} readOnly={pending}/>
          <button disabled={locked || !input.trim()} className={`rounded-xl border px-5 font-semibold ${theme.activeCalendar}`}>Add</button>
        </form>}
        {feedback && <p className="mb-3 text-sm" role="status">{feedback}</p>}
        <div className="flex flex-wrap items-center gap-x-2 [&>section]:w-full">
          {(task || focus.state.active) && <FocusMode focus={focus} tasks={tasks} theme={theme} quickTask={task}/>}
          {!active && options.length>1 && <button onClick={()=>setChoice(options[(index+1)%options.length].task.id)}
            className={`mb-3 rounded-full px-3 py-2 text-xs font-semibold ${theme.button}`}>Pick another</button>}
          {children}
        </div>
      </>}
    </section>
  </main>;
}
