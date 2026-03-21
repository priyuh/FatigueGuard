import { clamp, ema } from './math-utils';

// ---------------------------------------------------------------------------
// Yawn Detector — state machine with temporal constraints
// ---------------------------------------------------------------------------

export type YawnState = 'closed' | 'candidate' | 'confirmed' | 'cooldown';

export interface YawnDebugInfo {
  state: YawnState;
  duration: number;
  peak: number;
  lastConfirmedMs: number;
  confirmedCount: number;
}

export class YawnDetector {
  private state: YawnState = 'closed';
  private openStartTime = 0;
  private peakMAR = 0;
  private lastConfirmedTime = 0;
  private confirmedCount = 0;
  private justFiredEvent = false;

  private readonly OPEN_THRESHOLD: number;
  private readonly PEAK_THRESHOLD: number;
  private readonly MIN_DURATION_MS = 1400;
  private readonly COOLDOWN_MS = 8000;

  constructor(openThreshold = 0.5, peakThreshold = 0.62) {
    this.OPEN_THRESHOLD = openThreshold;
    this.PEAK_THRESHOLD = peakThreshold;
  }

  update(mar: number, now: number): boolean {
    this.justFiredEvent = false;

    switch (this.state) {
      case 'closed':
        if (mar > this.OPEN_THRESHOLD) {
          this.state = 'candidate';
          this.openStartTime = now;
          this.peakMAR = mar;
        }
        break;

      case 'candidate':
        if (mar < this.OPEN_THRESHOLD) {
          this.state = 'closed';
          this.peakMAR = 0;
        } else {
          this.peakMAR = Math.max(this.peakMAR, mar);
          const duration = now - this.openStartTime;
          if (duration >= this.MIN_DURATION_MS && this.peakMAR >= this.PEAK_THRESHOLD) {
            this.state = 'confirmed';
            this.lastConfirmedTime = now;
            this.confirmedCount++;
            this.justFiredEvent = true;
          }
        }
        break;

      case 'confirmed':
        if (mar < this.OPEN_THRESHOLD) {
          this.state = 'cooldown';
        }
        break;

      case 'cooldown':
        if (now - this.lastConfirmedTime > this.COOLDOWN_MS) {
          this.state = 'closed';
          this.peakMAR = 0;
        }
        break;
    }

    return this.justFiredEvent;
  }

  getDebugInfo(now: number): YawnDebugInfo {
    return {
      state: this.state,
      duration: this.state === 'candidate' ? now - this.openStartTime : 0,
      peak: this.peakMAR,
      lastConfirmedMs: this.lastConfirmedTime,
      confirmedCount: this.confirmedCount,
    };
  }

  reset() {
    this.state = 'closed';
    this.openStartTime = 0;
    this.peakMAR = 0;
    this.confirmedCount = 0;
    this.justFiredEvent = false;
  }
}

// ---------------------------------------------------------------------------
// Posture Analyzer — pitch/yaw based with rolling baseline
// ---------------------------------------------------------------------------

export type PostureState =
  | 'stable'
  | 'slight_droop'
  | 'sustained_droop'
  | 'nodding'
  | 'instability';

export interface PostureDebugInfo {
  state: PostureState;
  currentPitch: number;
  baselinePitch: number;
  deviation: number;
  nodCount: number;
  yaw: number;
}

export class PostureAnalyzer {
  private baselinePitch: number | null = null;
  private baselineYaw:   number | null = null;
  private smoothedPitch = 0;
  private smoothedYaw   = 0;
  private prevSmoothedPitch = 0;
  private pitchDirection: 'up' | 'down' | 'neutral' = 'neutral';
  private pendingNodDown = false;
  private nodTimestamps: number[] = [];

  private readonly BASELINE_ALPHA  = 0.003;
  private readonly SMOOTH_ALPHA    = 0.15;
  private readonly SLIGHT_DROOP    = 0.06;
  private readonly SUSTAINED_DROOP = 0.12;
  // Yaw thresholds (lateral head tilt / looking left-right)
  private readonly YAW_SLIGHT      = 0.08;
  private readonly YAW_SUSTAINED   = 0.16;

