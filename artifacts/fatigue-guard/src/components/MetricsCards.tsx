import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { getModeConfig } from '@/lib/mode-config';
import { Card } from '@/components/ui/card';
import { Eye, Clock, Activity, PersonStanding } from 'lucide-react';
import { motion } from 'framer-motion';
import type { PostureState, LateralState, MovementState } from '@/hooks/use-fatigue-engine';

function postureLabel(state: PostureState): string {
  switch (state) {
    case 'slight_droop':    return 'Slight Droop';
    case 'sustained_droop': return 'Forward Droop';
    default:                return 'Stable';
  }
}

function lateralLabel(state: LateralState): string {
  switch (state) {
    case 'turned_left':     return 'Turned Left';
    case 'turned_right':    return 'Turned Right';
    case 'sustained_left':  return 'Left Deviation';
    case 'sustained_right': return 'Right Deviation';
    default:                return 'Centered';
  }
}

function movementLabel(state: MovementState): string {
  switch (state) {
    case 'nodding':     return 'Nodding';
    case 'side_to_side': return 'Side-to-Side';
    default:            return '';
  }
}

function postureColor(state: PostureState): string {
  switch (state) {
    case 'sustained_droop': return 'text-destructive';
    case 'slight_droop':    return 'text-amber-400';
    default:                return 'text-foreground';
  }
}

function lateralColor(state: LateralState): string {
  switch (state) {
    case 'sustained_left':
    case 'sustained_right': return 'text-orange-400';
    case 'turned_left':
    case 'turned_right':    return 'text-yellow-400';
    default:                return 'text-muted-foreground/70';
  }
}

function movementColor(state: MovementState): string {
  switch (state) {
    case 'nodding':      return 'text-destructive';
    case 'side_to_side': return 'text-amber-400';
    default:             return '';
  }
}

export function MetricsCards() {
  const { metrics, mode } = useFatigue();
  const cfg = getModeConfig(mode);

  const posLabel  = postureLabel(metrics.postureState);
  const latLabel  = lateralLabel(metrics.lateralState);
  const movLabel  = movementLabel(metrics.movementState);
  const headHighlight = metrics.postureState !== 'stable' || metrics.movementState !== 'none';

  const cards = [
    {
      title: 'Blink Rate',
      value: metrics.blinkRate > 0 ? `${metrics.blinkRate}` : '—',
      unit: 'blinks/min',
      icon: <Eye className="w-4 h-4 text-cyan-500" />,
      highlight: metrics.blinkRate > 0 && (metrics.blinkRate < 5 || metrics.blinkRate > 30),
      description: 'Normal: 15–20 bpm',
      content: null,
    },
    {
      title: 'Eye Closure (PERCLOS)',
      value: `${metrics.perclos}%`,
      unit: 'time closed',
      icon: <Clock className="w-4 h-4 text-emerald-500" />,
      highlight: metrics.perclos > cfg.perclosWarn,
      description: `Warning >${cfg.perclosWarn}% · High >${cfg.perclosHigh}%`,
      content: null,
    },
    {
      title: 'Confirmed Yawns',
      value: `${metrics.yawnCount}`,
      unit: 'in last 60 s',
      icon: <Activity className="w-4 h-4 text-amber-500" />,
      highlight: metrics.yawnCount >= cfg.yawnWarn,
      description: 'State-machine detection',
      content: null,
    },
    {
      title: 'Head Analysis',
      value: posLabel,
      unit: metrics.headNodCount > 0 ? `${metrics.headNodCount} nods` : 'posture',
      icon: <PersonStanding className="w-4 h-4 text-indigo-500" />,
      highlight: headHighlight,
      description: null,
      // Multi-row content for the three sub-states
      content: (
        <div className="mt-2 space-y-1 text-[11px] border-t border-white/5 pt-2">
          <div className="flex justify-between">
            <span className="text-muted-foreground/70">Posture</span>
            <span className={postureColor(metrics.postureState)}>{posLabel}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground/70">Lateral</span>
            <span className={lateralColor(metrics.lateralState)}>{latLabel}</span>
          </div>
          {movLabel && (
            <div className="flex justify-between">
              <span className="text-muted-foreground/70">Movement</span>
              <span className={movementColor(metrics.movementState)}>{movLabel}</span>
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c, i) => (
        <motion.div
          key={c.title}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.08 }}
        >
          <Card className={`p-4 glass-panel flex flex-col justify-between h-full transition-colors duration-500 ${c.highlight ? 'border-destructive/40 bg-destructive/5' : ''}`}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-muted-foreground">{c.title}</span>
              <div className="p-2 bg-white/5 rounded-lg border border-white/10">
                {c.icon}
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className={`text-2xl font-bold font-display ${c.highlight ? 'text-destructive' : ''} ${c.title === 'Head Analysis' ? postureColor(metrics.postureState) : ''}`}>
                  {c.value}
                </span>
                <span className="text-xs text-muted-foreground uppercase">{c.unit}</span>
              </div>
              {c.description && (
                <p className="text-xs text-muted-foreground/60 mt-1">{c.description}</p>
              )}
              {c.content}
            </div>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}
