import { useEffect, useMemo, useState } from "react";
import { connect } from "./workspace";

const empty = {values:{},activity:[],status:"Off"};

export function useWorkspace(client,owner,tasks) {
  const key="astral-workspace-enabled:"+owner;
  const [enabled,setEnabled]=useState(()=>{try{return localStorage.getItem(key)==="yes";}catch{return false;}});
  const [snapshot,show]=useState(empty);
  const [connection,setConnection]=useState(null);
  useEffect(()=>{
    if (!enabled) return;
    const service=connect(client,owner,show);
    const refresh=()=>{if(!document.hidden) void service.sync();};
    const timer=setTimeout(()=>{setConnection(service);refresh();},0);
    window.addEventListener("focus",refresh);
    window.addEventListener("online",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{
      clearTimeout(timer);
      service.close();
      window.removeEventListener("focus",refresh);
      window.removeEventListener("online",refresh);
      document.removeEventListener("visibilitychange",refresh);
    };
  },[client,owner,enabled]);
  useEffect(()=>{
    if (!connection) return;
    const timer=setTimeout(connection.sync,400);
    return ()=>clearTimeout(timer);
  },[connection,tasks]);
  const toggle=()=>{
    try{localStorage.setItem(key,enabled?"no":"yes");}catch{ /* session only */ }
    setEnabled(!enabled);show(empty);setConnection(null);
  };
  const moved=useMemo(()=>snapshot.activity.filter(a=>a.source_day).map(a=>a.source_day+":"+a.task_id),[snapshot.activity]);
  return {...snapshot,enabled,toggle,moved,save:connection?.save,retry:connection?.sync};
}
