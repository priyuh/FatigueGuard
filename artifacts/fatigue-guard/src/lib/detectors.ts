import { ema } from './math-utils';

// ---------------------------------------------------------------------------
// Yawn Detector — state machine with temporal constraints (unchanged)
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
// Head Analyzer — three separate, independent state machines
//
// Coordinate conventions (raw webcam, non-mirrored MediaPipe feed):
//   pitch: increases as head droops forward / chin lowers
//   yaw:   negative = person's own LEFT turn, positive = person's own RIGHT turn
//          (because when turning left, nose moves to camera-right = higher x)
//
// Wait — actually:
//   leftCheek [234] = image left (lower x) in non-mirrored frame
//   rightCheek [454] = image right (higher x)
//   yaw = (rightHalf - leftHalf) / faceWidth
//   turning person-LEFT → nose moves to image-right → leftHalf↑ rightHalf↓ → yaw↓ (negative)
//   turning person-RIGHT → nose moves to image-left → leftHalf↓ rightHalf↑ → yaw↑ (positive)
//   So: yawOffset < 0 = turned LEFT, yawOffset > 0 = turned RIGHT
// ---------------------------------------------------------------------------

export type PostureState  = 'stable' | 'slight_droop' | 'sustained_droop';
export type LateralState  = 'centered' | 'turned_left' | 'turned_right' | 'sustained_left' | 'sustained_right';
export type MovementState = 'none' | 'nodding' | 'side_to_side';

type NodState = 'idle' | 'descending' | 'ascending' | 'cooldown';
type StsPhase = 'none' | 'left_held' | 'right_held';

export interface PostureDebugInfo {
  postureState: PostureState;
  lateralState: LateralState;
  movementState: MovementState;
  pitch: number;
  yaw: number;
  baselinePitch: number;
  baselineYaw: number;
  pitchDev: number;
  yawDev: number;
  nodCount: number;
  stsCount: number;
  nodStateName: NodState;
}

export class PostureAnalyzer {
  // ── Signal smoothing ──────────────────────────────────────────────────────
  private smoothedPitch = 0;
  private smoothedYaw   = 0;
  private prevSmoothedPitch = 0;

  private readonly SMOOTH_ALPHA   = 0.15;
  private readonly BASELINE_ALPHA = 0.002;

  // ── Baseline calibration ──────────────────────────────────────────────────
  private baselinePitch: number | null = null;
  private baselineYaw:   number | null = null;

  // ── A. Pitch droop state machine ──────────────────────────────────────────
  // Requires sustained deviation before transitioning; hysteresis prevents flicker.
  private droopStartTime: number | null = null;
  private currentPosture: PostureState = 'stable';

  private readonly SLIGHT_DROOP_THR            = 0.06;
  private readonly SUSTAINED_DROOP_THR         = 0.12;
  private readonly SLIGHT_DROOP_DURATION_MS    = 1500; // 1.5 s → slight_droop
  private readonly SUSTAINED_DROOP_DURATION_MS = 4000; // 4 s → sustained_droop
  // Hysteresis: must fall below this to clear droop (avoids flickering at edge)
  private readonly DROOP_CLEAR_THR = 0.03;

  // ── B. Nod detector ───────────────────────────────────────────────────────
  // A real nod = pitch INCREASES (head forward/down) then quickly DECREASES back up.
  // Key fix vs old code: three gates —
  //   1. Minimum descent amplitude (filters micro-movements)
  //   2. Minimum recovery velocity (head must come back up quickly)
  //   3. Short recovery time window (distinguishes nod from deliberate head-raise after droop)
  private nodState: NodState = 'idle';
  private nodStartPitch  = 0;
  private nodPeakPitch   = 0;
  private nodStateStart  = 0;   // when descending started
  private nodAscStart    = 0;   // when ascending started (separate timer)
  private nodTimestamps: number[] = [];

