import React from 'react';
import { motion } from 'framer-motion';
import { useFatigue } from '@/lib/FatigueContext';
import { getLevelLabel } from '@/lib/mode-config';

export function FatigueGauge() {
  const { metrics, mode } = useFatigue();
  const { score, level } = metrics;

  // Arc math
  const radius = 80;
  const strokeWidth = 14;
  const circumference = Math.PI * radius; // Half circle
  const dashoffset = circumference - (score / 100) * circumference;

  const getColor = () => {
    if (level === 'focused') return '#10b981'; // Emerald 500
    if (level === 'mild') return '#eab308';    // Yellow 500
    if (level === 'moderate') return '#f97316'; // Orange 500
    return '#ef4444'; // Red 500
  };

  const color = getColor();

  return (
    <div className="relative flex flex-col items-center justify-center p-6 glass-panel rounded-2xl">
      <div className="relative w-[200px] h-[120px] overflow-hidden flex items-end justify-center">
        {/* Background Arc */}
        <svg width="200" height="120" className="absolute bottom-0">
          <path
            d={`M 20 110 A 80 80 0 0 1 180 110`}
            fill="none"
            stroke="var(--color-muted)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            className="opacity-50"
          />
          {/* Foreground Animated Arc */}
          <motion.path
            d={`M 20 110 A 80 80 0 0 1 180 110`}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashoffset }}
            transition={{ type: "spring", stiffness: 40, damping: 15 }}
            style={{ filter: `drop-shadow(0 0 8px ${color})` }}
          />
        </svg>

        {/* Value Display */}
        <div className="absolute bottom-2 flex flex-col items-center">
          <motion.span 
            className="text-5xl font-display font-bold tracking-tighter"
            animate={{ color }}
            transition={{ duration: 0.5 }}
          >
            {score}
          </motion.span>
          <span className="text-xs uppercase tracking-widest text-muted-foreground mt-1">Score</span>
        </div>
      </div>
      
      <div className="mt-6 text-center">
        <h3 className="text-lg font-semibold text-foreground capitalize tracking-wide" style={{ color }}>
          {getLevelLabel(mode, level)}
        </h3>
        <p className="text-sm text-muted-foreground mt-2 max-w-[220px] mx-auto leading-relaxed">
          {metrics.reason}
        </p>
      </div>
    </div>
  );
}
