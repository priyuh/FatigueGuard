import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { OperatingMode } from '@/lib/mode-config';
import { Car, Briefcase, BookOpen, Moon } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

interface ModeOption {
  id: OperatingMode;
  icon: React.ReactNode;
  label: string;
  isBeta?: boolean;
  betaNote?: string;
}

const MODES: ModeOption[] = [
  { id: 'work',    icon: <Briefcase className="w-4 h-4" />, label: 'Work' },
  { id: 'study',   icon: <BookOpen  className="w-4 h-4" />, label: 'Study' },
  {
    id: 'driving',
    icon: <Car  className="w-4 h-4" />,
    label: 'Driving',
    isBeta: true,
    betaNote: 'Experimental — not a certified road safety product. For awareness only.',
  },
  {
    id: 'sleep',
    icon: <Moon className="w-4 h-4" />,
    label: 'Sleep',
    isBeta: true,
    betaNote: 'Wellness demo — not a medical-grade sleep diagnostic tool.',
  },
];

export function ModeSelector() {
  const { mode, setMode } = useFatigue();

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex items-center p-1 bg-secondary rounded-xl border border-white/5 shadow-inner">
        {MODES.map((m) => {
          const isActive = mode === m.id;
          return (
            <Tooltip key={m.id}>
              <TooltipTrigger asChild>
                <button
                  onClick={() => setMode(m.id)}
                  className={`relative flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-300 z-10 ${
                    isActive ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="mode-selector-bg"
                      className={`absolute inset-0 rounded-lg shadow-lg ${
                        m.id === 'driving' ? 'bg-orange-600' :
                        m.id === 'sleep'   ? 'bg-indigo-600' :
                        'bg-primary'
                      }`}
                      initial={false}
                      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                      style={{ zIndex: -1 }}
                    />
                  )}
                  <span className="relative z-10">{m.icon}</span>
                  <span className="relative z-10 hidden sm:inline-block">{m.label}</span>
                  {m.isBeta && (
                    <span className={`relative z-10 hidden sm:inline-block text-[9px] font-bold px-1 py-0.5 rounded uppercase tracking-wide leading-none ${
                      isActive ? 'bg-white/20 text-white' : 'bg-orange-500/20 text-orange-400'
                    }`}>
                      Beta
                    </span>
                  )}
                </button>
              </TooltipTrigger>
              {m.isBeta && m.betaNote && (
                <TooltipContent className="max-w-[220px] text-xs">
                  <p className="font-semibold mb-1">{m.label} Mode (Beta)</p>
                  <p className="text-muted-foreground">{m.betaNote}</p>
                </TooltipContent>
              )}
            </Tooltip>
          );
        })}
      </div>
    </TooltipProvider>
  );
}
