import React from "react";
import { LogIn, LogOut, Settings, User } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

interface AuthButtonProps {
  onSettingsOpen?: () => void;
}

export function AuthButton({ onSettingsOpen }: AuthButtonProps) {
  const { user, profile, loading, supabaseReady, signInWithGoogle, signOut } = useAuth();

  if (!supabaseReady) return null;

  if (loading) {
    return (
      <div className="h-8 w-24 rounded-lg bg-white/5 animate-pulse" />
    );
  }

  if (user) {
    const name   = profile?.displayName ?? user.email?.split("@")[0] ?? "User";
    const avatar = user.user_metadata?.["avatar_url"] as string | undefined;

    return (
      <div className="flex items-center gap-2">
        {/* Settings button */}
        <button
          onClick={onSettingsOpen}
          title="Open settings"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-white/5 border-white/10 text-xs font-medium text-muted-foreground hover:bg-white/10 hover:text-primary transition-colors"
        >
          <Settings className="w-3.5 h-3.5" />
          Settings
        </button>

        {/* User badge */}
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-primary/10 border border-primary/25">
          {avatar ? (
            <img src={avatar} alt={name} className="w-5 h-5 rounded-full object-cover" />
          ) : (
            <User className="w-4 h-4 text-primary" />
          )}
          <span className="text-xs font-medium text-primary max-w-[100px] truncate">{name}</span>
        </div>

        {/* Sign out */}
        <button
          onClick={signOut}
          title="Sign out"
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-white/5 border-white/10 text-xs font-medium text-muted-foreground hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-400 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={signInWithGoogle}
      className="flex items-center gap-2 px-3 py-1.5 rounded-lg border bg-white/5 border-white/15 text-xs font-semibold text-foreground/80 hover:bg-white/10 hover:border-primary/40 hover:text-primary transition-colors"
    >
      <LogIn className="w-3.5 h-3.5" />
      Sign in
    </button>
  );
}
