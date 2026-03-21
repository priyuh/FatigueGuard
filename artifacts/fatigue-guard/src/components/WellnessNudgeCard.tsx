import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { X, PersonStanding, Eye, Coffee, Droplets } from 'lucide-react';
import { useFatigue } from '@/lib/FatigueContext';

const categoryStyles = {
  posture: {
    border: 'border-cyan-500/40',
    bg: 'bg-cyan-500/10',
    icon: <PersonStanding className="w-5 h-5 text-cyan-400" />,
    label: 'Posture Reminder',
    labelColor: 'text-cyan-400',
  },
  eye: {
    border: 'border-emerald-500/40',
    bg: 'bg-emerald-500/10',
    icon: <Eye className="w-5 h-5 text-emerald-400" />,
    label: 'Eye Reminder',
    labelColor: 'text-emerald-400',
  },
  break: {
    border: 'border-amber-500/40',
    bg: 'bg-amber-500/10',
    icon: <Coffee className="w-5 h-5 text-amber-400" />,
    label: 'Break Reminder',
    labelColor: 'text-amber-400',
  },
  wellness: {
    border: 'border-indigo-500/40',
    bg: 'bg-indigo-500/10',
    icon: <Droplets className="w-5 h-5 text-indigo-400" />,
    label: 'Wellness Nudge',
    labelColor: 'text-indigo-400',
  },
};

export function WellnessNudgeCard() {
  const { activeReminder, dismissReminder } = useFatigue();

  return (
    <AnimatePresence>
      {activeReminder && (
        <motion.div
          key={activeReminder.id}
          initial={{ opacity: 0, y: -8, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.98 }}
          transition={{ duration: 0.25 }}
        >
          <Card className={`p-4 glass-panel ${categoryStyles[activeReminder.category].border} ${categoryStyles[activeReminder.category].bg}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="shrink-0 mt-0.5">
                  {categoryStyles[activeReminder.category].icon}
                </div>
                <div>
                  <div className={`text-[10px] font-semibold uppercase tracking-widest mb-0.5 ${categoryStyles[activeReminder.category].labelColor}`}>
                    {categoryStyles[activeReminder.category].label}
                  </div>
                  <p className="text-sm font-semibold text-foreground leading-snug">
                    {activeReminder.title}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    {activeReminder.body}
                  </p>
                </div>
              </div>
              <Button
                size="icon"
                variant="ghost"
                className="h-6 w-6 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                onClick={dismissReminder}
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
