import React, { useEffect, useRef, useState } from 'react';
import { Clock, Coffee, Sunrise, UserCheck, X } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useFatigue } from '@/lib/FatigueContext';
import { BreakType } from '@/lib/no-face-manager';

// ── Helpers ─────────────────────────────────────────────────────────────────

function fmtSecs(secs: number): string {
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function breakLabel(type: BreakType): string {
  return type === 'micro'    ? 'Micro-break'    :
         type === 'short'    ? 'Short break'    :
         type === 'break'    ? 'Break'          : 'Recovery break';
}

function BreakIcon({ type, className }: { type: BreakType; className?: string }) {
  if (type === 'recovery') return <Sunrise className={className} />;
  if (type === 'break' || type === 'short') return <Coffee className={className} />;
  return <Clock className={className} />;
}

function currentBreakType(secs: number): BreakType {
  return secs < 30  ? 'micro' :
         secs < 180 ? 'short' :
         secs < 600 ? 'break' : 'recovery';
}

// ── Component ────────────────────────────────────────────────────────────────

export function NoFaceBanner() {
  const {
    noFacePhase,
    noFaceAwayDurationSecs,
    lastBreakSummary,
    dismissBreakSummary,
    metrics,
  } = useFatigue();

  // Local state: show/hide the return-summary card
  const [showSummary, setShowSummary] = useState(false);
  const prevPhaseRef = useRef(noFacePhase);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Detect away→present transition to reveal summary card
  useEffect(() => {
    if (prevPhaseRef.current === 'away' && noFacePhase === 'present' && lastBreakSummary) {
      setShowSummary(true);
      // Auto-dismiss after 8 s (unless user closes manually)
      if (dismissTimer.current) clearTimeout(dismissTimer.current);
      dismissTimer.current = setTimeout(() => {
        setShowSummary(false);
        dismissBreakSummary();
      }, 8000);
    }
    if (noFacePhase !== 'present') setShowSummary(false);
    prevPhaseRef.current = noFacePhase;
  }, [noFacePhase, lastBreakSummary]);

  // Cleanup on unmount
  useEffect(() => () => { if (dismissTimer.current) clearTimeout(dismissTimer.current); }, []);

  const handleDismiss = () => {
    if (dismissTimer.current) clearTimeout(dismissTimer.current);
    setShowSummary(false);
    dismissBreakSummary();
  };

  // ── Away mode card ─────────────────────────────────────────────────────────
  if (noFacePhase === 'away') {
    const secs = noFaceAwayDurationSecs;
    const type = currentBreakType(secs);

    return (
      <Card className="p-4 glass-panel border-amber-500/30 bg-amber-500/5">
        <div className="flex items-center gap-4">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center shrink-0">
            <BreakIcon type={type} className="w-4 h-4 text-amber-400" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-sm font-semibold text-amber-300">
                {breakLabel(type)}
              </span>
              <span className="text-[10px] uppercase tracking-widest text-amber-500/60 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/20">
                User Away
              </span>
            </div>
            <p className="text-xs text-white/45 truncate">
              Fatigue score frozen at{' '}
              <span className="text-amber-400/80 font-semibold">{metrics.score}</span>
              {' '}— will ease on return.
            </p>
          </div>

          <div className="text-right shrink-0">
            <span className="text-2xl font-bold font-mono text-amber-300 tabular-nums">
              {fmtSecs(secs)}
            </span>
            <p className="text-[10px] text-amber-600/60 uppercase tracking-widest">elapsed</p>
          </div>
        </div>

        {/* Progress bar — break type thresholds */}
        <div className="mt-3 h-1 rounded-full bg-white/5 overflow-hidden">
          <div
            className="h-full bg-amber-400/50 rounded-full transition-all duration-1000"
            style={{ width: `${Math.min(100, (secs / 600) * 100)}%` }}
          />
        </div>
        <div className="flex justify-between mt-1 text-[10px] text-white/20">
          <span>30s</span>
          <span>3 min</span>
          <span>10 min</span>
        </div>
      </Card>
    );
  }

  // ── Return-summary card ────────────────────────────────────────────────────
  if (showSummary && lastBreakSummary && noFacePhase === 'present') {
    const s      = lastBreakSummary;
    const isGood = s.type === 'break' || s.type === 'recovery';
    const colorCls = isGood
      ? 'border-emerald-500/30 bg-emerald-500/5'
      : 'border-cyan-500/30 bg-cyan-500/5';
    const textCls  = isGood ? 'text-emerald-300' : 'text-cyan-300';
    const iconCls  = isGood ? 'text-emerald-400' : 'text-cyan-400';
    const bgCls    = isGood ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-cyan-500/10 border-cyan-500/20';

    return (
      <Card className={`p-4 glass-panel ${colorCls}`}>
        <div className="flex items-center gap-4">
          <div className={`w-9 h-9 rounded-xl ${bgCls} border flex items-center justify-center shrink-0`}>
            <UserCheck className={`w-4 h-4 ${iconCls}`} />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span className={`text-sm font-semibold ${textCls}`}>{s.message}</span>
              <span className={`text-[10px] uppercase tracking-widest px-1.5 py-0.5 rounded ${bgCls} border ${textCls}/60`}>
                {breakLabel(s.type)} · {fmtSecs(s.durationSecs)}
              </span>
            </div>
            <p className="text-xs text-white/50 leading-relaxed">{s.submessage}</p>
          </div>

          <button
            onClick={handleDismiss}
            className="shrink-0 p-1 rounded-lg hover:bg-white/10 text-white/30 hover:text-white/60 transition-colors"
            aria-label="Dismiss break summary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </Card>
    );
  }

  return null;
}
