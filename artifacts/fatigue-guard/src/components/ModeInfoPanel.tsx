import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { getModeConfig } from '@/lib/mode-config';
import { Card } from '@/components/ui/card';
import { Briefcase, BookOpen, Car, Moon, Info, AlertTriangle } from 'lucide-react';

const MODE_ICONS: Record<string, React.ReactNode> = {
  work:    <Briefcase className="w-4 h-4 text-cyan-400" />,
  study:   <BookOpen  className="w-4 h-4 text-violet-400" />,
  driving: <Car       className="w-4 h-4 text-orange-400" />,
  sleep:   <Moon      className="w-4 h-4 text-indigo-400" />,
};

export function ModeInfoPanel() {
  const { mode, metrics } = useFatigue();
  const cfg = getModeConfig(mode);

  const rec =
    metrics.level === 'high_risk' ? cfg.recommendations.high :
    metrics.level === 'moderate'  ? cfg.recommendations.moderate :
    metrics.level === 'mild'      ? cfg.recommendations.mild : null;

  return (
    <Card className="p-5 glass-panel border-white/5">
      <div className="flex items-start gap-3">
        <div className="p-2 bg-white/5 rounded-xl border border-white/10 mt-0.5">
          {MODE_ICONS[mode] ?? <Info className="w-4 h-4 text-muted-foreground" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold capitalize">{mode} Mode</span>
            {cfg.isBeta && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400 uppercase tracking-wide">
                Beta
              </span>
            )}
            <span className="text-[10px] text-muted-foreground bg-white/5 px-2 py-0.5 rounded-full border border-white/10">
              {cfg.focusLabel}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{cfg.description}</p>
        </div>
      </div>

      {/* Beta disclaimer */}
      {cfg.isBeta && cfg.betaNote && (
        <div className="mt-3 flex items-start gap-2 p-3 rounded-xl bg-orange-500/10 border border-orange-500/20">
          <AlertTriangle className="w-3.5 h-3.5 text-orange-400 mt-0.5 shrink-0" />
          <p className="text-xs text-orange-300/80 leading-relaxed">{cfg.betaNote}</p>
        </div>
      )}

      {/* Active recommendation */}
      {rec && (
        <div className="mt-3 flex items-start gap-2 p-3 rounded-xl bg-primary/10 border border-primary/20">
          <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" />
          <p className="text-xs text-primary/90 leading-relaxed">{rec}</p>
        </div>
      )}

      {!rec && (
        <div className="mt-3 flex items-start gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
          <Info className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
          <p className="text-xs text-emerald-300/90 leading-relaxed">{cfg.reasons.ok}</p>
        </div>
      )}
    </Card>
  );
}
