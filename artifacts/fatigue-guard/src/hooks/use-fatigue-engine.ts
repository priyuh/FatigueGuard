import { useEffect, useRef, useState, useCallback } from 'react';
import { FaceMesh, Results } from '@mediapipe/face_mesh';
import { getEAR, getMAR, getHeadPose, clamp } from '@/lib/math-utils';
import {
  YawnDetector, PostureAnalyzer, PostureDebugInfo, SignalSmoother,
  PostureState, TurnState, TiltState, MovementState,
} from '@/lib/detectors';
import { OperatingMode, getModeConfig } from '@/lib/mode-config';
import { monitoringController } from '@/lib/monitoring-controller';

export type { OperatingMode, PostureState, TurnState, TiltState, MovementState };

export interface FatigueMetrics {
  score: number;
  level: 'focused' | 'mild' | 'moderate' | 'high_risk';
  blinkRate: number;
  perclos: number;
  yawnCount: number;
  headNodCount: number;
  reason: string;
  // ── Head analysis — four independent states ─────────────────────────────
  postureState:  PostureState;   // pitch  → stable / slight_droop / sustained_droop
  turnState:     TurnState;      // yaw    → forward / turned_left / turned_right / sustained_*
  tiltState:     TiltState;      // roll   → neutral / tilted_left / tilted_right / sustained_*
  movementState: MovementState;  // event  → none / nodding / side_to_side
  postureDeviation: number;
  headPitch: number;
  headYaw:   number;
  headRoll:  number;
  calibrating: boolean;
  debug: {
    yawnState: string;
    yawnDuration: number;
    yawnPeak: number;
    smoothedEAR: number;
    smoothedMAR: number;
    // Raw
    rawPitch: number;
    rawYaw:   number;
    rawRoll:  number;
    // Smoothed
    pitch: number;
    yaw:   number;
    roll:  number;
    // Baselines
    baselinePitch: number;
    baselineYaw:   number;
    baselineRoll:  number;
    // Deviations
    pitchDev: number;
    yawDev:   number;
    rollDev:  number;
    // Nod / STS
    nodCount:     number;
    nodStateName: string;
    stsCount:     number;
  };
}

export interface EngineState {
  isReady: boolean;
  faceDetected: boolean;
  isTabVisible: boolean;
  metrics: FatigueMetrics;
}

const LEFT_EYE  = [362, 385, 387, 263, 373, 380];
const RIGHT_EYE = [33,  160, 158, 133, 153, 144];
const MOUTH     = [13,  14,  308, 78];

function defaultMetrics(): FatigueMetrics {
  return {
    score: 0, level: 'focused', blinkRate: 0, perclos: 0,
    yawnCount: 0, headNodCount: 0, reason: 'Monitoring baseline...',
    postureState: 'stable', turnState: 'forward', tiltState: 'neutral',
    movementState: 'none', postureDeviation: 0,
    headPitch: 0, headYaw: 0, headRoll: 0, calibrating: true,
    debug: {
      yawnState: 'closed', yawnDuration: 0, yawnPeak: 0,
      smoothedEAR: 0.3, smoothedMAR: 0,
      rawPitch: 0, rawYaw: 0, rawRoll: 0,
      pitch: 0, yaw: 0, roll: 0,
      baselinePitch: 0, baselineYaw: 0, baselineRoll: 0,
      pitchDev: 0, yawDev: 0, rollDev: 0,
      nodCount: 0, nodStateName: 'idle', stsCount: 0,
    },
  };
}

const DEFAULT_POSTURE_SNAP: PostureDebugInfo = {
  postureState: 'stable', turnState: 'forward', tiltState: 'neutral',
  movementState: 'none', calibrating: true, calibProgress: 0,
  rawPitch: 0, rawYaw: 0, rawRoll: 0,
  pitch: 0, yaw: 0, roll: 0,
  baselinePitch: 0, baselineYaw: 0, baselineRoll: 0,
  pitchDev: 0, yawDev: 0, rollDev: 0,
  nodCount: 0, stsCount: 0, nodStateName: 'idle',
};

