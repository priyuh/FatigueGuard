import { useEffect, useRef, useState, useCallback } from 'react';
import { FaceMesh, Results } from '@mediapipe/face_mesh';
import { getEAR, getMAR, getHeadPitch, clamp } from '@/lib/math-utils';

export type OperatingMode = 'work' | 'study' | 'driving';

export interface FatigueMetrics {
  score: number;
  level: 'focused' | 'mild' | 'moderate' | 'high_risk';
  blinkRate: number; // blinks per minute
  perclos: number;   // % of time eyes closed in last 60s
  yawnCount: number; // yawns in last 60s
  headNodCount: number; // head nods down in last 60s
  reason: string;
}

export interface EngineState {
  isReady: boolean;
  faceDetected: boolean;
  metrics: FatigueMetrics;
}

// MediaPipe Landmark Indices
const LEFT_EYE = [362, 385, 387, 263, 373, 380];
const RIGHT_EYE = [33, 160, 158, 133, 153, 144];
const MOUTH = [13, 14, 308, 78];

interface FrameData {
  timestamp: number;
  ear: number;
  mar: number;
  pitch: number;
}

export function useFatigueEngine(mode: OperatingMode, isDemoMode: boolean) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  const [state, setState] = useState<EngineState>({
    isReady: false,
    faceDetected: false,
    metrics: {
      score: 0,
      level: 'focused',
      blinkRate: 0,
      perclos: 0,
      yawnCount: 0,
      headNodCount: 0,
      reason: 'Monitoring baseline...'
    }
  });

  // Rolling buffer for 60 seconds
  const bufferRef = useRef<FrameData[]>([]);
  // Timestamped arrays for rolling-window counting
  const blinkTimestampsRef = useRef<number[]>([]);
  const yawnTimestampsRef = useRef<number[]>([]);
  const nodTimestampsRef = useRef<number[]>([]);
  const isEyeClosedRef = useRef<boolean>(false);
  const isYawningRef = useRef<boolean>(false);
  const basePitchRef = useRef<number | null>(null);
  const isNoddingRef = useRef<boolean>(false);

  // Demo mode state overrides
  const demoStartTimeRef = useRef<number>(0);

  const processFrame = useCallback((results: Results) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    
    if (canvas && ctx) {
      ctx.save();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Draw video frame
      ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);

      const now = Date.now();

      if (results.multiFaceLandmarks && results.multiFaceLandmarks.length > 0) {
        const landmarks = results.multiFaceLandmarks[0];
        
        // --- DRAW LANDMARKS (Techy Overlay) ---
        ctx.fillStyle = '#06b6d4'; // Cyan
        LEFT_EYE.concat(RIGHT_EYE).forEach(idx => {
          const p = landmarks[idx];
          ctx.beginPath();
          ctx.arc(p.x * canvas.width, p.y * canvas.height, 1.5, 0, 2 * Math.PI);
          ctx.fill();
        });
        ctx.fillStyle = '#fbbf24'; // Yellow
        MOUTH.forEach(idx => {
          const p = landmarks[idx];
          ctx.beginPath();
          ctx.arc(p.x * canvas.width, p.y * canvas.height, 2, 0, 2 * Math.PI);
          ctx.fill();
        });
        
        // --- SIGNAL EXTRACTION ---
        const leftEAR = getEAR(landmarks, LEFT_EYE);
        const rightEAR = getEAR(landmarks, RIGHT_EYE);
        const ear = (leftEAR + rightEAR) / 2.0;
        const mar = getMAR(landmarks, MOUTH);
        const pitch = getHeadPitch(landmarks);

        // Append to buffer
        bufferRef.current.push({ timestamp: now, ear, mar, pitch });

        // Maintain 60s window
        while (bufferRef.current.length > 0 && now - bufferRef.current[0].timestamp > 60000) {
          bufferRef.current.shift();
        }

        // --- BLINK DETECTION ---
        const EAR_THRESHOLD = mode === 'driving' ? 0.24 : 0.22;
        if (ear < EAR_THRESHOLD) {
          if (!isEyeClosedRef.current) {
            isEyeClosedRef.current = true;
            // Record this blink timestamp for rolling-window counting
            blinkTimestampsRef.current.push(now);
          }
        } else {
          isEyeClosedRef.current = false;
        }

        // --- YAWN DETECTION ---
        const MAR_THRESHOLD = 0.5;
        if (mar > MAR_THRESHOLD) {
          if (!isYawningRef.current) {
            isYawningRef.current = true;
            // Record this yawn timestamp for rolling-window counting
            yawnTimestampsRef.current.push(now);
          }
        } else {
          isYawningRef.current = false;
        }

        // --- HEAD NOD DETECTION ---
        if (basePitchRef.current === null) {
          basePitchRef.current = pitch;
        } else {
          basePitchRef.current = basePitchRef.current * 0.99 + pitch * 0.01;
        }

        const pitchDiff = pitch - basePitchRef.current;
        if (pitchDiff > 0.05) {
          if (!isNoddingRef.current) {
            isNoddingRef.current = true;
            nodTimestampsRef.current.push(now);
          }
        } else {
          isNoddingRef.current = false;
        }

        setState(prev => ({ ...prev, faceDetected: true }));
      } else {
        setState(prev => ({ ...prev, faceDetected: false }));
      }
      ctx.restore();
    }
  }, [mode]);

  // Compute metrics loop (runs every 1s)
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const buffer = bufferRef.current;
      
      let perclos = 0;
      let score = 0;
      let reason = 'Maintaining focus.';
      let yawnCount = 0;
      let nodCount = 0;
      let blinkRate = 0;

      if (!isDemoMode) {
        const WINDOW = 60000; // 60-second rolling window

        // Prune all timestamp arrays to the last 60s
        blinkTimestampsRef.current = blinkTimestampsRef.current.filter(t => now - t <= WINDOW);
        yawnTimestampsRef.current  = yawnTimestampsRef.current.filter(t => now - t <= WINDOW);
        nodTimestampsRef.current   = nodTimestampsRef.current.filter(t => now - t <= WINDOW);

        if (buffer.length > 10) {
          const windowMs = now - (buffer[0]?.timestamp ?? now);
          const EAR_THRESHOLD = mode === 'driving' ? 0.24 : 0.22;

          // PERCLOS: % of frames in window where eyes were closed
          const closedFrames = buffer.filter(f => f.ear < EAR_THRESHOLD).length;
          perclos = (closedFrames / buffer.length) * 100;

          // Blink rate: blinks in last 60s → extrapolate to per-minute
          const recentBlinks = blinkTimestampsRef.current.length;
          const effectiveWindowMin = Math.max(windowMs, 5000) / 60000;
          blinkRate = clamp(Math.round(recentBlinks / effectiveWindowMin), 0, 60);

          // Yawn count: distinct yawn events in the last 60s
          yawnCount = yawnTimestampsRef.current.length;

          // Head nod count: distinct nods in the last 60s
          nodCount = nodTimestampsRef.current.length;

          // SCORING ENGINE
          let scoreAcc = 0;
          if (perclos > 30) { scoreAcc += 40; reason = 'High eye closure duration detected.'; }
          else if (perclos > 20) { scoreAcc += 20; reason = 'Frequent eye closures detected.'; }

          if (yawnCount >= 3) { scoreAcc += 25; reason = 'Repeated yawning detected.'; }
          else if (yawnCount >= 1) { scoreAcc += 12; reason = 'Yawning detected.'; }

          if (nodCount >= 2) { scoreAcc += 20; reason = 'Repeated head nodding detected.'; }
          else if (nodCount >= 1) { scoreAcc += 10; reason = 'Head nodding detected.'; }

          if (blinkRate < 5 || blinkRate > 30) { scoreAcc += 10; reason = scoreAcc === 10 ? 'Abnormal blink rate.' : reason; }

          if (mode === 'driving') scoreAcc = Math.round(scoreAcc * 1.2);

          score = clamp(scoreAcc, 0, 100);
          if (score === 0) reason = 'Focus looks good.';
        }
      } else {
        // --- DEMO MODE INJECTION ---
        if (demoStartTimeRef.current === 0) demoStartTimeRef.current = now;
        const elapsed = (now - demoStartTimeRef.current) / 1000; // seconds
        
        // Escalate over 30 seconds
        const progress = clamp(elapsed / 30, 0, 1);
        
        score = Math.round(progress * 85);
        perclos = progress * 45;
        blinkRate = 15 - (progress * 10);
        yawnCount = progress > 0.5 ? 2 : 0;
        nodCount = progress > 0.8 ? 1 : 0;
        
        if (score > 75) reason = 'High PERCLOS and head nodding (DEMO)';
        else if (score > 50) reason = 'Yawning and prolonged blinks (DEMO)';
        else if (score > 25) reason = 'Slight increase in eye closure (DEMO)';
        else reason = 'Monitoring baseline... (DEMO)';
      }

      let level: FatigueMetrics['level'] = 'focused';
      if (score >= 76) level = 'high_risk';
      else if (score >= 51) level = 'moderate';
      else if (score >= 26) level = 'mild';

      setState(prev => ({
        ...prev,
        metrics: {
          score,
          level,
          perclos: Math.round(perclos),
          blinkRate: Math.round(blinkRate),
          yawnCount,
          headNodCount: nodCount,
          reason
        }
      }));

    }, 1000);

    return () => clearInterval(interval);
  }, [mode, isDemoMode]);

  // MediaPipe Initialization
  useEffect(() => {
    let stream: MediaStream | null = null;
    let isMounted = true;
    let animationId: number;

    async function initMediaPipe() {
      try {
        const faceMesh = new FaceMesh({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
        });

        faceMesh.setOptions({
          maxNumFaces: 1,
          refineLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });

        faceMesh.onResults(processFrame);

        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { width: 640, height: 480, facingMode: 'user' } 
        });

        if (videoRef.current && isMounted) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();

          const tick = async () => {
            if (videoRef.current && videoRef.current.readyState >= 2) {
              await faceMesh.send({ image: videoRef.current });
            }
            if (isMounted) animationId = requestAnimationFrame(tick);
          };
          tick();
          setState(prev => ({ ...prev, isReady: true }));
        }
      } catch (err) {
        console.error("Failed to initialize webcam or MediaPipe:", err);
      }
    }

    initMediaPipe();

    return () => {
      isMounted = false;
      if (animationId) cancelAnimationFrame(animationId);
      if (stream) stream.getTracks().forEach(t => t.stop());
      // Reset demo time on unmount
      demoStartTimeRef.current = 0;
    };
  }, [processFrame]);

  // Reset demo mode timer if toggled
  useEffect(() => {
    if (!isDemoMode) {
      demoStartTimeRef.current = 0;
    } else {
      demoStartTimeRef.current = Date.now();
    }
  }, [isDemoMode]);

  return { videoRef, canvasRef, state };
}
