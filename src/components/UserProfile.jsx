import { LogOut, User } from "lucide-react";

export function UserProfile({ user, signOut, buttonClass }) {
  const metadata = user.user_metadata ?? {};
  const avatar = metadata.avatar_url;
  const provider = { github: "GitHub", google: "Google" }[user.app_metadata?.provider];
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3">
      {typeof avatar === "string" && /^https:\/\/(avatars\.githubusercontent\.com|lh\d+\.googleusercontent\.com)\//.test(avatar)
        ? <img className="h-9 w-9 rounded-full" alt="" src={avatar} referrerPolicy="no-referrer" />
        : <User className="h-5 w-5 shrink-0" />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{String(metadata.full_name || metadata.name || user.email || "Astral account")}</p>
        <p className="truncate text-xs opacity-70">{[provider, user.email].filter(Boolean).join(" · ")}</p>
      </div>
      <button onClick={signOut} className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs ${buttonClass}`}>
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </div>
  );
}
