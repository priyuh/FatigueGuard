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
  // ── Fatigue conclusion — updated every SCORE_INTERVAL (15 s) ──────────────
  score:  number;
  level:  'focused' | 'mild' | 'moderate' | 'high_risk';
  reason: string;
  trend:  'rising' | 'stable' | 'falling';

  // ── Rolling 60-second aggregates — updated every 1 s for display ──────────
  blinkRate:   number;
  perclos:     number;          // % of 60s frames where EAR < threshold
  yawnCount:   number;          // confirmed yawns in last 60 s
  headNodCount: number;         // kept for backend schema compat

  pctDownward: number;          // % of last 60s snapshots with forward droop
  pctTilted:   number;          // % of last 60s snapshots with active tilt
  pctNodding:  number;          // % of last 60s snapshots with nodding active

  // ── Raw live states — kept for reminder-manager + debug panel ─────────────
  postureState:  PostureState;
  turnState:     TurnState;
  tiltState:     TiltState;
  movementState: MovementState;
  postureDeviation: number;
  headPitch: number;
  headYaw:   number;
  headRoll:  number;
  calibrating: boolean;

  // ── Low-level debug data ──────────────────────────────────────────────────
  debug: {
    yawnState:    string;
    yawnDuration: number;
    yawnPeak:     number;
    smoothedEAR:  number;
    smoothedMAR:  number;
    rawPitch: number;
    rawYaw:   number;
    rawRoll:  number;
    pitch:    number;
    yaw:      number;
    roll:     number;
    baselinePitch: number;
    baselineYaw:   number;
    baselineRoll:  number;
    pitchDev: number;
    yawDev:   number;
    rollDev:  number;
    nodCount:     number;
    nodStateName: string;
    stsCount:     number;
  };
}

export interface EngineState {
  isReady:      boolean;
  faceDetected: boolean;
  isTabVisible: boolean;
  metrics:      FatigueMetrics;
}

const LEFT_EYE  = [362, 385, 387, 263, 373, 380];
const RIGHT_EYE = [33,  160, 158, 133, 153, 144];
const MOUTH     = [13,  14,  308, 78];

// How often to re-evaluate the fatigue score (ms)
const SCORE_INTERVAL = 15_000;

