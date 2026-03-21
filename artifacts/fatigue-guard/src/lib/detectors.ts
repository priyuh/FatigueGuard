import { ema } from './math-utils';

// ─────────────────────────────────────────────────────────────────────────────
// Yawn Detector — unchanged state machine
// ─────────────────────────────────────────────────────────────────────────────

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

// ─────────────────────────────────────────────────────────────────────────────
// Head Pose Analyzer
//
// Four independent state machines:
//   A. Posture  — pitch deviation → stable / slight_droop / sustained_droop
//   B. Turn     — yaw deviation   → forward / turned_left / turned_right / sustained_*
//   C. Tilt     — roll deviation  → neutral / tilted_left / tilted_right / sustained_*
//   D. Movement — event counters  → none / nodding / side_to_side
//
// Sign conventions (raw MediaPipe feed, front-facing non-mirrored webcam):
//   pitch  > 0 → head drooping forward (nose moves toward chin)
//   yaw    > 0 → nose right of face-centre in raw image = person turned LEFT
//   roll   > 0 → empirically maps to person tilting LEFT shoulder (eye geometry)
//
// After baseline subtraction the DEVIATION carries the same sign.
// Classifier labels use person-perspective terminology:
//   yawDev > 0  → "Turned Left"    (nose toward image-right = person's left)
//   yawDev < 0  → "Turned Right"
//   rollDev > 0 → "Tilted Left"    (empirically confirmed)
//   rollDev < 0 → "Tilted Right"
// ─────────────────────────────────────────────────────────────────────────────

export type PostureState  = 'stable' | 'slight_droop' | 'sustained_droop';

// Yaw-based (left/right head turn, not tilt)
export type TurnState =
  | 'forward'
  | 'turned_left'  | 'turned_right'
  | 'sustained_left' | 'sustained_right';

// Roll-based (head tilt toward shoulder — distinct from turn)
export type TiltState =
  | 'neutral'
  | 'tilted_left'  | 'tilted_right'
  | 'sustained_left_tilt' | 'sustained_right_tilt';

export type MovementState = 'none' | 'nodding' | 'side_to_side';

type NodFSMState = 'idle' | 'descending' | 'ascending' | 'cooldown';
type StsPhase    = 'none' | 'left_held'  | 'right_held';

export interface PostureDebugInfo {
  // States
  postureState:  PostureState;
  turnState:     TurnState;
  tiltState:     TiltState;
  movementState: MovementState;

  // Calibration
  calibrating:   boolean;
  calibProgress: number;   // 0 → 1

  // Raw (current frame, pre-smoothing)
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

  // Deviations (smoothed − baseline)
  pitchDev: number;
  yawDev:   number;
  rollDev:  number;

  // Nod / STS counters
  nodCount:     number;
  stsCount:     number;
  nodStateName: NodFSMState;
}

export class PostureAnalyzer {

  // ── Calibration ────────────────────────────────────────────────────────────
  private calibPitchBuf: number[] = [];
  private calibYawBuf:   number[] = [];
  private calibRollBuf:  number[] = [];
  private readonly CALIB_FRAMES = 90;   // ≈3 s at 30fps
  private calibrated = false;

  // Baselines (set after calibration, then slow-drift)
  private baselinePitch = 0;
  private baselineYaw   = 0;
  private baselineRoll  = 0;

  // ── Signal smoothing ───────────────────────────────────────────────────────
  private smoothedPitch = 0;
  private smoothedYaw   = 0;
  private smoothedRoll  = 0;
  private prevSmoothedPitch = 0;

  private rawPitch = 0;
  private rawYaw   = 0;
  private rawRoll  = 0;

  private readonly SMOOTH_ALPHA   = 0.15;
  private readonly BASELINE_ALPHA = 0.001;  // very slow post-calibration drift

  // ── A. Posture (pitch) ─────────────────────────────────────────────────────
  private droopStartTime: number | null = null;
  private currentPosture: PostureState = 'stable';

