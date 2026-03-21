import React, { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import { ModeSelector } from './ModeSelector';
import { DemoMode } from './DemoMode';

export function TopBar() {
  const [sessionTime, setSessionTime] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSessionTime(prev => prev + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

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
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            Session Time: {formatTime(sessionTime)}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <DemoMode />
        <ModeSelector />
      </div>
    </header>
  );
}
