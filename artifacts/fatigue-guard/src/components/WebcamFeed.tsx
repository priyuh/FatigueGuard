import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { CameraOff, Clock, Coffee, ScanFace, MonitorX, Radio, RefreshCw, Sunrise } from 'lucide-react';
import { Card } from '@/components/ui/card';

function fmtSecs(secs: number): string {
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function breakHintLabel(secs: number): string {
  if (secs < 30)  return 'Micro-break';
  if (secs < 180) return 'Short break';
  if (secs < 600) return 'Break';
  return 'Recovery break';
}

export function WebcamFeed() {
  const {
    videoRef, canvasRef, isReady, faceDetected,
    monitoringStatus, metrics, recalibrate,
    noFacePhase, noFaceAwayDurationSecs,
  } = useFatigue();
  const { state, label } = monitoringStatus;

  const isActive     = state === 'active';
  const isBackground = state === 'background_limited';
  const isPaused     = state === 'paused';
  const isCalibrating = metrics.calibrating && isReady;

  return (
    <Card className="relative overflow-hidden glass-panel border-white/5 aspect-[4/3] w-full flex items-center justify-center bg-black/50">
      <video ref={videoRef} className="hidden" playsInline muted autoPlay />

      <canvas
        ref={canvasRef}
        width={640}
        height={480}
        className="w-full h-full object-cover"
        style={{ transform: 'scaleX(-1)' }}
      />

      {!isReady && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm text-muted-foreground z-10">
          <ScanFace className="w-12 h-12 mb-4 animate-pulse text-primary" />
          <p className="font-medium animate-pulse">Initialising AI engine…</p>
        </div>
      )}

      {/* Calibration overlay — shown while the analyzer is building a neutral baseline */}
      {isCalibrating && isActive && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/75 backdrop-blur-sm z-10">
          <ScanFace className="w-10 h-10 mb-3 text-amber-400 animate-pulse" />
          <p className="font-semibold text-amber-300 text-sm">Calibrating — look straight at the camera</p>
          <p className="text-xs text-white/50 mt-1">Hold still for ~5 seconds</p>
        </div>
      )}

      {isReady && !faceDetected && isActive && !isCalibrating && (
        <div className="absolute inset-0 flex flex-col items-center justify-center backdrop-blur-sm z-10 transition-all duration-500"
             style={{ background: noFacePhase === 'away' ? 'rgba(0,0,0,0.55)' : 'rgba(15,17,23,0.6)' }}>
          {noFacePhase === 'away' ? (
            /* ── User is away — show break timer ─────────────────────── */
            <>
              <div className="w-14 h-14 mb-4 rounded-2xl bg-amber-500/15 border border-amber-500/25 flex items-center justify-center">
                {noFaceAwayDurationSecs < 180
                  ? <Coffee className="w-7 h-7 text-amber-400" />
                  : <Sunrise className="w-7 h-7 text-amber-400" />}
              </div>
              <p className="font-semibold text-amber-300 text-base">User Away</p>
              <p className="font-mono text-3xl font-bold text-amber-200 mt-1 tabular-nums">
                {fmtSecs(noFaceAwayDurationSecs)}
              </p>
              <p className="text-xs text-amber-500/70 mt-1">
                {breakHintLabel(noFaceAwayDurationSecs)}
              </p>
              <p className="text-[11px] text-white/30 mt-3">Score frozen — see break banner below</p>
            </>
          ) : noFacePhase === 'checking' ? (
            /* ── Grace period — face just disappeared ─────────────────── */
            <>
              <Clock className="w-10 h-10 mb-3 text-amber-400/60 animate-pulse" />
              <p className="font-medium text-amber-300/80">Step away detected…</p>
              <p className="text-sm mt-1 text-white/40">Return within 3 s to stay in session</p>
            </>
          ) : (
            /* ── Default — searching for face ─────────────────────────── */
            <>
              <CameraOff className="w-12 h-12 mb-4 text-destructive opacity-80" />
              <p className="font-medium text-muted-foreground">No face detected</p>
              <p className="text-sm mt-1 text-muted-foreground">Position your face in view</p>
            </>
          )}
        </div>
      )}

      {isBackground && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm text-muted-foreground z-10">
          <MonitorX className="w-12 h-12 mb-4 text-amber-400 opacity-90" />
          <p className="font-medium text-amber-300">Background Monitoring (Limited)</p>
          <p className="text-sm mt-1 text-center max-w-[260px] opacity-70">
            Tab inactive — webcam analysis is paused by browser. Last known state preserved.
          </p>
        </div>
      )}

      {isPaused && !isBackground && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm text-muted-foreground z-10">
          <ScanFace className="w-12 h-12 mb-4 text-amber-400 opacity-90 animate-pulse" />
          <p className="font-medium text-amber-300">Initialising…</p>
        </div>
      )}

      {/* Monitoring state badge */}
      <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 z-20">
        {isActive ? (
          <>
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            <span className="text-xs font-semibold text-emerald-300">
              {isCalibrating ? 'Calibrating…' : faceDetected ? 'Active Monitoring' : 'Searching…'}
            </span>
          </>
        ) : isBackground ? (
          <>
            <Radio className="w-2.5 h-2.5 text-amber-400 animate-pulse" />
            <span className="text-xs font-semibold text-amber-300">Background (Limited)</span>
          </>
        ) : (
          <>
            <span className="h-2.5 w-2.5 rounded-full bg-slate-500" />
            <span className="text-xs font-semibold text-slate-400">Paused</span>
          </>
        )}
      </div>

      {/* Recalibrate button — always visible when ready and not in demo mode */}
      {isReady && isActive && (
        <button
          onClick={recalibrate}
          title="Recalibrate neutral pose — sit still and look straight at the camera"
          className="absolute top-4 right-4 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 hover:border-primary/50 hover:bg-primary/10 transition-colors text-xs font-semibold text-white/60 hover:text-primary"
        >
          <RefreshCw className="w-3 h-3" />
          Recalibrate
        </button>
      )}

      {/* Browser-limitation notice */}
      <div className="absolute bottom-3 right-3 z-20">
        <span className="text-[10px] text-white/30 bg-black/40 px-2 py-1 rounded-full">
          Background monitoring is best-effort — alert reliability may vary when tab is inactive
        </span>
      </div>
    </Card>
  );
}