  private readonly SLIGHT_DROOP_THR            = 0.06;
  private readonly SUSTAINED_DROOP_THR         = 0.12;
  private readonly SLIGHT_DROOP_DURATION_MS    = 1500;
  private readonly SUSTAINED_DROOP_DURATION_MS = 4000;
  private readonly DROOP_CLEAR_THR             = 0.03;

  // ── B. Turn (yaw) ─────────────────────────────────────────────────────────
  // yawDev > 0 = person turned LEFT; yawDev < 0 = person turned RIGHT
  private turnStartTime:   number | null = null;
  private lastTurnSide:    'left' | 'right' | null = null;
  private currentTurn: TurnState = 'forward';

  private readonly TURN_THR           = 0.05;   // yawDev to register a turn
  private readonly TURN_SUSTAINED_THR = 0.10;   // yawDev for sustained label
  private readonly TURN_SUSTAINED_MS  = 2500;
  private readonly TURN_GRACE_MS      = 200;
  private readonly TURN_CLEAR_THR     = 0.025;

  // ── C. Tilt (roll) ────────────────────────────────────────────────────────
  // rollDev > 0 = tilted RIGHT shoulder; rollDev < 0 = tilted LEFT shoulder
  private tiltStartTime:   number | null = null;
  private lastTiltDir:     'left' | 'right' | null = null;
  private currentTilt: TiltState = 'neutral';

  private readonly TILT_THR           = 0.08;   // rollDev to register a tilt
  private readonly TILT_SUSTAINED_THR = 0.16;   // rollDev for sustained label
  private readonly TILT_SUSTAINED_MS  = 2500;
  private readonly TILT_GRACE_MS      = 200;
  private readonly TILT_CLEAR_THR     = 0.035;

  // ── D-1. Nod detection (pitch) ────────────────────────────────────────────
  private nodFSM: NodFSMState = 'idle';
  private nodStartPitch  = 0;
  private nodPeakPitch   = 0;
  private nodDescentStart = 0;
  private nodAscStart    = 0;
  private nodTimestamps: number[] = [];

  private readonly NOD_MIN_VELOCITY    = 0.002;
  private readonly NOD_MIN_AMPLITUDE   = 0.050;
  private readonly NOD_MIN_RECOVERY    = 0.035;
  private readonly NOD_RECOVERY_MAX_MS = 1200;
  private readonly NOD_DESCENT_MAX_MS  = 3000;
  private readonly NOD_COOLDOWN_MS     = 2000;
  private readonly NOD_DISPLAY_MS      = 8000;
  private readonly NOD_SCORE_MS        = 60_000;

  // ── D-2. Side-to-side (yaw) ───────────────────────────────────────────────
  private stsPhase: StsPhase = 'none';
  private stsCrossings: number[] = [];
  private stsDisplayUntil = 0;

  private readonly STS_THRESHOLD  = 0.06;
  private readonly STS_WINDOW_MS  = 4000;
  private readonly STS_DISPLAY_MS = 2500;