  update(pitch: number, yaw: number, now: number): PostureDebugInfo {
    if (this.baselinePitch === null) {
      this.baselinePitch = pitch;
      this.baselineYaw   = yaw;
      this.smoothedPitch = pitch;
      this.smoothedYaw   = yaw;
    }

    this.smoothedPitch = ema(this.smoothedPitch, pitch, this.SMOOTH_ALPHA);
    this.smoothedYaw   = ema(this.smoothedYaw,   yaw,   this.SMOOTH_ALPHA);

    // ── Nod detection (pitch direction reversals) ──────────────────────────
    const pitchDelta = this.smoothedPitch - this.prevSmoothedPitch;
    const newDir: 'up' | 'down' | 'neutral' =
      pitchDelta >  0.005 ? 'down' :
      pitchDelta < -0.005 ? 'up'   :
      'neutral';

    if (this.pitchDirection === 'down' && newDir === 'up') {
      if (this.pendingNodDown) {
        this.nodTimestamps.push(now);
        this.pendingNodDown = false;
      }
    }
    if (newDir === 'down') this.pendingNodDown = true;
    if (newDir !== 'neutral') this.pitchDirection = newDir;
    this.prevSmoothedPitch = this.smoothedPitch;

    this.nodTimestamps = this.nodTimestamps.filter(t => now - t <= 60000);

    // ── Pitch deviation (forward droop) ────────────────────────────────────
    const pitchDev = this.smoothedPitch - this.baselinePitch!;

    // ── Yaw deviation (lateral tilt: left or right) ────────────────────────
    const yawDev = Math.abs(this.smoothedYaw - this.baselineYaw!);

    // Combined deviation — worst of the two axes drives the posture state
    const deviation = Math.max(pitchDev, yawDev * 0.75);

    // Slowly update baselines when posture is stable
    if (pitchDev < this.SLIGHT_DROOP) {
      this.baselinePitch = ema(this.baselinePitch!, this.smoothedPitch, this.BASELINE_ALPHA);
    }
    if (yawDev < this.YAW_SLIGHT) {
      this.baselineYaw = ema(this.baselineYaw!, this.smoothedYaw, this.BASELINE_ALPHA);
    }

    const nodCount = this.nodTimestamps.length;

    let state: PostureState = 'stable';
    if (nodCount >= 3) {
      state = 'nodding';
    } else if (pitchDev > this.SUSTAINED_DROOP || yawDev > this.YAW_SUSTAINED) {
      state = 'sustained_droop';
    } else if (pitchDev > this.SLIGHT_DROOP || yawDev > this.YAW_SLIGHT) {
      state = 'slight_droop';
    }

    return {
      state,
      currentPitch: this.smoothedPitch,
      baselinePitch: this.baselinePitch!,
      deviation,
      nodCount,
      yaw: this.smoothedYaw,
    };
  }

  getNodTimestamps() {
    return this.nodTimestamps;
  }

  reset() {
    this.baselinePitch = null;
    this.baselineYaw   = null;
    this.nodTimestamps = [];
    this.pendingNodDown = false;
    this.pitchDirection = 'neutral';
  }
}

// ---------------------------------------------------------------------------
// Signal Smoother — EAR / MAR exponential smoothing
// ---------------------------------------------------------------------------

export class SignalSmoother {
  private smoothedEAR = 0.3;
  private smoothedMAR = 0.0;
  private readonly EAR_ALPHA: number;
  private readonly MAR_ALPHA: number;

  constructor(earAlpha = 0.2, marAlpha = 0.25) {
    this.EAR_ALPHA = earAlpha;
    this.MAR_ALPHA = marAlpha;
  }

  update(rawEAR: number, rawMAR: number) {
    this.smoothedEAR = ema(this.smoothedEAR, rawEAR, this.EAR_ALPHA);
    this.smoothedMAR = ema(this.smoothedMAR, rawMAR, this.MAR_ALPHA);
    return { smoothedEAR: this.smoothedEAR, smoothedMAR: this.smoothedMAR };
  }

  getEAR() { return this.smoothedEAR; }
  getMAR() { return this.smoothedMAR; }
}
