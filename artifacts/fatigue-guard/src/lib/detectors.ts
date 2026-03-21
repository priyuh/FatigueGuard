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
// PostureState  = pitch-based posture classification (droop)
// LateralState  = yaw-based lateral orientation
// MovementState = event-based movement detection (nods, side-to-side)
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
  private prevPitch     = 0;

  private readonly SMOOTH_ALPHA    = 0.15;
  private readonly BASELINE_ALPHA  = 0.002; // very slow drift back to neutral

  // ── Baseline calibration ──────────────────────────────────────────────────
  private baselinePitch: number | null = null;
  private baselineYaw:   number | null = null;

  // ── A. Pitch droop state machine ──────────────────────────────────────────
  // Requires sustained deviation before transitioning state.
  private droopStartTime: number | null = null;
  private currentPosture: PostureState = 'stable';

  private readonly SLIGHT_DROOP_THR         = 0.06;
  private readonly SUSTAINED_DROOP_THR      = 0.12;
  private readonly SLIGHT_DROOP_DURATION_MS = 2000;  // 2 s before slight_droop
  private readonly SUSTAINED_DROOP_DURATION_MS = 5000; // 5 s before sustained_droop

  // ── B. Nod detector — proper down-then-up state machine ───────────────────
  // A nod = pitch INCREASES (head droops) then DECREASES back (head lifts).
  // Requires minimum amplitude + recovery + timing constraints.
  private nodState: NodState = 'idle';
  private nodStartPitch  = 0;   // pitch at start of descent
  private nodPeakPitch   = 0;   // highest pitch reached (deepest nod)
  private nodStateStart  = 0;   // timestamp of current nod state entry
  private nodTimestamps: number[] = []; // confirmed nod events (rolling 60 s)

  // Thresholds — tuned to filter out normal micro-movements:
  private readonly NOD_MIN_VELOCITY      = 0.0025; // min pitch delta/frame to start tracking descent
  private readonly NOD_MIN_AMPLITUDE     = 0.055;  // total downward travel required to count the valley
  private readonly NOD_MIN_RECOVERY      = 0.040;  // upward recovery from peak required to confirm nod
  private readonly NOD_MAX_DURATION_MS   = 3500;   // max time for the full down-then-up
  private readonly NOD_COOLDOWN_MS       = 2000;   // cooldown after a confirmed nod
  private readonly NOD_WINDOW_MS         = 60_000; // rolling window for nod count

  // ── C. Lateral (yaw) state machine ───────────────────────────────────────
  private latStartTime: number | null = null; // when deviation first crossed LAT_SLIGHT_THR
  private currentLateral: LateralState = 'centered';

  private readonly LAT_SLIGHT_THR           = 0.07;
  private readonly LAT_SUSTAINED_THR        = 0.13;
  private readonly LAT_SUSTAINED_DURATION_MS = 2500;

  // ── D. Side-to-side movement detector ────────────────────────────────────
  // Two significant side-changes within STS_WINDOW_MS = S2S event.
  private stsPhase: StsPhase = 'none';
  private stsCrossings: number[] = []; // timestamps of side transitions
  private stsDisplayUntil = 0;         // show 'side_to_side' until this timestamp

  private readonly STS_THRESHOLD  = 0.07;   // yaw deviation to count as "on a side"
  private readonly STS_WINDOW_MS  = 5000;   // window for two-crossing S2S detection
  private readonly STS_DISPLAY_MS = 3000;   // display S2S label for 3 s after detection

  // ── Main update ───────────────────────────────────────────────────────────
  update(pitch: number, yaw: number, now: number): PostureDebugInfo {
    // First frame — set baselines
    if (this.baselinePitch === null) {
      this.baselinePitch  = pitch;
      this.baselineYaw    = yaw;
      this.smoothedPitch  = pitch;
      this.smoothedYaw    = yaw;
      this.prevPitch      = pitch;
    }

    // Smooth the raw signals
    const prevSmoothed    = this.smoothedPitch;
    this.smoothedPitch    = ema(this.smoothedPitch, pitch, this.SMOOTH_ALPHA);
    this.smoothedYaw      = ema(this.smoothedYaw,   yaw,   this.SMOOTH_ALPHA);

    const pitchDelta = this.smoothedPitch - prevSmoothed; // + = head moving forward/down
    const pitchDev   = this.smoothedPitch - this.baselinePitch;
    const yawOffset  = this.smoothedYaw   - this.baselineYaw;
    const yawDev     = Math.abs(yawOffset);

    // ── A. Posture droop classification ─────────────────────────────────────
    this.currentPosture = this._classifyPosture(pitchDev, now);

    // Only drift baseline when posture is stable
    if (pitchDev < this.SLIGHT_DROOP_THR && pitchDev > -0.06) {
      this.baselinePitch = ema(this.baselinePitch, this.smoothedPitch, this.BASELINE_ALPHA);
    }
    if (yawDev < this.LAT_SLIGHT_THR) {
      this.baselineYaw = ema(this.baselineYaw!, this.smoothedYaw, this.BASELINE_ALPHA);
    }

    // ── B. Nod detection ─────────────────────────────────────────────────────
    this._updateNodDetector(pitchDelta, pitchDev, now);

    // ── C. Lateral classification ────────────────────────────────────────────
    this.currentLateral = this._classifyLateral(yawOffset, now);

    // ── D. Side-to-side detection ────────────────────────────────────────────
    this._updateStsDetector(yawOffset, now);

    // ── Compose movement state ───────────────────────────────────────────────
    this.nodTimestamps = this.nodTimestamps.filter(t => now - t <= this.NOD_WINDOW_MS);
    const nodCount = this.nodTimestamps.length;

    // Recent S2S crossings
    this.stsCrossings = this.stsCrossings.filter(t => now - t <= this.STS_WINDOW_MS);
    const stsCount = Math.floor(this.stsCrossings.length / 2); // each event = 2 crossings

    let movementState: MovementState = 'none';
    if (now < this.stsDisplayUntil) {
      movementState = 'side_to_side';
    } else if (nodCount >= 2) {
      movementState = 'nodding';
    }

    this.prevPitch = this.smoothedPitch;

    return {
      postureState: this.currentPosture,
      lateralState: this.currentLateral,
      movementState,
      pitch:         this.smoothedPitch,
      yaw:           this.smoothedYaw,
      baselinePitch: this.baselinePitch!,
      baselineYaw:   this.baselineYaw!,
      pitchDev,
      yawDev:        yawOffset, // signed, so direction is visible
      nodCount,
      stsCount,
      nodStateName: this.nodState,
    };
  }

  // ── A. Posture classification with duration gate ──────────────────────────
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
      // Not held long enough yet — keep previous state
      return this.currentPosture === 'sustained_droop' ? 'slight_droop' : this.currentPosture;
    }
    // Back near neutral — reset timer and return stable
    this.droopStartTime = null;
    return 'stable';
  }

  // ── B. Nod detector — state machine ──────────────────────────────────────
  // Tracks: idle → descending → ascending → cooldown
  private _updateNodDetector(pitchDelta: number, pitchDev: number, now: number): void {
    switch (this.nodState) {
      case 'idle':
        // Start tracking a potential nod when pitch begins increasing meaningfully
        if (pitchDelta > this.NOD_MIN_VELOCITY) {
          this.nodState      = 'descending';
          this.nodStartPitch = this.smoothedPitch;
          this.nodPeakPitch  = this.smoothedPitch;
          this.nodStateStart = now;
        }
        break;

      case 'descending':
        // Track the deepest point
        if (this.smoothedPitch > this.nodPeakPitch) {
          this.nodPeakPitch = this.smoothedPitch;
        }
        // Timeout — movement took too long, abort
        if (now - this.nodStateStart > this.NOD_MAX_DURATION_MS) {
          this.nodState = 'idle';
          break;
        }
        // Pitch reversed direction (head coming back up)
        if (pitchDelta < -this.NOD_MIN_VELOCITY) {
          const amplitude = this.nodPeakPitch - this.nodStartPitch;
          if (amplitude >= this.NOD_MIN_AMPLITUDE) {
            // Enough downward travel — now wait for recovery
            this.nodState = 'ascending';
          } else {
            // Not enough amplitude — this was just micro-movement, abort
            this.nodState = 'idle';
          }
        }
        break;

      case 'ascending':
        // Wait for head to recover upward from the peak
        if (now - this.nodStateStart > this.NOD_MAX_DURATION_MS) {
          this.nodState = 'idle';
          break;
        }
        const recovery = this.nodPeakPitch - this.smoothedPitch;
        if (recovery >= this.NOD_MIN_RECOVERY) {
          // ✓ Confirmed nod! Record it and enter cooldown.
          this.nodTimestamps.push(now);
          this.nodState      = 'cooldown';
          this.nodStateStart = now;
        }
        break;

      case 'cooldown':
        if (now - this.nodStateStart > this.NOD_COOLDOWN_MS) {
          this.nodState = 'idle';
        }
        break;
    }
  }

  // ── C. Lateral classification with duration gate ──────────────────────────
  private _classifyLateral(yawOffset: number, now: number): LateralState {
    const absYaw = Math.abs(yawOffset);
    const side   = yawOffset < -this.LAT_SLIGHT_THR ? 'left' :
                   yawOffset >  this.LAT_SLIGHT_THR ? 'right' : null;

    if (side === null) {
      // Back near center — reset timer
      this.latStartTime = null;
      return 'centered';
    }

    if (this.latStartTime === null) this.latStartTime = now;
    const held = now - this.latStartTime;

    if (absYaw > this.LAT_SUSTAINED_THR && held >= this.LAT_SUSTAINED_DURATION_MS) {
      return side === 'left' ? 'sustained_left' : 'sustained_right';
    }
    if (held >= 600) { // brief grace period before labeling turned
      return side === 'left' ? 'turned_left' : 'turned_right';
    }
    return 'centered';
  }

  // ── D. Side-to-side detector ──────────────────────────────────────────────
  // Detects when the head transitions between distinct left/right positions.
  private _updateStsDetector(yawOffset: number, now: number): void {
    const side: StsPhase =
      yawOffset < -this.STS_THRESHOLD ? 'left_held' :
      yawOffset >  this.STS_THRESHOLD ? 'right_held' : 'none';

    if (side !== 'none' && side !== this.stsPhase) {
      // Crossed to the opposite side (or came from none)
      if (this.stsPhase !== 'none') {
        // Valid side-to-side crossing
        this.stsCrossings.push(now);
        this.stsCrossings = this.stsCrossings.filter(t => now - t <= this.STS_WINDOW_MS);
        if (this.stsCrossings.length >= 2) {
          this.stsDisplayUntil = now + this.STS_DISPLAY_MS;
        }
      }
      this.stsPhase = side;
    } else if (side === 'none') {
      // Passed through center — don't clear phase, but don't update it
    }
  }

  getNodTimestamps() {
    return this.nodTimestamps;
  }

  reset() {
    this.baselinePitch   = null;
    this.baselineYaw     = null;
    this.nodTimestamps   = [];
    this.stsCrossings    = [];
    this.stsDisplayUntil = 0;
    this.nodState        = 'idle';
    this.stsPhase        = 'none';
    this.droopStartTime  = null;
    this.latStartTime    = null;
    this.currentPosture  = 'stable';
    this.currentLateral  = 'centered';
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