  // ── Main update ────────────────────────────────────────────────────────────
  update(rawPitch: number, rawYaw: number, rawRoll: number, now: number): PostureDebugInfo {

    this.rawPitch = rawPitch;
    this.rawYaw   = rawYaw;
    this.rawRoll  = rawRoll;

    // ── Calibration phase ───────────────────────────────────────────────────
    if (!this.calibrated) {
      this.calibPitchBuf.push(rawPitch);
      this.calibYawBuf.push(rawYaw);
      this.calibRollBuf.push(rawRoll);

      // Initialise smoothers from first frame
      if (this.calibPitchBuf.length === 1) {
        this.smoothedPitch = rawPitch;
        this.smoothedYaw   = rawYaw;
        this.smoothedRoll  = rawRoll;
        this.prevSmoothedPitch = rawPitch;
      }

      // EMA-smooth even during calibration so later code always has values
      this.smoothedPitch = ema(this.smoothedPitch, rawPitch, this.SMOOTH_ALPHA);
      this.smoothedYaw   = ema(this.smoothedYaw,   rawYaw,   this.SMOOTH_ALPHA);
      this.smoothedRoll  = ema(this.smoothedRoll,  rawRoll,  this.SMOOTH_ALPHA);

      const calibProgress = this.calibPitchBuf.length / this.CALIB_FRAMES;

      if (this.calibPitchBuf.length >= this.CALIB_FRAMES) {
        // Compute averages to set baselines
        const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
        this.baselinePitch = avg(this.calibPitchBuf);
        this.baselineYaw   = avg(this.calibYawBuf);
        this.baselineRoll  = avg(this.calibRollBuf);
        this.calibrated    = true;
      }

      return this._snapshot(now, true, calibProgress);
    }

    // ── Per-frame update ─────────────────────────────────────────────────────
    const prevSmooth     = this.smoothedPitch;
    this.smoothedPitch   = ema(this.smoothedPitch, rawPitch, this.SMOOTH_ALPHA);
    this.smoothedYaw     = ema(this.smoothedYaw,   rawYaw,   this.SMOOTH_ALPHA);
    this.smoothedRoll    = ema(this.smoothedRoll,  rawRoll,  this.SMOOTH_ALPHA);
    const pitchDelta     = this.smoothedPitch - prevSmooth;

    const pitchDev = this.smoothedPitch - this.baselinePitch;
    const yawDev   = this.smoothedYaw   - this.baselineYaw;
    const rollDev  = this.smoothedRoll  - this.baselineRoll;

    // ── A. Posture ─────────────────────────────────────────────────────────
    this.currentPosture = this._classifyPosture(pitchDev, now);

    // ── Baseline drift — only when near neutral on each axis ───────────────
    if (pitchDev >= this.DROOP_CLEAR_THR && pitchDev < this.SLIGHT_DROOP_THR) {
      // Slight positive range — still drift but slower
      this.baselinePitch = ema(this.baselinePitch, this.smoothedPitch, this.BASELINE_ALPHA * 0.3);
    } else if (pitchDev < this.DROOP_CLEAR_THR && pitchDev > -0.08) {
      this.baselinePitch = ema(this.baselinePitch, this.smoothedPitch, this.BASELINE_ALPHA);
    }
    if (Math.abs(yawDev) < this.TURN_THR) {
      this.baselineYaw = ema(this.baselineYaw, this.smoothedYaw, this.BASELINE_ALPHA);
    }
    if (Math.abs(rollDev) < this.TILT_THR) {
      this.baselineRoll = ema(this.baselineRoll, this.smoothedRoll, this.BASELINE_ALPHA);
    }

    // ── B. Turn ────────────────────────────────────────────────────────────
    this.currentTurn = this._classifyTurn(yawDev, now);

    // ── C. Tilt ────────────────────────────────────────────────────────────
    this.currentTilt = this._classifyTilt(rollDev, now);

    // ── D. Movement ────────────────────────────────────────────────────────
    this._updateNodFSM(pitchDelta, now);
    this._updateSts(yawDev, now);

    return this._snapshot(now, false, 1);
  }

  // ── Snapshot builder ─────────────────────────────────────────────────────
  private _snapshot(now: number, calibrating: boolean, calibProgress: number): PostureDebugInfo {
    const pitchDev = this.smoothedPitch - this.baselinePitch;
    const yawDev   = this.smoothedYaw   - this.baselineYaw;
    const rollDev  = this.smoothedRoll  - this.baselineRoll;

    this.stsCrossings = this.stsCrossings.filter(t => now - t <= this.STS_WINDOW_MS);
    const stsCount    = Math.floor(this.stsCrossings.length / 2);

    const nodCountDisplay = this.nodTimestamps.filter(t => now - t <= this.NOD_DISPLAY_MS).length;
    const nodCountScore   = this.nodTimestamps.filter(t => now - t <= this.NOD_SCORE_MS).length;

    let movementState: MovementState = 'none';
    if (now < this.stsDisplayUntil) {
      movementState = 'side_to_side';
    } else if (nodCountDisplay >= 2) {
      movementState = 'nodding';
    }

    return {
      postureState:  calibrating ? 'stable'   : this.currentPosture,
      turnState:     calibrating ? 'forward'  : this.currentTurn,
      tiltState:     calibrating ? 'neutral'  : this.currentTilt,
      movementState: calibrating ? 'none'     : movementState,

      calibrating,
      calibProgress,

      rawPitch: this.rawPitch,
      rawYaw:   this.rawYaw,
      rawRoll:  this.rawRoll,

      pitch: this.smoothedPitch,
      yaw:   this.smoothedYaw,
      roll:  this.smoothedRoll,

      baselinePitch: this.baselinePitch,
      baselineYaw:   this.baselineYaw,
      baselineRoll:  this.baselineRoll,

      pitchDev,
      yawDev,
      rollDev,

      nodCount:     nodCountScore,
      stsCount,
      nodStateName: this.nodFSM,
    };
  }

