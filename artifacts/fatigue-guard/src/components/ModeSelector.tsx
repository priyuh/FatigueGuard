import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { Car, Briefcase, BookOpen } from 'lucide-react';
import { motion } from 'framer-motion';

export function ModeSelector() {
  const { mode, setMode } = useFatigue();

  const modes = [
    { id: 'work', icon: <Briefcase className="w-4 h-4" />, label: 'Work' },
    { id: 'study', icon: <BookOpen className="w-4 h-4" />, label: 'Study' },
    { id: 'driving', icon: <Car className="w-4 h-4" />, label: 'Driving' },
  ] as const;

  return (
    <div className="flex items-center p-1 bg-secondary rounded-xl border border-white/5 shadow-inner">
      {modes.map((m) => {
        const isActive = mode === m.id;
        return (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`relative flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-300 z-10 ${
              isActive ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {isActive && (
              <motion.div
                layoutId="mode-selector-bg"
                className="absolute inset-0 bg-primary rounded-lg shadow-lg"
                initial={false}
                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                style={{ zIndex: -1 }}
              />
            )}
            <span className="relative z-10">{m.icon}</span>
            <span className="relative z-10 hidden sm:inline-block">{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}
