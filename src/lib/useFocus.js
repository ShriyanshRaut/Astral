import { useCallback, useEffect, useState } from "react";
import { initialFocus, focusKey, readFocus, changeFocus } from "./focus";
import { remindersEnabled, soundEnabled } from "./reminders";
import { playBell } from "./reminderAudio";

export function useFocus(owner) {
  const key = focusKey(owner);
  const [state,setState] = useState(() => {
    try { return readFocus(localStorage.getItem(key)); } catch { return initialFocus; }
  });
  const [error,setError] = useState(false);
  const dispatch = useCallback(action => {
    function update() {
      try {
        const current = readFocus(localStorage.getItem(key));
        const next = changeFocus(current,action,Date.now());
        if (next !== current) localStorage.setItem(key,JSON.stringify(next));
        setState(next);
        setError(false);
        if (next.notice && next.notice !== current.notice && current.active?.until &&
          current.active.until <= Date.now() && Date.now()-current.active.until < 60000) {
          if (soundEnabled(window,owner)) playBell(window);
          if (remindersEnabled(window,owner)) {
            try { new Notification("Astral",{body:next.notice,silent:true,tag:"astral-focus"}); } catch { /* In-app reminder remains visible. */ }
          }
        }
      } catch { setError(true); }
    }
    if (navigator.locks) navigator.locks.request(key,update).catch(()=>setError(true));
    else update();
  },[key,owner]);

  useEffect(()=>{
    function sync(e) {
      if (e.key === key || e.key === null) dispatch({type:"sync"});
    }
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[key,dispatch]);
  const until = state.active?.until;
  useEffect(()=>{
    if (!until || error) return;
    const tick = ()=>dispatch({type:"tick"});
    const timer = setTimeout(tick,Math.max(0,until-Date.now())+10);
    const wake = ()=>{ if (Date.now()>=until) tick(); };
    document.addEventListener("visibilitychange",wake);
    window.addEventListener("pageshow",wake);
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener("visibilitychange",wake);
      window.removeEventListener("pageshow",wake);
    };
  },[until,error,dispatch]);
  return {state,dispatch,error};
}
