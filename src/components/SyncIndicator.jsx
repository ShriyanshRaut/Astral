import { Cloud, CloudLightning, WifiOff, AlertTriangle } from "lucide-react";

const statuses = {
  synced: [Cloud, "Synced", "text-emerald-400"],
  syncing: [CloudLightning, "Syncing", "text-cyan-400 animate-pulse"],
  loading: [CloudLightning, "Loading", "text-cyan-400 animate-pulse"],
  offline: [WifiOff, "Offline", "text-red-400"],
  error: [AlertTriangle, "Sync failed", "text-red-400"],
};

export function SyncIndicator({ status, onRefresh, disabled, liveStatus }) {
  const [Icon, label, color] = statuses[status] ?? statuses.loading;
  return (
    <button type="button" title="Refresh missions" disabled={disabled} onClick={onRefresh}
      className="hover:bg-white/10 disabled:opacity-70 flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-bold uppercase tracking-widest text-white/70 mr-2">
      <Icon className={`h-3 w-3 ${color}`} />
      <span role="status">{label}</span>
      {status === "synced" && liveStatus && (
        <span className={liveStatus === "connected" ? "text-emerald-400" : "text-amber-400"}>
          {liveStatus === "connected" ? "Live" : "Reconnecting"}
        </span>
      )}
    </button>
  );
}