  // ── A. Pitch → Posture ────────────────────────────────────────────────────
  private _classifyPosture(pitchDev: number, now: number): PostureState {
    if (pitchDev > this.SLIGHT_DROOP_THR) {
      if (this.droopStartTime === null) this.droopStartTime = now;
      const held = now - this.droopStartTime;
      if (pitchDev > this.SUSTAINED_DROOP_THR && held >= this.SUSTAINED_DROOP_DURATION_MS) {
        return 'sustained_droop';
      }
      if (held >= this.SLIGHT_DROOP_DURATION_MS) {
        return 'slight_droop';
      }
      // Still in grace period — hold previous to avoid flash
      return this.currentPosture === 'sustained_droop' ? 'slight_droop' : this.currentPosture;
    }
    if (pitchDev < this.DROOP_CLEAR_THR) {
      this.droopStartTime = null;
      return 'stable';
    }
    return this.currentPosture; // hysteresis band
  }

  // ── B. Yaw → Turn ─────────────────────────────────────────────────────────
  // yawDev > 0 = person turned LEFT (nose toward image-right in raw feed)
  // yawDev < 0 = person turned RIGHT
  private _classifyTurn(yawDev: number, now: number): TurnState {
    const absYaw = Math.abs(yawDev);
    const side: 'left' | 'right' | null =
      yawDev >  this.TURN_THR ? 'left'  :
      yawDev < -this.TURN_THR ? 'right' : null;

    if (side === null) {
      if (absYaw < this.TURN_CLEAR_THR) {
        this.turnStartTime = null;
        this.lastTurnSide  = null;
        return 'forward';
      }
      return this.currentTurn; // hysteresis
    }

    if (side !== this.lastTurnSide) {
      this.turnStartTime = now;
      this.lastTurnSide  = side;
    } else if (this.turnStartTime === null) {
      this.turnStartTime = now;
    }

    const held = now - this.turnStartTime!;

    if (absYaw > this.TURN_SUSTAINED_THR && held >= this.TURN_SUSTAINED_MS) {
      return side === 'left' ? 'sustained_left' : 'sustained_right';
    }
    if (held >= this.TURN_GRACE_MS) {
      return side === 'left' ? 'turned_left' : 'turned_right';
    }
    return this.currentTurn === 'forward' ? 'forward' : this.currentTurn;
  }

  // ── C. Roll → Tilt ────────────────────────────────────────────────────────
  // rollDev > 0 = tilted to person's LEFT shoulder (empirically confirmed)
  // rollDev < 0 = tilted to person's RIGHT shoulder
  private _classifyTilt(rollDev: number, now: number): TiltState {
    const absRoll = Math.abs(rollDev);
    const dir: 'left' | 'right' | null =
      rollDev >  this.TILT_THR ? 'left'  :
      rollDev < -this.TILT_THR ? 'right' : null;

    if (dir === null) {
      if (absRoll < this.TILT_CLEAR_THR) {
        this.tiltStartTime = null;
        this.lastTiltDir   = null;
        return 'neutral';
      }
      return this.currentTilt; // hysteresis
    }

    if (dir !== this.lastTiltDir) {
      this.tiltStartTime = now;
      this.lastTiltDir   = dir;
    } else if (this.tiltStartTime === null) {
      this.tiltStartTime = now;
    }

    const held = now - this.tiltStartTime!;

    if (absRoll > this.TILT_SUSTAINED_THR && held >= this.TILT_SUSTAINED_MS) {
      return dir === 'right' ? 'sustained_right_tilt' : 'sustained_left_tilt';
    }
    if (held >= this.TILT_GRACE_MS) {
      return dir === 'right' ? 'tilted_right' : 'tilted_left';
    }
    return this.currentTilt === 'neutral' ? 'neutral' : this.currentTilt;
  }

