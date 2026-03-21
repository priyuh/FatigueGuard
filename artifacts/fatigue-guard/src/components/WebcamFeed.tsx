import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { CameraOff, ScanFace, PauseCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';

export function WebcamFeed() {
  const { videoRef, canvasRef, isReady, faceDetected, isTabVisible } = useFatigue();

  const monitoringActive = isReady && isTabVisible;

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

      {isReady && !faceDetected && isTabVisible && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/60 backdrop-blur-sm text-muted-foreground z-10 transition-all duration-500">
          <CameraOff className="w-12 h-12 mb-4 text-destructive opacity-80" />
          <p className="font-medium">No face detected</p>
          <p className="text-sm mt-1">Position your face in view</p>
        </div>
      )}

      {!isTabVisible && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm text-muted-foreground z-10">
          <PauseCircle className="w-12 h-12 mb-4 text-amber-400 opacity-90" />
          <p className="font-medium text-amber-300">Monitoring paused</p>
          <p className="text-sm mt-1 text-center max-w-[220px] opacity-70">
            Tab is inactive — switch back to resume analysis
          </p>
        </div>
      )}

      {/* Monitoring state badge */}
      <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 z-20">
        {monitoringActive ? (
          <>
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            <span className="text-xs font-semibold text-emerald-300">
              {faceDetected ? 'Active Monitoring' : 'Searching…'}
            </span>
          </>
        ) : (
          <>
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="text-xs font-semibold text-amber-300">Paused: Tab Inactive</span>
          </>
        )}
      </div>

      {/* Background-monitoring notice (small, bottom-right) */}
      <div className="absolute bottom-3 right-3 z-20">
        <span className="text-[10px] text-white/30 bg-black/40 px-2 py-1 rounded-full">
          Background monitoring limited by browser
        </span>
      </div>
    </Card>
  );
}
