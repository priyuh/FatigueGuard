import React from 'react';
import { Card } from '@/components/ui/card';
import { Car, AlertTriangle, ShieldAlert, Eye, Waves, Activity } from 'lucide-react';
import { useFatigue } from '@/lib/FatigueContext';
import { getLevelLabel } from '@/lib/mode-config';

export function DrivingModePanel() {
  const { metrics, mode } = useFatigue();

  const stateLabel = getLevelLabel(mode, metrics.level);

  const levelColor = {
    focused:   'text-green-400',
    mild:      'text-yellow-400',
    moderate:  'text-orange-400',
    high_risk: 'text-destructive',
  }[metrics.level] ?? 'text-muted-foreground';

  const isHighRisk = metrics.level === 'high_risk' || metrics.level === 'moderate';

  return (
    <Card className={`p-5 glass-panel ${isHighRisk ? 'border-orange-500/40' : 'border-orange-500/10'}`}>
      {/* Header */}
      <div className="flex items-center gap-2 mb-4">
        <Car className="w-4 h-4 text-orange-400" />
        <h3 className="text-sm font-semibold">Driver Alertness Monitor</h3>
        <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-300 uppercase tracking-wide">
          Beta
        </span>
      </div>

      {/* High-risk warning banner */}
      {isHighRisk && (
        <div className={`flex items-center gap-2 px-3 py-2.5 rounded-lg mb-4 ${
          metrics.level === 'high_risk' ? 'bg-destructive/15 border border-destructive/30' : 'bg-orange-500/15 border border-orange-500/30'
        }`}>
          <ShieldAlert className={`w-4 h-4 shrink-0 ${metrics.level === 'high_risk' ? 'text-destructive' : 'text-orange-400'}`} />
          <span className={`text-xs font-semibold ${metrics.level === 'high_risk' ? 'text-destructive' : 'text-orange-400'}`}>
            {metrics.level === 'high_risk'
              ? 'HIGH FATIGUE RISK — Pull over safely if driving'
              : 'Fatigue rising — reduce speed, increase vigilance'}
          </span>
        </div>
      )}

      {/* Alert state */}
      <div className="flex items-center gap-3 mb-4">
        <div className={`text-2xl font-bold ${levelColor}`}>{stateLabel}</div>
      </div>

      {/* Thresholds */}
      <div className="space-y-2 mb-4">
        <SignalRow
          icon={<Eye      className="w-3.5 h-3.5" />}
          label="Eye Closure (PERCLOS)"
          value={`${metrics.perclos.toFixed(1)}%`}
          warn={metrics.perclos > 12}
          danger={metrics.perclos > 20}
        />
        <SignalRow
          icon={<Waves    className="w-3.5 h-3.5" />}
          label="Yawns (60 s window)"
          value={String(metrics.yawnCount)}
          warn={metrics.yawnCount >= 1}
          danger={metrics.yawnCount >= 2}
        />
        <SignalRow
          icon={<Activity className="w-3.5 h-3.5" />}
          label="Head Nods"
          value={String(metrics.headNodCount)}
          warn={metrics.headNodCount >= 1}
          danger={metrics.headNodCount >= 2}
        />
      </div>

      {/* Safety disclaimer */}
      <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
        <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 mt-0.5 shrink-0" />
        <p className="text-[11px] text-yellow-300/80 leading-snug">
          Simulated driving monitoring only. This is not a certified road safety product.
          Always obey traffic laws and pull over safely if tired.
        </p>
      </div>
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
