import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { Card } from '@/components/ui/card';
import { Timer, Play, Square } from 'lucide-react';

const PRESETS = [
  { label: '25 min', seconds: 25 * 60 },
  { label: '45 min', seconds: 45 * 60 },
  { label: '60 min', seconds: 60 * 60 },
];

function fmt(s: number) {
  const m = Math.floor(s / 60).toString().padStart(2, '0');
  const sec = (s % 60).toString().padStart(2, '0');
  return `${m}:${sec}`;
}

export function StudySprintPanel() {
  const { sprintDuration, setSprintDuration, sprintRemaining, startSprint, stopSprint } = useFatigue();

  const isRunning = sprintRemaining !== null;
  const progress = isRunning && sprintDuration
    ? 1 - sprintRemaining! / sprintDuration
    : 0;

  return (
    <Card className="p-5 glass-panel border-violet-500/20">
      <div className="flex items-center gap-2 mb-4">
        <Timer className="w-4 h-4 text-violet-400" />
        <span className="text-sm font-semibold text-violet-300">Focus Sprint</span>
      </div>

      {/* Preset buttons */}
      <div className="flex gap-2 mb-4">
        {PRESETS.map(p => (
          <button
            key={p.label}
            onClick={() => { stopSprint(); setSprintDuration(p.seconds); }}
            disabled={isRunning}
            className={`flex-1 text-xs py-1.5 rounded-lg border transition-colors ${
              sprintDuration === p.seconds && !isRunning
                ? 'bg-violet-500/30 border-violet-500/60 text-violet-200'
                : 'bg-white/5 border-white/10 text-muted-foreground hover:bg-white/10'
            } disabled:opacity-40`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Countdown display */}
      <div className="text-center mb-4">
        <span className="text-4xl font-display font-bold tabular-nums text-violet-300">
          {isRunning ? fmt(sprintRemaining!) : fmt(sprintDuration ?? 25 * 60)}
        </span>
        {isRunning && (
          <div className="mt-2 h-1.5 bg-white/5 rounded-full overflow-hidden">
            <div
              className="h-full bg-violet-500 transition-all duration-1000"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex gap-2">
        {!isRunning ? (
          <button
            onClick={startSprint}
            disabled={sprintDuration === null}
            className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/40 text-violet-200 text-sm font-medium transition-colors disabled:opacity-40"
          >
            <Play className="w-3.5 h-3.5" /> Start Sprint
          </button>
        ) : (
          <button
            onClick={stopSprint}
            className="flex-1 flex items-center justify-center gap-2 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-sm font-medium transition-colors"
          >
            <Square className="w-3.5 h-3.5" /> Stop
          </button>
        )}
      </div>
    </Card>
  );
}
