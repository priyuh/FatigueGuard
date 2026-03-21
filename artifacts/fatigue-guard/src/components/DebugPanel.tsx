import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { Card } from '@/components/ui/card';
import { Terminal } from 'lucide-react';

export function DebugPanel() {
  const {
    metrics, mode, isTabVisible, faceDetected,
    notifPermission, lastNotifTime, monitoringStatus, activeReminder,
  } = useFatigue();
  const d = metrics.debug;

  const rows: [string, string | number][] = [
    ['Mode',             mode],
    ['Monitoring state', monitoringStatus.state],
    ['Tab visible',      isTabVisible ? 'yes' : 'no'],
    ['Face detected',    faceDetected ? 'yes' : 'no'],
    ['─── Eye ──────────────', ''],
    ['Smoothed EAR',     d.smoothedEAR.toFixed(3)],
    ['PERCLOS',          `${metrics.perclos}%`],
    ['Blink rate',       `${metrics.blinkRate} bpm`],
    ['─── Yawn ─────────────', ''],
    ['Yawn state',       d.yawnState],
    ['Mouth open (ms)',  d.yawnDuration],
    ['Peak MAR',         d.yawnPeak.toFixed(3)],
    ['Smoothed MAR',     d.smoothedMAR.toFixed(3)],
    ['Confirmed yawns',  metrics.yawnCount],
    ['─── Posture ──────────', ''],
    ['Posture state',    metrics.postureState],
    ['Pitch (smooth)',   metrics.headPitch.toFixed(3)],
    ['Baseline pitch',   d.baselinePitch.toFixed(3)],
    ['Pitch deviation',  d.pitchDev.toFixed(3)],
    ['─── Lateral ──────────', ''],
    ['Lateral state',    metrics.lateralState],
    ['Yaw (smooth)',     metrics.headYaw.toFixed(3)],
    ['Baseline yaw',     d.baselineYaw.toFixed(3)],
    ['Yaw deviation',    d.yawDev.toFixed(3)],
    ['─── Movement ─────────', ''],
    ['Movement state',   metrics.movementState],
    ['Nod state',        d.nodStateName],
    ['Nods (60 s)',      d.nodCount],
    ['S2S events',       d.stsCount],
    ['─── Score ────────────', ''],
    ['Score',            metrics.score],
    ['Level',            metrics.level],
    ['Reason',           metrics.reason],
    ['─── Notifications ────', ''],
    ['Permission',       notifPermission],
    ['Last sent',        lastNotifTime > 0 ? new Date(lastNotifTime).toLocaleTimeString() : 'never'],
    ['─── Reminders ────────', ''],
    ['Active reminder',  activeReminder?.id ?? 'none'],
  ];

  return (
    <Card className="p-4 glass-panel border-indigo-500/20">
      <div className="flex items-center gap-2 mb-3">
        <Terminal className="w-4 h-4 text-indigo-400" />
        <span className="text-sm font-semibold text-indigo-300">Debug Panel</span>
        <span className="ml-auto text-[10px] text-muted-foreground bg-indigo-500/10 px-2 py-0.5 rounded-full">DEV ONLY</span>
      </div>
      <div className="font-mono text-[11px] space-y-0.5 max-h-96 overflow-y-auto pr-1">
        {rows.map(([k, v], i) =>
          String(k).startsWith('─') ? (
            <div key={i} className="text-indigo-500/50 pt-1">{k}</div>
          ) : (
            <div key={i} className="flex justify-between gap-3">
              <span className="text-muted-foreground/70">{k}</span>
              <span className={`text-right truncate max-w-[160px] ${
                k === 'Yawn state' && v !== 'closed' && v !== 'cooldown'
                  ? 'text-amber-400'
                  : k === 'Movement state' && v !== 'none'
                  ? 'text-rose-400'
                  : k === 'Posture state' && v !== 'stable'
                  ? 'text-amber-400'
                  : k === 'Lateral state' && v !== 'centered'
                  ? 'text-yellow-400'
                  : k === 'Nod state' && v !== 'idle'
                  ? 'text-orange-400'
                  : k === 'Active reminder' && v !== 'none'
                  ? 'text-cyan-400'
                  : 'text-foreground/80'
              }`}>{String(v)}</span>
            </div>
          )
        )}
      </div>
    </Card>
  );
}
