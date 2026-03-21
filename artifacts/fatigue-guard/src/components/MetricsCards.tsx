import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { Card } from '@/components/ui/card';
import { Eye, Clock, Activity, MoveDown } from 'lucide-react';
import { motion } from 'framer-motion';

export function MetricsCards() {
  const { metrics } = useFatigue();

  const cards = [
    {
      title: 'Blink Rate',
      value: `${metrics.blinkRate}`,
      unit: 'blinks/min',
      icon: <Eye className="w-4 h-4 text-cyan-500" />,
      highlight: metrics.blinkRate < 5 || metrics.blinkRate > 30,
      description: 'Normal: 15-20 bpm'
    },
    {
      title: 'Eye Closure (PERCLOS)',
      value: `${metrics.perclos}%`,
      unit: 'time closed',
      icon: <Clock className="w-4 h-4 text-emerald-500" />,
      highlight: metrics.perclos > 20,
      description: 'Rolling 60s window'
    },
    {
      title: 'Yawn Frequency',
      value: `${metrics.yawnCount}`,
      unit: 'recent yawns',
      icon: <Activity className="w-4 h-4 text-amber-500" />,
      highlight: metrics.yawnCount > 0,
      description: 'Signs of drowsiness'
    },
    {
      title: 'Head Posture',
      value: metrics.headNodCount > 0 ? 'Nodding' : 'Stable',
      unit: 'posture',
      icon: <MoveDown className="w-4 h-4 text-indigo-500" />,
      highlight: metrics.headNodCount > 0,
      description: 'Microsleep indicator'
    }
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c, i) => (
        <motion.div 
          key={c.title}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.1 }}
        >
          <Card className={`p-4 glass-panel flex flex-col justify-between h-full transition-colors duration-500 ${c.highlight ? 'border-destructive/50 bg-destructive/5' : ''}`}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-muted-foreground">{c.title}</span>
              <div className="p-2 bg-white/5 rounded-lg border border-white/10">
                {c.icon}
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className={`text-2xl font-bold font-display ${c.highlight ? 'text-destructive' : 'text-foreground'}`}>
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