  // Descent thresholds
  private readonly NOD_MIN_VELOCITY    = 0.002;  // pitch delta/frame to start tracking
  private readonly NOD_MIN_AMPLITUDE   = 0.050;  // total downward travel required
  // Ascent thresholds (key fixes)
  private readonly NOD_MIN_RECOVERY    = 0.035;  // upward recovery from peak
  private readonly NOD_RECOVERY_MAX_MS = 1200;   // recovery must complete within 1.2 s ← new gate
  private readonly NOD_DESCENT_MAX_MS  = 3000;   // total descent phase timeout
  private readonly NOD_COOLDOWN_MS     = 2000;
  // Display window: show 'nodding' only while nods are recent
  private readonly NOD_DISPLAY_MS  = 8000;   // show 'nodding' for 8 s after last nod ← was 60 s
  private readonly NOD_SCORE_MS    = 60_000; // fatigue scoring uses 60 s window

  // ── C. Lateral (yaw) state machine ───────────────────────────────────────
  private latStartTime: number | null = null;
  private currentLateral: LateralState = 'centered';
  private lastNonCenterSide: 'left' | 'right' | null = null;

  private readonly LAT_SLIGHT_THR           = 0.05;  // was 0.07 — more sensitive
  private readonly LAT_SUSTAINED_THR        = 0.10;  // was 0.13
  private readonly LAT_SUSTAINED_DURATION_MS = 2500;
  private readonly LAT_GRACE_MS             = 200;   // was 600 — faster visual update
  private readonly LAT_CLEAR_THR            = 0.025; // hysteresis for returning to centered

  // ── D. Side-to-side movement detector ────────────────────────────────────
  // Two distinct side-changes within STS_WINDOW_MS = one S2S event.
  private stsPhase: StsPhase = 'none';
  private stsCrossings: number[] = [];
  private stsDisplayUntil = 0;

  private readonly STS_THRESHOLD = 0.06;
  private readonly STS_WINDOW_MS = 4000;
  private readonly STS_DISPLAY_MS = 2500;

  // ── Main update ───────────────────────────────────────────────────────────
  update(pitch: number, yaw: number, now: number): PostureDebugInfo {
    // First frame — initialise everything from current values
    if (this.baselinePitch === null) {
      this.baselinePitch = pitch;
      this.baselineYaw   = yaw;
      this.smoothedPitch = pitch;
      this.smoothedYaw   = yaw;
      this.prevSmoothedPitch = pitch;
    }

    const prevPitch    = this.smoothedPitch;
    this.smoothedPitch = ema(this.smoothedPitch, pitch, this.SMOOTH_ALPHA);
    this.smoothedYaw   = ema(this.smoothedYaw,   yaw,   this.SMOOTH_ALPHA);

    // Per-frame deltas on smoothed values
    const pitchDelta = this.smoothedPitch - prevPitch;
    const pitchDev   = this.smoothedPitch - this.baselinePitch;
    const yawOffset  = this.smoothedYaw   - this.baselineYaw;  // signed

    this.prevSmoothedPitch = this.smoothedPitch;

    // ── A. Posture droop ─────────────────────────────────────────────────────
    this.currentPosture = this._classifyPosture(pitchDev, now);

    // Baseline drift only when near neutral on each axis independently
    if (pitchDev < this.SLIGHT_DROOP_THR && pitchDev > -0.08) {
      this.baselinePitch = ema(this.baselinePitch, this.smoothedPitch, this.BASELINE_ALPHA);
    }
    if (Math.abs(yawOffset) < this.LAT_SLIGHT_THR) {
      this.baselineYaw = ema(this.baselineYaw!, this.smoothedYaw, this.BASELINE_ALPHA);
    }

    // ── B. Nod detection ─────────────────────────────────────────────────────
    this._updateNodDetector(pitchDelta, now);

    // ── C. Lateral classification ────────────────────────────────────────────
    this.currentLateral = this._classifyLateral(yawOffset, now);

    // ── D. Side-to-side detection ────────────────────────────────────────────
    this._updateStsDetector(yawOffset, now);

    // ── Compose movement state ───────────────────────────────────────────────
    // nodCount for SCORING uses 60 s window; DISPLAY uses much shorter 8 s window
    const nodCountScore   = this.nodTimestamps.filter(t => now - t <= this.NOD_SCORE_MS).length;
    const nodCountDisplay = this.nodTimestamps.filter(t => now - t <= this.NOD_DISPLAY_MS).length;

    this.stsCrossings = this.stsCrossings.filter(t => now - t <= this.STS_WINDOW_MS);
    const stsCount = Math.floor(this.stsCrossings.length / 2);

    let movementState: MovementState = 'none';
    if (now < this.stsDisplayUntil) {
      movementState = 'side_to_side';
    } else if (nodCountDisplay >= 2) {
      // Only show 'nodding' while nods are recent (8 s window)
      movementState = 'nodding';
    }

    return {
      postureState:  this.currentPosture,
      lateralState:  this.currentLateral,
      movementState,
      pitch:         this.smoothedPitch,
      yaw:           this.smoothedYaw,
      baselinePitch: this.baselinePitch!,
      baselineYaw:   this.baselineYaw!,
      pitchDev,
      yawDev:        yawOffset, // signed: - = left, + = right
      nodCount:      nodCountScore,
      stsCount,
      nodStateName:  this.nodState,
    };
  }

