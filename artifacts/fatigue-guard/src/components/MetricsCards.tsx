import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { getModeConfig } from '@/lib/mode-config';
import { Card } from '@/components/ui/card';
import { Eye, Clock, Activity, PersonStanding, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { motion } from 'framer-motion';

function TrendIcon({ trend }: { trend: 'rising' | 'stable' | 'falling' }) {
  if (trend === 'rising')  return <TrendingUp   className="w-3 h-3 text-rose-400"    aria-label="Rising" />;
  if (trend === 'falling') return <TrendingDown  className="w-3 h-3 text-emerald-400" aria-label="Improving" />;
  return                          <Minus          className="w-3 h-3 text-muted-foreground/60" aria-label="Stable" />;
}

function MiniBar({ value, max = 100, color }: { value: number; max?: number; color: string }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-700 ${color}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function MetricsCards() {
  const { metrics, mode } = useFatigue();
  const cfg = getModeConfig(mode);

  const {
    blinkRate, perclos, yawnCount,
    pctDownward, pctTilted, pctNodding,
    calibrating, trend,
  } = metrics;

  const blinkAbnormal = blinkRate > 0 && (blinkRate < 5 || blinkRate > 30);
  const perclosWarn   = perclos > cfg.perclosWarn;
  const yawnWarn      = yawnCount >= cfg.yawnWarn;
  const postureWarn   = pctDownward > 25 || pctNodding > 10;

  // Colour helpers
  const perclosColor = perclos > cfg.perclosHigh ? 'bg-rose-500'
    : perclos > cfg.perclosWarn ? 'bg-amber-400' : 'bg-emerald-500';
  const postureColor = pctDownward > 50 ? 'bg-rose-500'
    : pctDownward > 25 ? 'bg-amber-400' : 'bg-emerald-500';
  const noddingColor = pctNodding > 30 ? 'bg-rose-500'
    : pctNodding > 10  ? 'bg-amber-400' : 'bg-emerald-500/60';
  const tiltColor    = pctTilted > 40 ? 'bg-amber-400' : 'bg-sky-500/60';

  const cards = [
    {
      title: 'Blink Rate',
      value: blinkRate > 0 ? `${blinkRate}` : '—',
      unit:  'blinks/min',
      icon:  <Eye className="w-4 h-4 text-cyan-500" />,
      highlight: blinkAbnormal,
      content: (
        <p className="text-xs text-muted-foreground/60 mt-1">
          {blinkRate === 0 ? 'Awaiting data' : 'Normal range: 15–20 bpm'}
        </p>
      ),
    },
    {
      title: 'Eye Closure',
      value: `${Math.round(perclos)}%`,
      unit:  'PERCLOS',
      icon:  <Clock className="w-4 h-4 text-emerald-500" />,
      highlight: perclosWarn,
      content: (
        <div className="mt-2 space-y-1">
          <MiniBar value={perclos} max={cfg.perclosHigh * 1.5} color={perclosColor} />
          <p className="text-[11px] text-muted-foreground/60">
            Warn &gt;{cfg.perclosWarn}% · High &gt;{cfg.perclosHigh}%
          </p>
        </div>
      ),
    },
    {
      title: 'Yawns — 60 s',
      value: `${yawnCount}`,
      unit:  'confirmed',
      icon:  <Activity className="w-4 h-4 text-amber-500" />,
      highlight: yawnWarn,
      content: (
        <p className="text-xs text-muted-foreground/60 mt-1">
          {yawnCount === 0
            ? 'None detected'
            : yawnCount >= cfg.yawnHigh
            ? 'High — consider a break'
            : 'Warn ≥1 · High ≥' + cfg.yawnHigh}
        </p>
      ),
    },
    {
      title: 'Head Posture — 1 min',
      value: calibrating ? 'Calibrating…' : `${Math.round(pctDownward)}%`,
      unit:  calibrating ? '' : 'forward droop',
      icon:  <PersonStanding className="w-4 h-4 text-indigo-500" />,
      highlight: !calibrating && postureWarn,
      content: calibrating ? (
        <p className="text-[11px] text-muted-foreground/60 mt-2">
          Establishing neutral baseline — hold still…
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          {/* Forward droop */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-muted-foreground/70">Forward droop</span>
              <span className={pctDownward > 25 ? 'text-amber-400' : 'text-muted-foreground/60'}>
                {Math.round(pctDownward)}%
              </span>
            </div>
            <MiniBar value={pctDownward} max={80} color={postureColor} />
          </div>
          {/* Nodding */}
          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-muted-foreground/70">Nodding activity</span>
              <span className={pctNodding > 10 ? 'text-rose-400' : 'text-muted-foreground/60'}>
                {Math.round(pctNodding)}%
              </span>
            </div>
            <MiniBar value={pctNodding} max={60} color={noddingColor} />
          </div>
          {/* Head tilt — only show if elevated */}
          {pctTilted > 10 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-muted-foreground/70">Head tilt</span>
                <span className="text-muted-foreground/60">{Math.round(pctTilted)}%</span>
              </div>
              <MiniBar value={pctTilted} max={80} color={tiltColor} />
            </div>
          )}
          {/* Trend indicator */}
          <div className="flex items-center gap-1.5 pt-0.5">
            <TrendIcon trend={trend} />
            <span className="text-[11px] text-muted-foreground/60">
              {trend === 'rising' ? 'Fatigue rising' : trend === 'falling' ? 'Improving' : 'Stable'}
            </span>
          </div>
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
          <Card className={`p-4 glass-panel flex flex-col justify-between h-full transition-colors duration-700 ${
            c.highlight ? 'border-destructive/40 bg-destructive/5' : ''
          }`}>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-medium text-muted-foreground">{c.title}</span>
              <div className="p-2 bg-white/5 rounded-lg border border-white/10">
                {c.icon}
              </div>
            </div>
            <div>
              <div className="flex items-baseline gap-1.5">
                <span className={`text-2xl font-bold font-display ${c.highlight ? 'text-destructive' : ''}`}>
                  {c.value}
                </span>
                {c.unit && (
                  <span className="text-xs text-muted-foreground uppercase">{c.unit}</span>
                )}
              </div>
              {c.content}
            </div>
          </Card>
        </motion.div>
      ))}
    </div>
  );
}