export function useFatigueEngine(mode: OperatingMode, isDemoMode: boolean) {
  const videoRef  = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [state, setState] = useState<EngineState>({
    isReady: false, faceDetected: false,
    isTabVisible: !document.hidden,
    metrics: defaultMetrics(),
  });

  // Signal buffers (rolling 60 s)
  const bufferRef          = useRef<{ timestamp: number; ear: number }[]>([]);
  const blinkTimestampsRef = useRef<number[]>([]);
  const yawnTimestampsRef  = useRef<number[]>([]);
  const isEyeClosedRef     = useRef(false);

  // Stable detector instances
  const yawnDet    = useRef(new YawnDetector());
  const postureDet = useRef(new PostureAnalyzer());
  const smoother   = useRef(new SignalSmoother());

  // Posture snapshot — written every frame at rAF rate, read every 1 s
  const postureSnap = useRef<PostureDebugInfo>({ ...DEFAULT_POSTURE_SNAP });

  // Demo
  const demoStartRef = useRef(0);

  // ── Tab visibility ────────────────────────────────────────────────────────
  useEffect(() => {
    function onVisibility() {
      const visible = !document.hidden;
      setState(prev => ({ ...prev, isTabVisible: visible }));
      if (visible) {
        bufferRef.current          = [];
        blinkTimestampsRef.current = [];
        yawnTimestampsRef.current  = [];
        yawnDet.current.reset();
        postureDet.current.reset();
        postureSnap.current = { ...DEFAULT_POSTURE_SNAP };
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // ── Per-frame MediaPipe callback ──────────────────────────────────────────
  const processFrame = useCallback((results: Results) => {
    if (document.hidden) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(results.image, 0, 0, canvas.width, canvas.height);

    const now = Date.now();

    if (results.multiFaceLandmarks?.length > 0) {
      const lm = results.multiFaceLandmarks[0];

      // Landmark overlay
      ctx.fillStyle = '#06b6d4';
      LEFT_EYE.concat(RIGHT_EYE).forEach(i => {
        ctx.beginPath();
        ctx.arc(lm[i].x * canvas.width, lm[i].y * canvas.height, 1.5, 0, 2 * Math.PI);
        ctx.fill();
      });
      ctx.fillStyle = '#fbbf24';
      MOUTH.forEach(i => {
        ctx.beginPath();
        ctx.arc(lm[i].x * canvas.width, lm[i].y * canvas.height, 2, 0, 2 * Math.PI);
        ctx.fill();
      });

      const cfg    = getModeConfig(mode);
      const rawEAR = (getEAR(lm, LEFT_EYE) + getEAR(lm, RIGHT_EYE)) / 2;
      const rawMAR = getMAR(lm, MOUTH);
      const { pitch, yaw, roll } = getHeadPose(lm);

      const { smoothedEAR, smoothedMAR } = smoother.current.update(rawEAR, rawMAR);

      // Rolling EAR buffer
      bufferRef.current.push({ timestamp: now, ear: smoothedEAR });
      while (bufferRef.current[0] && now - bufferRef.current[0].timestamp > 60000) {
        bufferRef.current.shift();
      }

      // Blink detection
      if (smoothedEAR < cfg.earThreshold) {
        if (!isEyeClosedRef.current) {
          isEyeClosedRef.current = true;
          blinkTimestampsRef.current.push(now);
        }
      } else {
        isEyeClosedRef.current = false;
      }

      // Yawn state machine
      const yawnFired = yawnDet.current.update(smoothedMAR, now);
      if (yawnFired) yawnTimestampsRef.current.push(now);

      // Head analysis (runs every frame for smooth temporal detection)
      postureSnap.current = postureDet.current.update(pitch, yaw, roll, now);

      setState(prev => ({ ...prev, faceDetected: true }));
    } else {
      setState(prev => ({ ...prev, faceDetected: false }));
    }

    ctx.restore();
  }, [mode]);

  // ── 1 Hz metrics loop ─────────────────────────────────────────────────────
  useEffect(() => {
    const iv = setInterval(() => {
      const now = Date.now();

      // ── Demo mode ──────────────────────────────────────────────────────────
      if (isDemoMode) {
        if (demoStartRef.current === 0) demoStartRef.current = now;
        const progress = clamp((now - demoStartRef.current) / 1000 / 50, 0, 1);
        const score    = Math.round(Math.pow(progress, 0.75) * 100);
        const yawnCount = progress > 0.35 ? Math.floor(progress * 6) : 0;
        const nodCount  = progress > 0.65 ? 2 : 0;
        const demoYaw   = progress > 0.4 ? (progress - 0.4) * 0.25 : 0;

        const postureState: PostureState =
          progress > 0.65 ? 'sustained_droop' :
          progress > 0.35 ? 'slight_droop' : 'stable';

        const turnState: TurnState =
          progress > 0.7 ? 'sustained_right' :
          progress > 0.5 ? 'turned_right' : 'forward';

        const tiltState: TiltState =
          progress > 0.8 ? 'sustained_right_tilt' :
          progress > 0.6 ? 'tilted_right' : 'neutral';

        const movementState: MovementState =
          nodCount >= 2 ? 'nodding' :
          progress > 0.55 && progress < 0.65 ? 'side_to_side' : 'none';

        const level = score >= 76 ? 'high_risk' : score >= 51 ? 'moderate' :
                      score >= 26 ? 'mild' : 'focused';
        let reason = 'Monitoring baseline... (DEMO)';
        if (score >= 76)  reason = 'Repeated head nodding and sustained droop detected (DEMO)';
        else if (score >= 51) reason = 'Sustained eye closure and head tilt observed (DEMO)';
        else if (score >= 26) reason = 'Slight forward head droop detected (DEMO)';

        setState(prev => ({
          ...prev,
          faceDetected: true,
          metrics: {
            score, level, reason,
            postureState, turnState, tiltState, movementState,
            perclos: Math.round(Math.pow(progress, 0.75) * 55),
            blinkRate: Math.round(15 - progress * 11),
            yawnCount, headNodCount: nodCount,
            postureDeviation: progress * 0.2,
            headPitch: 0.4 + progress * 0.15,
            headYaw: demoYaw, headRoll: 0,
            calibrating: false,
            debug: {
              yawnState: yawnCount > 0 ? 'confirmed' : 'closed',
              yawnDuration: 0, yawnPeak: yawnCount > 0 ? 0.72 : 0,
              smoothedEAR: 0.3 - Math.pow(progress, 0.75) * 0.13,
              smoothedMAR: yawnCount > 0 ? 0.55 : 0,
              rawPitch: 0, rawYaw: 0, rawRoll: 0,
              pitch: 0.4 + progress * 0.15, yaw: demoYaw, roll: 0,
              baselinePitch: 0.4, baselineYaw: 0, baselineRoll: 0,
              pitchDev: progress * 0.18, yawDev: demoYaw, rollDev: 0,
              nodCount, nodStateName: nodCount >= 2 ? 'cooldown' : 'idle',
              stsCount: progress > 0.55 && progress < 0.65 ? 1 : 0,
            },
          },
        }));
        return;
      }

      // ── Real mode ──────────────────────────────────────────────────────────
      if (document.hidden) return;

      const WINDOW = 60000;
      blinkTimestampsRef.current = blinkTimestampsRef.current.filter(t => now - t <= WINDOW);
      yawnTimestampsRef.current  = yawnTimestampsRef.current.filter(t => now - t <= WINDOW);

      const buffer = bufferRef.current;
      if (buffer.length < 10) return;

      const cfg = getModeConfig(mode);
      const windowMs = now - buffer[0].timestamp;

      // PERCLOS
      const closedFrames = buffer.filter(f => f.ear < cfg.earThreshold).length;
      const perclos = (closedFrames / buffer.length) * 100;

      // Blink rate
      const effectiveWindowMin = Math.max(windowMs, 5000) / 60000;
      const blinkRate = clamp(
        Math.round(blinkTimestampsRef.current.length / effectiveWindowMin), 0, 60
      );

      const yawnCount = yawnTimestampsRef.current.length;

      // Posture (from per-frame snapshot)
      const ps = postureSnap.current;

      // Scoring
      let scoreAcc = 0;
      let reason = cfg.reasons.ok;

      if (perclos > cfg.perclosHigh) {
        scoreAcc += 40; reason = cfg.reasons.perclosHigh;
      } else if (perclos > cfg.perclosWarn) {
        scoreAcc += 20; reason = cfg.reasons.perclosWarn;
      }
      if (yawnCount >= cfg.yawnHigh) {
        scoreAcc += 25; reason = cfg.reasons.yawnHigh;
      } else if (yawnCount >= cfg.yawnWarn) {
        scoreAcc += 12; reason = cfg.reasons.yawnWarn;
      }
      // Posture contributes based on severity
      if (ps.postureState === 'sustained_droop') {
        scoreAcc += 15; reason = cfg.reasons.droopSustained;
      } else if (ps.postureState === 'slight_droop') {
        scoreAcc += 5; if (scoreAcc === 5) reason = cfg.reasons.droopSlight;
      }
      // Nodding
      if (ps.movementState === 'nodding') {
        scoreAcc += 20; reason = cfg.reasons.nod;
      }
      // Sustained tilt also contributes slightly
      if (ps.tiltState === 'sustained_left_tilt' || ps.tiltState === 'sustained_right_tilt') {
        scoreAcc += 5;
      }
      if (blinkRate > 0 && (blinkRate < 5 || blinkRate > 30)) {
        scoreAcc += 10; if (scoreAcc === 10) reason = cfg.reasons.blinkAbnormal;
      }

      scoreAcc = Math.round(scoreAcc * cfg.scoreMultiplier);
      const score = clamp(scoreAcc, 0, 100);
      if (score === 0) reason = cfg.reasons.ok;

      const level = score >= 76 ? 'high_risk' : score >= 51 ? 'moderate' :
                    score >= 26 ? 'mild' : 'focused';

      const yawnDebug = yawnDet.current.getDebugInfo(now);

      setState(prev => ({
        ...prev,
        metrics: {
          score, level,
          perclos: Math.round(perclos), blinkRate,
          yawnCount, headNodCount: ps.nodCount, reason,
          postureState:   ps.postureState,
          turnState:      ps.turnState,
          tiltState:      ps.tiltState,
          movementState:  ps.movementState,
          postureDeviation: Math.abs(ps.pitchDev),
          headPitch: ps.pitch,
          headYaw:   ps.yaw,
          headRoll:  ps.roll,
          calibrating: ps.calibrating,
          debug: {
            yawnState:    yawnDebug.state,
            yawnDuration: yawnDebug.duration,
            yawnPeak:     yawnDebug.peak,
            smoothedEAR:  smoother.current.getEAR(),
            smoothedMAR:  smoother.current.getMAR(),
            rawPitch: ps.rawPitch,
            rawYaw:   ps.rawYaw,
            rawRoll:  ps.rawRoll,
            pitch:    ps.pitch,
            yaw:      ps.yaw,
            roll:     ps.roll,
            baselinePitch: ps.baselinePitch,
            baselineYaw:   ps.baselineYaw,
            baselineRoll:  ps.baselineRoll,
            pitchDev:      ps.pitchDev,
            yawDev:        ps.yawDev,
            rollDev:       ps.rollDev,
            nodCount:      ps.nodCount,
            nodStateName:  ps.nodStateName,
            stsCount:      ps.stsCount,
          },
        },
      }));
    }, 1000);

    return () => clearInterval(iv);
  }, [mode, isDemoMode]);

  // ── MediaPipe init ────────────────────────────────────────────────────────
  useEffect(() => {
    let stream: MediaStream | null = null;
    let isMounted = true;
    let animId: number;

    async function init() {
      try {
        const faceMesh = new FaceMesh({
          locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${f}`,
        });
        faceMesh.setOptions({
          maxNumFaces: 1, refineLandmarks: true,
          minDetectionConfidence: 0.5, minTrackingConfidence: 0.5,
        });
        faceMesh.onResults(processFrame);

        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480, facingMode: 'user' },
        });

        if (videoRef.current && isMounted) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();

          const tick = async () => {
            if (!document.hidden && videoRef.current?.readyState >= 2) {
              await faceMesh.send({ image: videoRef.current });
            }
            if (isMounted) animId = requestAnimationFrame(tick);
          };
          tick();
          setState(prev => ({ ...prev, isReady: true }));
        }
      } catch (err) {
        console.error('MediaPipe / webcam init failed:', err);
      }
    }

    init();
    return () => {
      isMounted = false;
      if (animId) cancelAnimationFrame(animId);
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [processFrame]);

  // Demo timer reset
  useEffect(() => {
    demoStartRef.current = isDemoMode ? Date.now() : 0;
    if (isDemoMode) {
      postureSnap.current = { ...DEFAULT_POSTURE_SNAP };
    }
  }, [isDemoMode]);

  return { videoRef, canvasRef, state };
}
