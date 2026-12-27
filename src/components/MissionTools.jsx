import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, Plus, RotateCcw, Trash2 } from "lucide-react";
import { exportMissions, previewImport, missionFields, repeatOptions } from "../lib/missionTools";

function Sheet({theme,title,close,children}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>node.close();
  },[]);
  return createPortal(<dialog ref={dialog} aria-label={title} onCancel={close}
    style={{backgroundColor:theme.isCustom?"#161520":theme.bg}}
    className={`mission-sheet rounded-3xl p-6 border border-white/15 shadow-2xl backdrop:bg-black/70 ${theme.background}`}>
    <div className="flex items-center justify-between mb-5">
      <h2 className="text-xl font-semibold">{title}</h2>
      <button type="button" aria-label="Close" className={`p-2 rounded-full ${theme.button}`} onClick={close}><X size={16}/></button>
    </div>
    {children}
  </dialog>,document.body);
}

export function MissionEditor({task,theme,locked,save,close,error}) {
  const [draft,setDraft]=useState({...task,dueTime:task.dueTime.slice(0,5),tagText:task.tags.join(", ")});
  const [saving,setSaving]=useState(false);
  const update=fields=>setDraft(d=>({...d,...fields}));
  const entries=draft.checklist;
  const change=(index,fields)=>update({checklist:entries.map((item,i)=>i===index?{...item,...fields}:item)});
  const value={...draft,tags:draft.tagText.split(",")};
  const valid=missionFields(value,task.extended);
  async function submit(e) {
    e.preventDefault();
    if (saving || locked || !valid) return;
    setSaving(true);
    if (!await save(task,value)) setSaving(false);
  }
  return <Sheet title="Edit mission" theme={theme} close={close}>
    <form onSubmit={submit} className="space-y-4">
      <label>Title<input autoFocus required value={draft.text} onChange={e=>update({text:e.target.value})}/></label>
      <div className="grid grid-cols-2 gap-3">
        <label>Date<input required type="date" value={draft.date} onChange={e=>update({date:e.target.value})}/></label>
        <label>Due time<input type="time" value={draft.dueTime} onChange={e=>update({dueTime:e.target.value})}/></label>
        <label>Priority<select value={draft.priority} onChange={e=>update({priority:e.target.value})}>
          {["low","medium","high","critical"].map(p=><option key={p} value={p}>{p[0].toUpperCase()+p.slice(1)}</option>)}
        </select></label>
        <label>Tags<input value={draft.tagText} placeholder="Study, work" onChange={e=>update({tagText:e.target.value})}/></label>
      </div>
      {task.extended ? <>
        <label>Notes<textarea rows={3} maxLength={4000} value={draft.notes} placeholder="What would you like to remember?" onChange={e=>update({notes:e.target.value})}/></label>
        <label>Repeat<select value={draft.repeat} disabled={task.completed} onChange={e=>update({repeat:e.target.value})}>
          {Object.entries(repeatOptions).map(([key,label])=><option value={key} key={key}>{label}</option>)}
        </select></label>
        {draft.repeat!=="none" && <p className={theme.subtle}>Completing a round creates the next mission with a fresh checklist. Existing future missions stay unchanged.</p>}
        <div className="flex items-center justify-between">
          <strong>Checklist · {entries.filter(i=>i.done).length}/{entries.length}</strong>
          <button className={`inline-flex items-center gap-1 rounded-full px-3 py-2 ${theme.button}`} type="button" disabled={entries.length>=50}
            onClick={()=>update({checklist:[...entries,{text:"",done:false}]})}><Plus size={14}/>Add step</button>
        </div>
        {entries.map((item,i)=><div key={i} className="flex items-center gap-3">
          <input type="checkbox" aria-label={"Complete step "+(i+1)} checked={item.done} onChange={()=>change(i,{done:!item.done})}/>
          <input required aria-label={"Step "+(i+1)} maxLength={240} value={item.text} onChange={e=>change(i,{text:e.target.value})}/>
          <button type="button" aria-label={"Remove step "+(i+1)} onClick={()=>update({checklist:entries.filter((_,j)=>j!==i)})}><X size={16}/></button>
        </div>)}
      </> : <p className={theme.subtle}>Notes, checklists, repeats and Trash need the Phase 7 database update.</p>}
      {!valid && <p role="alert">Check the title, schedule and any empty checklist steps.</p>}
      {error && <p role="alert">{error}</p>}
      <button disabled={locked || saving || !valid} className={`rounded-xl p-3 font-semibold w-full disabled:opacity-50 bg-gradient-to-r ${theme.accent} ${theme.accentText}`}>
        {saving?"Saving…":"Save changes"}
      </button>
    </form>
  </Sheet>;
}

