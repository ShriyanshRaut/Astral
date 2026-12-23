import { Cloud, CloudLightning, WifiOff, AlertTriangle } from "lucide-react";

const statuses = {
  synced: [Cloud, "Synced", "text-emerald-400"],
  syncing: [CloudLightning, "Syncing", "text-cyan-400 animate-pulse"],
  loading: [CloudLightning, "Loading", "text-cyan-400 animate-pulse"],
  offline: [WifiOff, "Offline", "text-red-400"],
  error: [AlertTriangle, "Sync failed", "text-red-400"],
};

export function SyncIndicator({ status }) {
  const [Icon, label, color] = statuses[status] ?? statuses.loading;
  return (
    <div role="status" className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-bold uppercase tracking-widest text-white/70 mr-2">
      <Icon className={`h-3 w-3 ${color}`} />
      <span>{label}</span>
    </div>
  );
}