  // ── D-1. Nod FSM ──────────────────────────────────────────────────────────
  private _updateNodFSM(pitchDelta: number, now: number): void {
    switch (this.nodFSM) {
      case 'idle':
        if (pitchDelta > this.NOD_MIN_VELOCITY) {
          this.nodFSM        = 'descending';
          this.nodStartPitch = this.smoothedPitch;
          this.nodPeakPitch  = this.smoothedPitch;
          this.nodDescentStart = now;
        }
        break;

      case 'descending':
        if (this.smoothedPitch > this.nodPeakPitch) this.nodPeakPitch = this.smoothedPitch;
        if (now - this.nodDescentStart > this.NOD_DESCENT_MAX_MS) {
          this.nodFSM = 'idle'; break;
        }
        if (pitchDelta < -this.NOD_MIN_VELOCITY) {
          const amplitude = this.nodPeakPitch - this.nodStartPitch;
          if (amplitude >= this.NOD_MIN_AMPLITUDE) {
            this.nodFSM    = 'ascending';
            this.nodAscStart = now;
          } else {
            this.nodFSM = 'idle';
          }
        }
        break;

      case 'ascending': {
        if (now - this.nodAscStart > this.NOD_RECOVERY_MAX_MS) {
          this.nodFSM = 'idle'; break;
        }
        const recovery = this.nodPeakPitch - this.smoothedPitch;
        if (recovery >= this.NOD_MIN_RECOVERY) {
          this.nodTimestamps.push(now);
          this.nodFSM        = 'cooldown';
          this.nodDescentStart = now;
        }
        break;
      }

      case 'cooldown':
        if (now - this.nodDescentStart > this.NOD_COOLDOWN_MS) this.nodFSM = 'idle';
        break;
    }
  }

  // ── D-2. Side-to-side ─────────────────────────────────────────────────────
  private _updateSts(yawDev: number, now: number): void {
    const side: StsPhase =
      yawDev >  this.STS_THRESHOLD ? 'right_held' :
      yawDev < -this.STS_THRESHOLD ? 'left_held'  : 'none';

    if (side !== 'none' && side !== this.stsPhase && this.stsPhase !== 'none') {
      this.stsCrossings.push(now);
      this.stsCrossings = this.stsCrossings.filter(t => now - t <= this.STS_WINDOW_MS);
      if (this.stsCrossings.length >= 2) {
        this.stsDisplayUntil = now + this.STS_DISPLAY_MS;
      }
    }
    if (side !== 'none') this.stsPhase = side;
  }

  reset() {
    this.calibPitchBuf = [];
    this.calibYawBuf   = [];
    this.calibRollBuf  = [];
    this.calibrated    = false;
    this.baselinePitch = 0;
    this.baselineYaw   = 0;
    this.baselineRoll  = 0;
    this.smoothedPitch = 0;
    this.smoothedYaw   = 0;
    this.smoothedRoll  = 0;
    this.prevSmoothedPitch = 0;
    this.droopStartTime    = null;
    this.currentPosture    = 'stable';
    this.turnStartTime     = null;
    this.lastTurnSide      = null;
    this.currentTurn       = 'forward';
    this.tiltStartTime     = null;
    this.lastTiltDir       = null;
    this.currentTilt       = 'neutral';
    this.nodFSM            = 'idle';
    this.nodTimestamps     = [];
    this.stsCrossings      = [];
    this.stsDisplayUntil   = 0;
    this.stsPhase          = 'none';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Signal Smoother — EAR / MAR (unchanged)
// ─────────────────────────────────────────────────────────────────────────────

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
