import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useFatigue } from '@/lib/FatigueContext';

export function HighFatigueModal() {
  const { metrics, isHighFatigueModalOpen, dismissHighFatigueModal } = useFatigue();

  return (
    <AnimatePresence>
      {isHighFatigueModalOpen && (
        <motion.div
          key="hf-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 backdrop-blur-md"
          // Do NOT close on overlay click — user must use the button
        >
          <motion.div
            key="hf-card"
            initial={{ scale: 0.92, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0, y: 12 }}
            transition={{ type: 'spring', damping: 22, stiffness: 280 }}
            className="relative w-full max-w-md mx-4 bg-[#0f1117] border border-rose-500/40 rounded-2xl shadow-[0_0_80px_rgba(239,68,68,0.2)] p-8"
          >
            {/* X close button */}
            <button
              onClick={dismissHighFatigueModal}
              aria-label="Close fatigue warning"
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-white/10 text-white/40 hover:text-white/80 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Icon + heading */}
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-16 h-16 rounded-full bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mb-4 shadow-[0_0_30px_rgba(239,68,68,0.15)]">
                <AlertTriangle className="w-8 h-8 text-rose-400" />
              </div>
              <h2 className="text-2xl font-bold text-white mb-1 font-display">High Fatigue Warning</h2>
              <p className="text-sm text-white/40">Immediate attention recommended</p>
            </div>

            {/* Score + level pill */}
            <div className="flex items-center justify-center gap-5 mb-6 p-4 rounded-xl bg-rose-500/8 border border-rose-500/20">
              <div className="text-center">
                <span className="text-5xl font-bold text-rose-400 font-display leading-none">
                  {metrics.score}
                </span>
                <p className="text-[11px] text-white/35 uppercase tracking-widest mt-1.5">Fatigue Score</p>
              </div>
              <div className="h-12 w-px bg-white/10" />
              <div className="text-center">
                <span className="text-lg font-semibold text-rose-300 capitalize">
                  {metrics.level.replace('_', ' ')}
                </span>
                <p className="text-[11px] text-white/35 uppercase tracking-widest mt-1.5">Level</p>
              </div>
            </div>

            {/* Body message */}
            <p className="text-white/75 text-sm text-center leading-relaxed mb-4">
              Your fatigue level is elevated. Please take a short break, sit upright, rest your eyes, and reset before continuing.
            </p>

            {/* Detected reason */}
            {metrics.reason && metrics.reason !== 'Monitoring baseline...' && (
              <div className="mb-5 px-4 py-3 rounded-xl bg-white/4 border border-white/8">
                <p className="text-[11px] text-white/35 uppercase tracking-widest mb-1">Detected signal</p>
                <p className="text-sm text-white/65 leading-snug">{metrics.reason}</p>
              </div>
            )}

            {/* Primary dismiss button */}
            <button
              onClick={dismissHighFatigueModal}
              className="w-full py-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 active:bg-rose-500/40 border border-rose-500/40 text-rose-300 font-semibold text-sm transition-colors"
            >
              I understand — I'll take a break
            </button>

            <p className="text-center text-[11px] text-white/25 mt-3">
              This alert will not reopen until fatigue drops and rises again.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
