import React from 'react';
import { Card } from '@/components/ui/card';
import { Moon, Eye, Waves, AlertTriangle } from 'lucide-react';
import { useFatigue } from '@/lib/FatigueContext';
import { getLevelLabel } from '@/lib/mode-config';

export function SleepModePanel() {
  const { metrics, mode } = useFatigue();

  const stateLabel = getLevelLabel(mode, metrics.level);

  const stateColor = {
    focused:   'text-green-400',
    mild:      'text-yellow-400',
    moderate:  'text-orange-400',
    high_risk: 'text-destructive',
  }[metrics.level] ?? 'text-muted-foreground';

  const stateDesc = {
    focused:   'You appear fully awake. No significant drowsiness signals detected.',
    mild:      'Drowsiness signs emerging. Eye closure and blink rate changing.',
    moderate:  'Possible sleep-onset behaviour detected. Consider resting.',
    high_risk: 'Significantly reduced wakefulness. Stop activity and rest if safe.',
  }[metrics.level] ?? '';

  // Drowsiness indicator (0–100, 0 = most awake)
  const drowsyPct = Math.min(100, metrics.score);
  const drowsyBars = Math.round(drowsyPct / 10);

  return (
    <Card className="p-5 glass-panel border-indigo-500/20">
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Moon className="w-4 h-4 text-indigo-400" />
        <h3 className="text-sm font-semibold">Sleep / Drowsiness Monitor</h3>
        <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 uppercase tracking-wide">
          Beta
        </span>
      </div>

      {/* State */}
      <div className="flex items-center gap-3 mb-4">
        <div className={`text-2xl font-bold ${stateColor}`}>{stateLabel}</div>
      </div>

      {/* State description */}
      <p className="text-xs text-muted-foreground mb-4">{stateDesc}</p>

      {/* Drowsiness bar */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] text-muted-foreground">Drowsiness Level</span>
          <span className="text-[11px] text-muted-foreground">{drowsyPct}%</span>
        </div>
        <div className="flex gap-0.5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className={`h-2 flex-1 rounded-full transition-colors duration-500 ${
                i < drowsyBars
                  ? i >= 8 ? 'bg-destructive' : i >= 5 ? 'bg-orange-500' : i >= 3 ? 'bg-yellow-400' : 'bg-green-400'
                  : 'bg-white/10'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Signal rows */}
      <div className="space-y-2">
        <SignalRow
          icon={<Eye className="w-3.5 h-3.5" />}
          label="Eye Closure (PERCLOS)"
          value={`${metrics.perclos.toFixed(1)}%`}
          warn={metrics.perclos > 25}
          danger={metrics.perclos > 45}
        />
        <SignalRow
          icon={<Waves className="w-3.5 h-3.5" />}
          label="Yawns (60 s window)"
          value={String(metrics.yawnCount)}
          warn={metrics.yawnCount >= 1}
          danger={metrics.yawnCount >= 3}
        />
        <SignalRow
          icon={<Moon className="w-3.5 h-3.5" />}
          label="Head Nods"
          value={String(metrics.headNodCount)}
          warn={metrics.headNodCount >= 2}
          danger={metrics.headNodCount >= 4}
        />
      </div>

      {/* Disclaimer */}
      <p className="mt-4 text-[10px] text-muted-foreground/50 leading-snug border-t border-white/5 pt-3">
        Sleep Mode is a wellness demo feature and is not a medical-grade sleep diagnostic tool.
        Do not use it to make health decisions.
      </p>
    </Card>
  );
}

function SignalRow({
  icon, label, value, warn, danger,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  warn: boolean;
  danger: boolean;
}) {
  const color = danger ? 'text-destructive' : warn ? 'text-yellow-400' : 'text-muted-foreground';
  return (
    <div className="flex items-center gap-2">
      <span className={`shrink-0 ${color}`}>{icon}</span>
      <span className="text-xs text-muted-foreground flex-1">{label}</span>
      <span className={`text-xs font-mono font-semibold ${color}`}>{value}</span>
    </div>
  );
}
