// Local timers never leave the device. Finished sessions merge by mission and end time.
export function mergeHistory(local,remote) {
  const cleared = Math.max(local.cleared || 0,remote.cleared || 0);
  const sessions = new Map();
  for (const item of [...remote.history,...local.history]) {
    if (item.end > cleared) sessions.set(item.end+":"+item.mission,item);
  }
  return {cleared,history:[...sessions.values()].sort((a,b)=>b.end-a.end)};
}

export function completionHistory(local,remote) {
  const byId = new Map(local.map(item=>[item.id,item]));
  for (const row of remote) {
    if (!row.source_day) byId.set(row.task_id,{id:row.task_id,end:Date.parse(row.recorded_at),tags:row.tags});
  }
  return [...byId.values()];
}

export async function readPages(query) {
  const rows=[];
  let expected;
  for (;;) {
    const {data,error,count}=await query().range(rows.length,rows.length+499);
    if (error) throw error;
    if (expected!==undefined && expected!==count) throw Error("Workspace changed while loading");
    expected=count;
    rows.push(...data);
    if (rows.length===count) return rows;
    if (!data.length || count==null || rows.length>count) throw Error("Incomplete workspace");
  }
}

export function validSlot(slot,value) {
  const strings = a=>Array.isArray(a) && a.every(v=>typeof v==="string");
  if (slot==="sort") return ["manual","newest","priority","time"].includes(value);
  if (slot==="tags" || /^order:\d{4}-\d{2}-\d{2}$/.test(slot)) return strings(value);
  if (slot==="focus") return Number.isFinite(value?.cleared) && Array.isArray(value?.history)
    && value.history.every(s=>typeof s?.subject==="string" && Number.isFinite(s.seconds) && s.seconds>=0
      && Number.isFinite(new Date(s.end).getTime()) && Number.isFinite(s.end) && (!s.tags || strings(s.tags)));
  return slot==="preferences" && Number.isSafeInteger(value?.dailyGoal) && value.dailyGoal>0
    && Object.keys(value).every(k=>["dailyGoal","weekdayGoals","forgivingStreak"].includes(k))
    && typeof value.forgivingStreak==="boolean" && typeof value.weekdayGoals==="object" && value.weekdayGoals!==null
    && Object.entries(value.weekdayGoals).every(([k,n])=>/^[0-6]$/.test(k)&&Number.isInteger(n)&&n>=0&&n<=100);
}

export async function writeSlot(client,owner,slot,payload,expected) {
  if (!validSlot(slot,payload)) throw Error("Invalid workspace");
  const revision=crypto.randomUUID();
  const table=client.from("astral_workspace");
  const query=expected ? table.update({revision,payload}).eq("user_id",owner).eq("slot",slot).eq("revision",expected)
    : table.insert({user_id:owner,slot,revision,payload});
  const {data,error}=await query.select("revision").single();
  if (error || data?.revision!==revision) throw error || Error("Workspace changed");
  return revision;
}

export function connect(client,owner,show) {
  let active=true, busy=false, again=false, ready=false;
  const pending=new Map();
  const revisions=new Map();
  const values={};
  let activity=[];
  const publish=status=>{if(active) show({values:{...values},activity,status});};
  async function sync() {
    if (!active) return;
    if (busy) { again=true; return; }
    busy=true;
    try {
      const rows=await readPages(()=>client.from("astral_workspace").select("slot,revision,payload",{count:"exact"})
        .eq("user_id",owner).order("slot"));
      const events=await readPages(()=>client.from("astral_activity").select("task_id,source_day,recorded_at,tags",{count:"exact"})
        .eq("user_id",owner).order("task_id").order("source_day"));
      if (!active) return;
      activity=events;
      let conflict=false;
      for (const {slot,revision,payload} of rows) {
        if (!validSlot(slot,payload)) throw Error("Invalid workspace");
        if (pending.has(slot) && revision!==revisions.get(slot)) {
          if (slot==="focus") pending.set(slot,mergeHistory(pending.get(slot),payload));
          else if (slot==="tags") pending.set(slot,[...new Set([...payload,...pending.get(slot)])]);
          else {
            pending.delete(slot);
            conflict=true;
          }
        }
        revisions.set(slot,revision);
        values[slot]=payload;
      }
      ready=true;
      for (const [slot,payload] of [...pending]) {
        if (!active) return;
        const revision=await writeSlot(client,owner,slot,payload,revisions.get(slot));
        revisions.set(slot,revision);
        if (pending.get(slot)===payload) pending.delete(slot);
        values[slot]=pending.get(slot) ?? payload;
      }
      publish(pending.size?"Saving…":conflict?"Changed elsewhere. Review the latest values.":"Synced");
    } catch {
      publish("Could not sync. Check connectivity and retry.");
    } finally {
      busy=false;
      if (again && active) {again=false;void sync();}
    }
  }
  return {sync,close(){active=false;},save(slot,value){
    if (!active || !ready) return;
    pending.set(slot,value);
    values[slot]=value;
    publish("Saving…");
    void sync();
  }};
}