export function TrashSheet({tasks,theme,locked,restore,remove,close,error}) {
  return <Sheet title="Trash" theme={theme} close={close}>
    {error && <p role="alert">{error}</p>}
    {!tasks.length && <p>Trash is empty.</p>}
    {[...tasks].sort((a,b)=>b.trashedAt.localeCompare(a.trashedAt)).map(t=>
      <div key={t.id} className="flex items-center gap-3 border-t border-white/10 py-4">
        <div className="min-w-0 flex-1"><strong className="break-words">{t.text}</strong><p className={theme.subtle}>Scheduled for {t.date}</p></div>
        <button disabled={locked} className={`inline-flex gap-2 items-center rounded-full px-3 py-2 ${theme.button}`} onClick={()=>restore([t.id])}><RotateCcw size={14}/>Restore</button>
        <button disabled={locked} aria-label="Delete permanently" title="Delete permanently" onClick={()=>{
          if (window.confirm("Permanently delete this mission? This cannot be undone.")) remove(t.id);
        }}><Trash2 size={17}/></button>
      </div>)}
  </Sheet>;
}

export function MissionTransfer({tasks,locked,theme,save}) {
  const file=useRef(null);
  const [contents,setContents]=useState("");
  const [message,setMessage]=useState("");
  let preview;
  if (contents) preview=previewImport(contents,tasks);
  const button="rounded-xl px-3 py-2 disabled:opacity-50 "+theme.button;
  function download() {
    const url=URL.createObjectURL(new Blob([exportMissions(tasks)],{type:"application/json"}));
    const link=document.createElement("a");
    link.href=url;
    link.download="astral-missions.json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
  }
  async function review(e) {
    const selected=e.target.files?.[0];
    if (!selected) return;
    e.target.value="";
    setMessage("");
    setContents("");
    try {
      const text=await selected.text();
      previewImport(text,tasks);
      setContents(text);
    } catch { setMessage("Choose a valid Astral mission export. No changes made."); }
  }
  async function confirm() {
    const count=preview.additions.length;
    setContents("");
    const ok=await save(preview.additions);
    setMessage(ok ? "Imported "+count+" missions." : "Import unconfirmed. Reload missions and check the database version before retrying.");
  }
  return <section className={`p-4 rounded-xl border space-y-3 text-sm ${theme.input}`}>
    <h3 className="font-semibold">Mission data</h3>
    <p className={`text-xs ${theme.subtle}`}>Includes completed missions. Excludes Trash, account details and browser history. Keep your JSON file private.</p>
    <div className="flex gap-2">
      <button className={button} onClick={download}>Export JSON</button>
      <button className={button} disabled={locked} onClick={()=>file.current.click()}>Import JSON</button>
      <input type="file" ref={file} accept=".json,application/json" className="hidden" onChange={review}/>
    </div>
    {preview && <>
      <p>{preview.additions.length} new · {preview.skipped} duplicates skipped</p>
      <ul className="max-h-32 overflow-auto text-xs">{preview.additions.map((t,i)=>
        <li className="break-words py-1" key={i}>{t.date} · {t.text}</li>)}</ul>
      <div className="flex gap-3">
        <button className={button} disabled={locked || !preview.additions.length} onClick={confirm}>Confirm import</button>
        <button onClick={()=>setContents("")}>Cancel</button>
      </div>
    </>}
    {message && <p role="status">{message}</p>}
  </section>;
}