function defaultMetrics(): FatigueMetrics {
  return {
    score: 0, level: 'focused', reason: 'Monitoring baseline...', trend: 'stable',
    blinkRate: 0, perclos: 0, yawnCount: 0, headNodCount: 0,
    pctDownward: 0, pctTilted: 0, pctNodding: 0,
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

type PostureHistoryEntry = {
  timestamp:     number;
  postureState:  PostureState;
  tiltState:     TiltState;
  movementState: MovementState;
};

type StoredScore = {
  score:  number;
  level:  FatigueMetrics['level'];
  reason: string;
  trend:  FatigueMetrics['trend'];
};

export function useFatigueEngine(mode: OperatingMode, isDemoMode: boolean) {
  const videoRef  = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [state, setState] = useState<EngineState>({
    isReady: false, faceDetected: false,
    isTabVisible: !document.hidden,
    metrics: defaultMetrics(),
  });

  // ── Eye / yawn signal buffers (rolling 60 s) ──────────────────────────────
  const bufferRef          = useRef<{ timestamp: number; ear: number }[]>([]);
  const blinkTimestampsRef = useRef<number[]>([]);
  const yawnTimestampsRef  = useRef<number[]>([]);
  const isEyeClosedRef     = useRef(false);

  // ── Rolling 1-second posture snapshots (60 s window) ─────────────────────
  const postureHistoryRef = useRef<PostureHistoryEntry[]>([]);

  // ── Periodic score evaluation ─────────────────────────────────────────────
  const lastScoreEvalRef  = useRef(0);
  const prevScoreRef      = useRef(0);
  const storedScoreRef    = useRef<StoredScore>({
    score: 0, level: 'focused',
    reason: 'Monitoring baseline...', trend: 'stable',
  });

  // ── Stable detector instances ─────────────────────────────────────────────
  const yawnDet    = useRef(new YawnDetector());
  const postureDet = useRef(new PostureAnalyzer());
  const smoother   = useRef(new SignalSmoother());

  // Posture snapshot — written every frame at rAF rate, read every 1 s
  const postureSnap = useRef<PostureDebugInfo>({ ...DEFAULT_POSTURE_SNAP });

  // Demo
  const demoStartRef = useRef(0);

  // ── Shared reset helper ───────────────────────────────────────────────────
  function resetBuffers() {
    bufferRef.current          = [];
    blinkTimestampsRef.current = [];
    yawnTimestampsRef.current  = [];
    postureHistoryRef.current  = [];
    lastScoreEvalRef.current   = 0;
    prevScoreRef.current       = 0;
    storedScoreRef.current     = { score: 0, level: 'focused', reason: 'Monitoring baseline...', trend: 'stable' };
    yawnDet.current.reset();
    postureDet.current.reset();
    postureSnap.current = { ...DEFAULT_POSTURE_SNAP };
  }

  // ── Tab visibility ────────────────────────────────────────────────────────
  useEffect(() => {
    function onVisibility() {
      const visible = !document.hidden;
      setState(prev => ({ ...prev, isTabVisible: visible }));
      if (visible) resetBuffers();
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
      while (bufferRef.current[0] && now - bufferRef.current[0].timestamp > 60_000) {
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

        const level: FatigueMetrics['level'] = score >= 76 ? 'high_risk' : score >= 51 ? 'moderate' :
                      score >= 26 ? 'mild' : 'focused';

        const trend: FatigueMetrics['trend'] = progress < 0.95 ? 'rising' : 'stable';

        let reason = 'Monitoring baseline... (DEMO)';
        if (score >= 76)  reason = 'Repeated nodding and extended eye closure over the last minute (DEMO)';
        else if (score >= 51) reason = 'Sustained eye closure and frequent head droop detected (DEMO)';
        else if (score >= 26) reason = 'Occasional forward head droop in the last 60 seconds (DEMO)';

        const pctDownward = progress > 0.35 ? Math.round(Math.min(progress * 80, 75)) : 0;
        const pctNodding  = progress > 0.65 ? Math.round((progress - 0.65) * 80) : 0;
        const pctTilted   = progress > 0.6  ? Math.round((progress - 0.6) * 60) : 0;

        setState(prev => ({
          ...prev,
          faceDetected: true,
          metrics: {
            score, level, reason, trend,
            postureState, turnState, tiltState, movementState,
            perclos: Math.round(Math.pow(progress, 0.75) * 55),
            blinkRate: Math.round(15 - progress * 11),
            yawnCount, headNodCount: nodCount,
            pctDownward, pctTilted, pctNodding,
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

      const WINDOW = 60_000;
      blinkTimestampsRef.current = blinkTimestampsRef.current.filter(t => now - t <= WINDOW);
      yawnTimestampsRef.current  = yawnTimestampsRef.current.filter(t => now - t <= WINDOW);

      const buffer = bufferRef.current;
      if (buffer.length < 10) return;

      const cfg = getModeConfig(mode);
      const windowMs = now - buffer[0].timestamp;

      // ── Eye metrics ────────────────────────────────────────────────────────
      const closedFrames = buffer.filter(f => f.ear < cfg.earThreshold).length;
      const perclos      = (closedFrames / buffer.length) * 100;

      const effectiveWindowMin = Math.max(windowMs, 5000) / 60_000;
      const blinkRate = clamp(
        Math.round(blinkTimestampsRef.current.length / effectiveWindowMin), 0, 60
      );

      const yawnCount = yawnTimestampsRef.current.length;

      // ── Posture snapshot (live, for debug panel and reminder-manager) ───────
      const ps = postureSnap.current;

      // ── Rolling posture history (1-second bucket) ──────────────────────────
      if (!ps.calibrating) {
        postureHistoryRef.current.push({
          timestamp:     now,
          postureState:  ps.postureState,
          tiltState:     ps.tiltState,
          movementState: ps.movementState,
        });
      }
      while (postureHistoryRef.current[0] && now - postureHistoryRef.current[0].timestamp > WINDOW) {
        postureHistoryRef.current.shift();
      }

      const hist    = postureHistoryRef.current;
      const histLen = hist.length;

      // Need at least 5 seconds of posture data for aggregates to be meaningful
      const pctDownward = histLen >= 5
        ? (hist.filter(s => s.postureState !== 'stable').length / histLen) * 100
        : 0;
      const pctSustainedDroop = histLen >= 5
        ? (hist.filter(s => s.postureState === 'sustained_droop').length / histLen) * 100
        : 0;
      const pctTilted = histLen >= 5
        ? (hist.filter(s => s.tiltState !== 'neutral').length / histLen) * 100
        : 0;
      const pctNodding = histLen >= 5
        ? (hist.filter(s => s.movementState === 'nodding').length / histLen) * 100
        : 0;

      // ── Periodic score evaluation (every SCORE_INTERVAL) ──────────────────
      const shouldEval = !ps.calibrating && (
        lastScoreEvalRef.current === 0 ||
        (now - lastScoreEvalRef.current) >= SCORE_INTERVAL
      );

      if (shouldEval) {
        lastScoreEvalRef.current = now;

        let scoreAcc = 0;
        let reason   = cfg.reasons.ok;

        // 1. Eye closure — up to 40 pts
        if (perclos > cfg.perclosHigh) {
          scoreAcc += 40; reason = cfg.reasons.perclosHigh;
        } else if (perclos > cfg.perclosWarn) {
          scoreAcc += 20; reason = cfg.reasons.perclosWarn;
        }

        // 2. Confirmed yawns — up to 25 pts
        if (yawnCount >= cfg.yawnHigh) {
          scoreAcc += 25;
          if (scoreAcc <= 25) reason = cfg.reasons.yawnHigh;
        } else if (yawnCount >= cfg.yawnWarn) {
          scoreAcc += 12;
          if (scoreAcc <= 12) reason = cfg.reasons.yawnWarn;
        }

        // 3. Posture pattern (rolling) — up to 15 pts
        //    Uses % of last 60s, NOT instantaneous state
        if (pctSustainedDroop > 40) {
          scoreAcc += 15;
          if (scoreAcc <= 15) reason = `Head drooping for much of the last minute — posture fatigue rising.`;
        } else if (pctDownward > 50) {
          scoreAcc += 10;
          if (scoreAcc <= 10) reason = `Frequent forward head posture in the last 60 seconds.`;
        } else if (pctDownward > 25) {
          scoreAcc += 5;
          if (scoreAcc <= 5) reason = `Occasional head droop noted — monitor posture.`;
        }

        // 4. Nodding pattern (rolling) — up to 20 pts
        if (pctNodding > 30) {
          scoreAcc += 20;
          if (scoreAcc <= 20) reason = cfg.reasons.nod;
        } else if (pctNodding > 10) {
          scoreAcc += 10;
          if (scoreAcc <= 10) reason = cfg.reasons.nod;
        }

        // 5. Tilt pattern (rolling) — up to 8 pts (minor contributor)
        if (pctTilted > 50) {
          scoreAcc += 8;
        } else if (pctTilted > 25) {
          scoreAcc += 4;
        }

        // 6. Blink rate anomaly — up to 10 pts
        if (blinkRate > 0 && (blinkRate < 5 || blinkRate > 30)) {
          scoreAcc += 10;
          if (scoreAcc <= 10) reason = cfg.reasons.blinkAbnormal;
        }

        scoreAcc = Math.round(scoreAcc * cfg.scoreMultiplier);
        const newScore = clamp(scoreAcc, 0, 100);
        if (newScore === 0) reason = cfg.reasons.ok;

        const newLevel: FatigueMetrics['level'] =
          newScore >= 76 ? 'high_risk' :
          newScore >= 51 ? 'moderate'  :
          newScore >= 26 ? 'mild'      : 'focused';

        const prev = prevScoreRef.current;
        const trend: FatigueMetrics['trend'] =
          newScore > prev + 5 ? 'rising'  :
          newScore < prev - 5 ? 'falling' : 'stable';
        prevScoreRef.current = newScore;

        storedScoreRef.current = { score: newScore, level: newLevel, reason, trend };
      }

      const { score, level, reason, trend } = storedScoreRef.current;

      const yawnDebug = yawnDet.current.getDebugInfo(now);

      setState(prev => ({
        ...prev,
        metrics: {
          score, level, reason, trend,
          perclos: Math.round(perclos), blinkRate,
          yawnCount, headNodCount: ps.nodCount,
          pctDownward: Math.round(pctDownward),
          pctTilted:   Math.round(pctTilted),
          pctNodding:  Math.round(pctNodding),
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
      resetBuffers();
    }
  }, [isDemoMode]);

  const recalibrate = useCallback(() => {
    postureDet.current.recalibrate();
    // Also clear posture history so rolling aggregates start fresh
    postureHistoryRef.current = [];
  }, []);

  return { videoRef, canvasRef, state, recalibrate };
}
