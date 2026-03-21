import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { getModeConfig } from '@/lib/mode-config';
import { Card } from '@/components/ui/card';
import { Eye, Clock, Activity, PersonStanding } from 'lucide-react';
import { motion } from 'framer-motion';

function postureLabel(state: string): string {
  switch (state) {
    case 'slight_droop':    return 'Slight Droop';
    case 'sustained_droop': return 'Forward Droop';
    case 'nodding':         return 'Nodding';
    case 'instability':     return 'Unstable';
    default:                return 'Stable';
  }
}

function postureColor(state: string): string {
  switch (state) {
    case 'nodding':
    case 'sustained_droop': return 'text-destructive';
    case 'slight_droop':    return 'text-amber-400';
    default:                return 'text-foreground';
  }
}

export function MetricsCards() {
  const { metrics, mode } = useFatigue();
  const cfg = getModeConfig(mode);

  const cards = [
    {
      title: 'Blink Rate',
      value: metrics.blinkRate > 0 ? `${metrics.blinkRate}` : '—',
      unit: 'blinks/min',
      icon: <Eye className="w-4 h-4 text-cyan-500" />,
      highlight: metrics.blinkRate > 0 && (metrics.blinkRate < 5 || metrics.blinkRate > 30),
      description: 'Normal: 15–20 bpm',
      valueClass: '',
    },
    {
      title: 'Eye Closure (PERCLOS)',
      value: `${metrics.perclos}%`,
      unit: 'time closed',
      icon: <Clock className="w-4 h-4 text-emerald-500" />,
      highlight: metrics.perclos > cfg.perclosWarn,
      description: `Warning >${cfg.perclosWarn}% · High >${cfg.perclosHigh}%`,
      valueClass: '',
    },
    {
      title: 'Confirmed Yawns',
      value: `${metrics.yawnCount}`,
      unit: 'in last 60 s',
      icon: <Activity className="w-4 h-4 text-amber-500" />,
      highlight: metrics.yawnCount >= cfg.yawnWarn,
      description: 'State-machine detection',
      valueClass: '',
    },
    {
      title: 'Head Posture',
      value: postureLabel(metrics.postureState),
      unit: metrics.headNodCount > 0 ? `${metrics.headNodCount} nods` : 'posture',
      icon: <PersonStanding className="w-4 h-4 text-indigo-500" />,
      highlight: metrics.postureState !== 'stable',
      description: `Pitch + lateral (yaw) deviation · yaw ${metrics.headYaw.toFixed(2)}`,
      valueClass: postureColor(metrics.postureState),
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
                <span className={`text-2xl font-bold font-display ${c.highlight ? 'text-destructive' : ''} ${c.valueClass}`}>
                  {c.value}
                </span>
                <span className="text-xs text-muted-foreground uppercase">{c.unit}</span>
              </div>
              <p className="text-xs text-muted-foreground/60 mt-1">{c.description}</p>
            </div>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}
