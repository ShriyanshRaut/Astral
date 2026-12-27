import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { compressWallpaper, decodeWallpaper, wallpaperAccount } from "./wallpaper";

export function useWallpaper(client, owner, makeTheme) {
  const account = useMemo(()=>wallpaperAccount(client,owner),[client,owner]);
  const key = "astral-wallpaper-v2:" + owner;
  const modeKey = "astral-wallpaper-mode:" + owner;
  const [local,setLocal] = useState(()=>{
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      return saved?.wallpaperUrl?.startsWith("data:image/") ? saved : null;
    } catch { return null; }
  });
  const [follow,setFollow] = useState(()=>{
    try {
      const mode = localStorage.getItem(modeKey);
      return mode ? mode==="account" : !local;
    } catch { return true; }
  });
  const [remote,setRemote] = useState(null);
  const [status,setStatus] = useState("checking");
  const [error,setError] = useState("");
  const active = useRef(false);
  const busy = useRef(false);
  const generation = useRef(0);
  const cached = useRef(null);

  const refresh = useCallback(async()=>{
    if (busy.current || !client) return;
    const id = ++generation.current;
    try {
      const row = await account.fetch(cached.current);
      if (row && row !== cached.current) row.theme = await makeTheme(await decodeWallpaper(row.image));
      if (!active.current || id !== generation.current) return;
      cached.current = row;
      setRemote(row);
      setStatus("ready");
    } catch {
      if (active.current && id === generation.current) setStatus("error");
    }
  },[account,client,makeTheme]);

  useEffect(()=>{
    active.current = true;
    const visible = ()=>{ if (!document.hidden) refresh(); };
    const timer = setTimeout(visible,0);
    window.addEventListener("focus",visible);
    window.addEventListener("online",visible);
    document.addEventListener("visibilitychange",visible);
    return ()=>{
      active.current = false;
      clearTimeout(timer);
      window.removeEventListener("focus",visible);
      window.removeEventListener("online",visible);
      document.removeEventListener("visibilitychange",visible);
    };
  },[refresh]);

  function chooseMode(useAccount) {
    setFollow(useAccount);
    setError("");
    try { localStorage.setItem(modeKey,useAccount ? "account" : "local"); }
    catch { setError("Wallpaper choice applies to this session only."); }
  }

  function setLocalTheme(theme) {
    if (!active.current) return;
    chooseMode(false);
    setLocal(theme);
    try {
      if (theme) localStorage.setItem(key,JSON.stringify(theme));
      else localStorage.removeItem(key);
    } catch { setError("Wallpaper changed for this session only. Browser storage is unavailable or full."); }
  }

  async function changeAccount(remove) {
    if (busy.current || status!=="ready" || (remove ? !remote : !local)) return;
    if (remote && !window.confirm(remove
      ? "Remove the synced wallpaper from your account? Local copies will remain."
      : "Replace the wallpaper on devices using your account wallpaper?")) return;
    busy.current = true;
    generation.current++;
    setStatus("saving");
    try {
      let next = null;
      if (remove) await account.remove(remote.revision);
      else {
        const image = await compressWallpaper(local.wallpaperUrl);
        const theme = await makeTheme(await decodeWallpaper(image));
        if (!active.current) return;
        next = await account.save(image,remote?.revision);
        next.theme = theme;
      }
      if (!active.current) return;
      cached.current = next;
      setRemote(next);
      chooseMode(true);
      setStatus("ready");
    } catch {
      if (active.current) setStatus("error");
    } finally { busy.current = false; }
  }

  return {
    theme: (follow && remote?.theme) || local, setLocalTheme, error, setError,
    sync: {status,refresh,changeAccount,follow:()=>chooseMode(true),
      synced:!!remote && follow, hasRemote:!!remote, hasLocal:!!local},
  };
}
