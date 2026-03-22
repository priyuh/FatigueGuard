import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { alertSoundManager } from '@/lib/alert-sound';
import { noFaceManager } from '@/lib/no-face-manager';
import { Card } from '@/components/ui/card';
import { Terminal } from 'lucide-react';

export function DebugPanel() {
  const {
    metrics, mode, isTabVisible, faceDetected,
    notifPermission, lastNotifTime, monitoringStatus, activeReminder,
    isSoundMuted, isHighFatigueModalOpen,
    noFacePhase, noFaceAwayDurationSecs, lastBreakSummary,
  } = useFatigue();
  const d = metrics.debug;

  type Row = [string, string | number];
  const rows: Row[] = [
    ['Mode',             mode],
    ['Monitoring',       monitoringStatus.state],
    ['Tab visible',      isTabVisible ? 'yes' : 'no'],
    ['Face detected',    faceDetected ? 'yes' : 'no'],
    ['Calibrating',      metrics.calibrating ? 'yes — hold still' : 'no'],

    ['─── Eye ──────────────', ''],
    ['Smoothed EAR',     d.smoothedEAR.toFixed(3)],
    ['PERCLOS',          `${metrics.perclos}%`],
    ['Blink rate',       `${metrics.blinkRate} bpm`],

    ['─── Yawn ─────────────', ''],
    ['Yawn state',       d.yawnState],
    ['Peak MAR',         d.yawnPeak.toFixed(3)],
    ['Smoothed MAR',     d.smoothedMAR.toFixed(3)],
    ['Confirmed yawns',  metrics.yawnCount],

    ['─── Raw signals ───────', ''],
    ['Raw pitch',        d.rawPitch.toFixed(4)],
    ['Raw yaw',          d.rawYaw.toFixed(4)],
    ['Raw roll',         d.rawRoll.toFixed(4)],

    ['─── Smoothed ──────────', ''],
    ['Pitch',            d.pitch.toFixed(4)],
    ['Yaw',              d.yaw.toFixed(4)],
    ['Roll',             d.roll.toFixed(4)],

    ['─── Baselines ─────────', ''],
    ['Baseline pitch',   d.baselinePitch.toFixed(4)],
    ['Baseline yaw',     d.baselineYaw.toFixed(4)],
    ['Baseline roll',    d.baselineRoll.toFixed(4)],

    ['─── Deviations ────────', ''],
    ['Pitch dev',        d.pitchDev.toFixed(4)],
    ['Yaw dev',          d.yawDev.toFixed(4)],
    ['Roll dev',         d.rollDev.toFixed(4)],

    ['─── States ────────────', ''],
    ['Posture',          metrics.postureState],
    ['Turn',             metrics.turnState],
    ['Tilt',             metrics.tiltState],
    ['Movement',         metrics.movementState],
    ['Nod FSM',          d.nodStateName],
    ['Nods (60 s)',       d.nodCount],
    ['S2S events',       d.stsCount],

    ['─── Score (15 s eval) ─', ''],
    ['Score',            metrics.score],
    ['Level',            metrics.level],
    ['Trend',            metrics.trend],
    ['Reason',           metrics.reason],

    ['─── Posture window ───', ''],
    ['% Downward (60s)',  `${metrics.pctDownward}%`],
    ['% Tilted (60s)',    `${metrics.pctTilted}%`],
    ['% Nodding (60s)',   `${metrics.pctNodding}%`],

    ['─── Notifications ────', ''],
    ['Permission',       notifPermission],
    ['Last sent',        lastNotifTime > 0 ? new Date(lastNotifTime).toLocaleTimeString() : 'never'],

    ['─── Reminders ────────', ''],
    ['Active',           activeReminder?.id ?? 'none'],

    ['─── Alert Sound ───────', ''],
    ['Audio unlocked',   alertSoundManager.audioUnlocked ? 'yes (gesture ok)' : 'no (need click)'],
    ['Sound muted',      isSoundMuted ? 'yes' : 'no'],
    ['Last played',      alertSoundManager.lastPlayedAt > 0
                           ? new Date(alertSoundManager.lastPlayedAt).toLocaleTimeString()
                           : 'never'],

    ['─── High-Fatigue Modal ─', ''],
    ['Modal open',       isHighFatigueModalOpen ? 'YES' : 'no'],
    ['HF threshold',     '75'],
    ['HF clear thr.',    '65'],

    ['─── No-Face / Break ───', ''],
    ['NF phase',         noFacePhase],
    ['Away secs',        noFacePhase === 'away' ? noFaceAwayDurationSecs : '-'],
    ['Score@leave',      noFacePhase !== 'present' ? noFaceManager.scoreAtLeave : '-'],
    ['Last break type',  lastBreakSummary?.type ?? 'none'],
  ];

  const stateVal = (key: string, val: string | number) => {
    if (key === 'Yawn state' && val !== 'closed') return 'text-amber-400';
    if (key === 'Movement' && val !== 'none') return 'text-rose-400';
    if (key === 'Posture' && val !== 'stable') return 'text-amber-400';
    if (key === 'Turn' && val !== 'forward') return 'text-yellow-400';
    if (key === 'Tilt' && val !== 'neutral') return 'text-yellow-400';
    if (key === 'Nod FSM' && val !== 'idle') return 'text-orange-400';
    if (key === 'Calibrating' && String(val).startsWith('yes')) return 'text-cyan-400';
    if (key === 'Active' && val !== 'none') return 'text-cyan-400';
    if (key === 'Modal open' && val === 'YES') return 'text-rose-400 font-bold';
    if (key === 'Sound muted' && val === 'yes') return 'text-amber-400';
    if (key === 'Audio unlocked' && String(val).startsWith('no')) return 'text-yellow-400';
    if (key === 'NF phase' && val === 'away') return 'text-amber-300 font-semibold';
    if (key === 'NF phase' && val === 'checking') return 'text-yellow-400';
    if (key === 'Last break type' && val !== 'none') return 'text-cyan-400';
    return 'text-foreground/80';
  };

  return (
    <Card className="p-4 glass-panel border-indigo-500/20">
      <div className="flex items-center gap-2 mb-3">
        <Terminal className="w-4 h-4 text-indigo-400" />
        <span className="text-sm font-semibold text-indigo-300">Debug Panel</span>
        <span className="ml-auto text-[10px] text-muted-foreground bg-indigo-500/10 px-2 py-0.5 rounded-full">DEV ONLY</span>
      </div>
      <div className="font-mono text-[11px] space-y-0.5 max-h-[520px] overflow-y-auto pr-1">
        {rows.map(([k, v], i) =>
          String(k).startsWith('─') ? (
            <div key={i} className="text-indigo-500/50 pt-1">{k}</div>
          ) : (
            <div key={i} className="flex justify-between gap-3">
              <span className="text-muted-foreground/70 shrink-0">{k}</span>
              <span className={`text-right truncate max-w-[180px] ${stateVal(k as string, v)}`}>
                {String(v)}
              </span>
            </div>
          )
        )}
      </div>
    </Card>
  );
}