  // ── A. Posture classification with hysteresis ─────────────────────────────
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
      // Not yet held long enough — keep current to avoid flicker
      return this.currentPosture === 'sustained_droop' ? 'slight_droop' : this.currentPosture;
    }

    // Hysteresis: only clear droop when well below threshold
    if (pitchDev < this.DROOP_CLEAR_THR) {
      this.droopStartTime = null;
      return 'stable';
    }

    // In the hysteresis band — hold current state
    return this.currentPosture;
  }

  // ── B. Nod detector state machine ─────────────────────────────────────────
  //
  // idle → descending: pitch rising fast enough (NOD_MIN_VELOCITY)
  // descending → ascending: pitch reversed downward AND amplitude ≥ NOD_MIN_AMPLITUDE
  //                          AND descent happened within NOD_DESCENT_MAX_MS
  // descending → idle: timeout (took too long), or head never reversed
  // ascending → cooldown: recovery ≥ NOD_MIN_RECOVERY within NOD_RECOVERY_MAX_MS ← KEY FIX
  // ascending → idle: recovery too slow (deliberate head-raise, not a nod)
  // cooldown → idle: after NOD_COOLDOWN_MS
  //
  private _updateNodDetector(pitchDelta: number, now: number): void {
    switch (this.nodState) {
      case 'idle':
        if (pitchDelta > this.NOD_MIN_VELOCITY) {
          this.nodState      = 'descending';
          this.nodStartPitch = this.smoothedPitch;
          this.nodPeakPitch  = this.smoothedPitch;
          this.nodStateStart = now;
        }
        break;

      case 'descending':
        // Track the deepest point reached
        if (this.smoothedPitch > this.nodPeakPitch) {
          this.nodPeakPitch = this.smoothedPitch;
        }
        // Timeout — descent took too long (probably sustained droop, not a nod)
        if (now - this.nodStateStart > this.NOD_DESCENT_MAX_MS) {
          this.nodState = 'idle';
          break;
        }
        // Pitch reversed upward — check if descent was big enough
        if (pitchDelta < -this.NOD_MIN_VELOCITY) {
          const amplitude = this.nodPeakPitch - this.nodStartPitch;
          if (amplitude >= this.NOD_MIN_AMPLITUDE) {
            this.nodState  = 'ascending';
            this.nodAscStart = now; // ← start the recovery timer
          } else {
            // Too small — ignore (micro-movement or noise)
            this.nodState = 'idle';
          }
        }
        break;

      case 'ascending': {
        // KEY FIX: recovery must happen quickly (max 1.2 s from start of ascent)
        // This distinguishes a real nod bounce-back from a deliberate head-raise after droop
        if (now - this.nodAscStart > this.NOD_RECOVERY_MAX_MS) {
          this.nodState = 'idle';
          break;
        }
        const recovery = this.nodPeakPitch - this.smoothedPitch;
        if (recovery >= this.NOD_MIN_RECOVERY) {
          // ✓ Confirmed nod
          this.nodTimestamps.push(now);
          this.nodState    = 'cooldown';
          this.nodStateStart = now;
        }
        break;
      }

      case 'cooldown':
        if (now - this.nodStateStart > this.NOD_COOLDOWN_MS) {
          this.nodState = 'idle';
        }
        break;
    }
  }

  // ── C. Lateral classification with hysteresis ─────────────────────────────
  private _classifyLateral(yawOffset: number, now: number): LateralState {
    // yawOffset < 0 = person's LEFT, > 0 = person's RIGHT
    const absYaw = Math.abs(yawOffset);
    const side   = yawOffset < -this.LAT_SLIGHT_THR ? 'left' :
                   yawOffset >  this.LAT_SLIGHT_THR ? 'right' : null;

    if (side === null) {
      // Hysteresis: only return to 'centered' when well inside center zone
      if (absYaw < this.LAT_CLEAR_THR) {
        this.latStartTime       = null;
        this.lastNonCenterSide  = null;
        return 'centered';
      }
      // Still in hysteresis band — hold previous state
      return this.currentLateral;
    }

    // New side or continuing same side
    if (side !== this.lastNonCenterSide) {
      // Changed sides — reset timer
      this.latStartTime      = now;
      this.lastNonCenterSide = side;
    } else if (this.latStartTime === null) {
      this.latStartTime = now;
    }

    const held = now - this.latStartTime!;

    if (absYaw > this.LAT_SUSTAINED_THR && held >= this.LAT_SUSTAINED_DURATION_MS) {
      return side === 'left' ? 'sustained_left' : 'sustained_right';
    }
    if (held >= this.LAT_GRACE_MS) {
      return side === 'left' ? 'turned_left' : 'turned_right';
    }
    // Within grace period — hold current state to avoid flicker
    return this.currentLateral === 'centered' ? 'centered' : this.currentLateral;
  }

  // ── D. Side-to-side detector ──────────────────────────────────────────────
  private _updateStsDetector(yawOffset: number, now: number): void {
    const side: StsPhase =
      yawOffset < -this.STS_THRESHOLD ? 'left_held' :
      yawOffset >  this.STS_THRESHOLD ? 'right_held' : 'none';

    if (side !== 'none' && side !== this.stsPhase && this.stsPhase !== 'none') {
      // Crossed from one held side to the opposite held side
      this.stsCrossings.push(now);
      this.stsCrossings = this.stsCrossings.filter(t => now - t <= this.STS_WINDOW_MS);
      if (this.stsCrossings.length >= 2) {
        this.stsDisplayUntil = now + this.STS_DISPLAY_MS;
      }
    }
    if (side !== 'none') {
      this.stsPhase = side;
    }
    // When passing through center (side === 'none'), don't clear stsPhase
    // so the next side-crossing is still detected
  }

  getNodTimestamps() { return this.nodTimestamps; }

  reset() {
    this.baselinePitch    = null;
    this.baselineYaw      = null;
    this.smoothedPitch    = 0;
    this.smoothedYaw      = 0;
    this.prevSmoothedPitch = 0;
    this.droopStartTime   = null;
    this.currentPosture   = 'stable';
    this.nodState         = 'idle';
    this.nodTimestamps    = [];
    this.stsCrossings     = [];
    this.stsDisplayUntil  = 0;
    this.stsPhase         = 'none';
    this.latStartTime     = null;
    this.lastNonCenterSide = null;
    this.currentLateral   = 'centered';
  }
}

// ---------------------------------------------------------------------------
// Signal Smoother — EAR / MAR exponential smoothing (unchanged)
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
