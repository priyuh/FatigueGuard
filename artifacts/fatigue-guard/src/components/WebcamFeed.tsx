import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { CameraOff, ScanFace } from 'lucide-react';
import { Card } from '@/components/ui/card';

export function WebcamFeed() {
  const { videoRef, canvasRef, isReady, faceDetected } = useFatigue();

  return (
    <Card className="relative overflow-hidden glass-panel border-white/5 aspect-[4/3] w-full flex items-center justify-center bg-black/50">
      
      {/* Video is hidden, we only render the Canvas for privacy/overlay integration */}
      <video 
        ref={videoRef} 
        className="hidden" 
        playsInline 
        muted 
        autoPlay
      />
      
      <canvas 
        ref={canvasRef}
        width={640}
        height={480}
        className="w-full h-full object-cover"
        style={{ transform: 'scaleX(-1)' }} // Mirror view
      />

      {/* Overlays */}
      {!isReady && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/80 backdrop-blur-sm text-muted-foreground z-10">
          <ScanFace className="w-12 h-12 mb-4 animate-pulse text-primary" />
          <p className="font-medium animate-pulse">Initializing MediaPipe AI Engine...</p>
        </div>
      )}

      {isReady && !faceDetected && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-background/60 backdrop-blur-sm text-muted-foreground z-10 transition-all duration-500">
          <CameraOff className="w-12 h-12 mb-4 text-destructive opacity-80" />
          <p className="font-medium">No face detected</p>
          <p className="text-sm mt-1">Please ensure your face is visible</p>
        </div>
      )}
      
      {/* Status indicator pill */}
      <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 z-20">
        <div className={`w-2.5 h-2.5 rounded-full ${faceDetected ? 'bg-emerald-500 animate-pulse' : 'bg-destructive'}`} />
        <span className="text-xs font-semibold text-white/90">
          {faceDetected ? 'AI Active' : 'Searching...'}
        </span>
      </div>

    </Card>
  );
}
