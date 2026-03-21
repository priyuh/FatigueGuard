import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { AlertCircle, X, Coffee, ShieldAlert } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export function AlertBanner() {
  const { activeAlert, dismissAlert } = useFatigue();

  return (
    <AnimatePresence>
      {activeAlert && (
        <motion.div
          initial={{ opacity: 0, y: -20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -20, scale: 0.95 }}
          className={`mt-4 w-full rounded-xl border p-4 shadow-2xl backdrop-blur-md flex items-start gap-4 ${
            activeAlert.type === 'urgent_high_risk' 
              ? 'bg-destructive/10 border-destructive/50 text-destructive'
              : activeAlert.type === 'moderate_break'
              ? 'bg-orange-500/10 border-orange-500/50 text-orange-500'
              : 'bg-yellow-500/10 border-yellow-500/50 text-yellow-500'
          }`}
        >
          <div className="shrink-0 mt-0.5">
            {activeAlert.type === 'urgent_high_risk' ? (
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            ) : activeAlert.type === 'moderate_break' ? (
              <Coffee className="w-6 h-6" />
            ) : (
              <AlertCircle className="w-6 h-6" />
            )}
          </div>
          
          <div className="flex-1">
            <h4 className="text-sm font-bold uppercase tracking-wider mb-1">
              {activeAlert.message}
            </h4>
            <p className="text-sm opacity-90 leading-relaxed">
              {activeAlert.recommendation}
            </p>
          </div>

          <button 
            onClick={dismissAlert}
            className="shrink-0 p-1.5 hover:bg-black/10 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
