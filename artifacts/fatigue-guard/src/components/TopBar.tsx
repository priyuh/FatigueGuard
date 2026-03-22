import React, { useEffect, useState } from 'react';
import { Shield, Bug, Volume2, VolumeX } from 'lucide-react';
import { ModeSelector } from './ModeSelector';
import { DemoMode } from './DemoMode';
import { AuthButton } from './AuthButton';
import { useFatigue } from '@/lib/FatigueContext';

function formatTime(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60).toString().padStart(2, '0');
  const s = (secs % 60).toString().padStart(2, '0');
  return h > 0 ? `${h}:${m}:${s}` : `${m}:${s}`;
}

export function TopBar({ onSettingsOpen }: { onSettingsOpen?: () => void }) {
  const [sessionTime, setSessionTime] = useState(0);
  const { isDebugMode, setDebugMode, isSoundMuted, toggleSoundMute } = useFatigue();

  useEffect(() => {
    const timer = setInterval(() => setSessionTime(p => p + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="sticky top-0 z-50 w-full glass-panel border-b border-white/5 px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-primary/20 text-primary rounded-xl glow-primary">
          <Shield className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold font-display tracking-wide text-foreground">
            Fatigue<span className="text-primary">Guard</span>
          </h1>
          <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            Session: {formatTime(sessionTime)}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {/* Sound mute toggle */}
        <button
          onClick={toggleSoundMute}
          title={isSoundMuted ? 'Unmute alert sounds' : 'Mute alert sounds'}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
            isSoundMuted
              ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
              : 'bg-white/5 border-white/10 text-muted-foreground hover:bg-white/10'
          }`}
        >
          {isSoundMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          {isSoundMuted ? 'Muted' : 'Sound'}
        </button>

        {/* Debug toggle */}
        <button
          onClick={() => setDebugMode(!isDebugMode)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
            isDebugMode
              ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
              : 'bg-white/5 border-white/10 text-muted-foreground hover:bg-white/10'
          }`}
        >
          <Bug className="w-3.5 h-3.5" />
          Debug
        </button>
        <DemoMode />
        <ModeSelector />
        <AuthButton onSettingsOpen={onSettingsOpen} />
      </div>
    </header>
  );
}
