/**
 * head-analyzer.ts — Clean, isolated head-pose analysis subsystem.
 *
 * Architecture
 * ────────────
 *  Layer A: Landmark input        (pitch/yaw/roll from math-utils)
 *  Layer B: EMA smoothing         (per-axis, α = 0.15)
 *  Layer C: Calibration           (~5 s, 150 frames, average baseline)
 *  Layer D: Classification        (4 independent state machines)
 *  Layer E: Debug snapshot        (all raw / smoothed / baseline / deviation values)
 *
 * Sign conventions (non-mirrored raw MediaPipe webcam feed)
 * ──────────────────────────────────────────────────────────
 *  pitchDev > 0  → head drooping forward (nose toward chin)
 *  yawDev   > 0  → person turned to THEIR LEFT  (nose toward image-right)
 *  yawDev   < 0  → person turned to THEIR RIGHT
 *  rollDev  > 0  → person tilted to THEIR LEFT shoulder  (empirically confirmed)
 *  rollDev  < 0  → person tilted to THEIR RIGHT shoulder
 */

import { ema } from './math-utils';

// ─── Exported types ────────────────────────────────────────────────────────

export type PostureState =
  | 'stable'
  | 'slight_droop'
  | 'sustained_droop';

export type TurnState =
  | 'forward'
  | 'turned_left'  | 'turned_right'
  | 'sustained_left' | 'sustained_right';

export type TiltState =
  | 'neutral'
  | 'tilted_left'  | 'tilted_right'
  | 'sustained_left_tilt' | 'sustained_right_tilt';

export type MovementState =
  | 'none'
  | 'nodding'
  | 'side_to_side'
  | 'tilt_adjust';

export type NodFSMState = 'idle' | 'descending' | 'valley' | 'cooldown';

export interface HeadAnalysisOutput {
  // ── Classification ──────────────────────────────────────────────────────
  postureState:  PostureState;
  turnState:     TurnState;
  tiltState:     TiltState;
  movementState: MovementState;

  // ── Calibration ─────────────────────────────────────────────────────────
  calibrating:   boolean;
  calibProgress: number;        // 0 → 1

  // ── Raw (pre-smooth) ────────────────────────────────────────────────────
  rawPitch: number;
  rawYaw:   number;
  rawRoll:  number;

  // ── Smoothed ────────────────────────────────────────────────────────────
  pitch: number;
  yaw:   number;
  roll:  number;

  // ── Baselines ───────────────────────────────────────────────────────────
  baselinePitch: number;
  baselineYaw:   number;
  baselineRoll:  number;

  // ── Deviations (smoothed − baseline) ───────────────────────────────────
  pitchDev: number;
  yawDev:   number;
  rollDev:  number;

  // ── Event counters (rolling 60 s) ───────────────────────────────────────
  nodCount:     number;
  stsCount:     number;
  nodStateName: NodFSMState;
}

// ─── Internal FSM helpers ──────────────────────────────────────────────────

type StsState = 'neutral' | 'in_left' | 'in_right';
type TiltAdjState = 'neutral' | 'in_left_tilt' | 'in_right_tilt';

// ─── HeadAnalyzer ─────────────────────────────────────────────────────────

export class HeadAnalyzer {

  // ── Calibration ─────────────────────────────────────────────────────────
  //    150 frames ≈ 5 seconds at 30 fps — long enough to get a stable average
  private readonly CALIB_FRAMES = 150;

  private calibPitch: number[] = [];
  private calibYaw:   number[] = [];
  private calibRoll:  number[] = [];
  private calibrated = false;

  private baselinePitch = 0;
  private baselineYaw   = 0;
  private baselineRoll  = 0;

  // ── Smoothing ────────────────────────────────────────────────────────────
  //    EMA α = 0.15 — responsive enough for event detection,
  //    slow enough to suppress single-frame landmark jitter.
  private readonly SMOOTH_ALPHA = 0.15;

  private smoothPitch = 0;
  private smoothYaw   = 0;
  private smoothRoll  = 0;

  private rawPitch = 0;
  private rawYaw   = 0;
  private rawRoll  = 0;

  // ── A. Vertical posture (pitch) ──────────────────────────────────────────
  private readonly DROOP_SLIGHT_THR       = 0.06;   // pitchDev to register
  private readonly DROOP_SUSTAINED_THR    = 0.12;   // pitchDev for sustained label
  private readonly DROOP_CLEAR_THR        = 0.03;   // pitchDev to clear back to stable
  private readonly DROOP_SLIGHT_DUR_MS    = 1500;   // how long before slight_droop shows
  private readonly DROOP_SUSTAINED_DUR_MS = 4000;   // how long before sustained_droop shows

  private droopEnteredAt: number | null = null;
  private currentPosture: PostureState = 'stable';

  // ── B. Turn / orientation (yaw) ──────────────────────────────────────────
  //    yawDev > 0 = person turned LEFT; yawDev < 0 = person turned RIGHT
  private readonly TURN_ENTER_THR      = 0.05;
  private readonly TURN_SUSTAINED_THR  = 0.10;
  private readonly TURN_CLEAR_THR      = 0.025;
  private readonly TURN_GRACE_MS       = 200;
  private readonly TURN_SUSTAINED_MS   = 2500;

  private turnSide: 'left' | 'right' | null = null;
  private turnEnteredAt: number | null = null;
  private currentTurn: TurnState = 'forward';

  // ── C. Tilt (roll) ───────────────────────────────────────────────────────
  //    rollDev > 0 = tilted LEFT; rollDev < 0 = tilted RIGHT (empirically confirmed)
  private readonly TILT_ENTER_THR      = 0.08;
  private readonly TILT_SUSTAINED_THR  = 0.16;
  private readonly TILT_CLEAR_THR      = 0.035;
  private readonly TILT_GRACE_MS       = 200;
  private readonly TILT_SUSTAINED_MS   = 2500;

  private tiltSide: 'left' | 'right' | null = null;
  private tiltEnteredAt: number | null = null;
  private currentTilt: TiltState = 'neutral';

  // ── D-1. Nod event detector (pitch, level-based) ──────────────────────────
  //
  //    States: idle → descending → valley → cooldown
  //
  //    Key design principles:
  //    • Nod must START from near-neutral (pitchDev below NOD_CLEAR_THR).
  //    • After a sustained-droop timeout the gate flag is set:
  //      re-entry is blocked until pitchDev returns to NOD_CLEAR_THR.
  //    • "Descending" means pitchDev has risen above the threshold (head going down).
  //    • "Valley" means pitchDev has started recovering (dropped from its peak).
  //    • A confirmed nod requires recovery to NOD_EXIT_THR within NOD_VALLEY_MS.
  private readonly NOD_ENTER_THR     = 0.07;   // pitchDev must reach this for nod tracking
  private readonly NOD_CLEAR_THR     = 0.025;  // pitchDev below this clears the gate
  private readonly NOD_RECOVERY_THR  = 0.045;  // how much pitchDev must drop from peak
  private readonly NOD_EXIT_THR      = 0.035;  // pitchDev must fall to this to count the nod
  private readonly NOD_DESC_TIMEOUT  = 2500;   // ms before sustained droop times out
  private readonly NOD_VALLEY_MS     = 1200;   // ms max in valley before failure
  private readonly NOD_COOLDOWN_MS   = 2000;   // ms between counted nods
  private readonly NOD_DISPLAY_MS    = 8000;   // ms movement state shows "nodding"
  private readonly NOD_SCORE_MS      = 60_000; // rolling window for nod count

  private nodFSM: NodFSMState = 'idle';
  private nodGated      = false;   // true after sustained-droop timeout; cleared at near-neutral
  private nodDescStart  = 0;
  private nodPeakDev    = 0;
  private nodVallStart  = 0;
  private nodCoolStart  = 0;
  private nodTimestamps: number[] = [];

  // ── D-2. Side-to-side event detector (yaw) ───────────────────────────────
  //
  //    Counts when the head swings from one yaw threshold to the OTHER
  //    within STS_WINDOW_MS.  Cooldown prevents double-counting.
  //    Both extremes must be reached recently for an event to fire.
  private readonly STS_ENTER_THR  = 0.06;    // |yawDev| to register a side
  private readonly STS_WINDOW_MS  = 4000;    // both sides must occur within this window
  private readonly STS_COOL_MS    = 2000;    // min ms between STS events
  private readonly STS_DISPLAY_MS = 2500;    // ms movement state shows "side_to_side"
  private readonly STS_SCORE_MS   = 60_000;

  private stsLastLeft     = 0;   // last time yawDev > STS_ENTER_THR
  private stsLastRight    = 0;   // last time yawDev < -STS_ENTER_THR
  private stsLastEvent    = 0;   // last time we fired an STS event
  private stsTimestamps: number[] = [];

  // ── D-3. Tilt-adjust event detector (roll) ───────────────────────────────
  //    Counts when roll swings from one shoulder-tilt to the OTHER within window.
  private readonly TA_ENTER_THR  = 0.08;
  private readonly TA_WINDOW_MS  = 4000;
  private readonly TA_COOL_MS    = 2000;
  private readonly TA_DISPLAY_MS = 2500;
  private readonly TA_SCORE_MS   = 60_000;

  private taLastLeft   = 0;
  private taLastRight  = 0;
  private taLastEvent  = 0;
  private taTimestamps: number[] = [];

  // ── Update ────────────────────────────────────────────────────────────────

  update(rawPitch: number, rawYaw: number, rawRoll: number, now: number): HeadAnalysisOutput {
    this.rawPitch = rawPitch;
    this.rawYaw   = rawYaw;
    this.rawRoll  = rawRoll;

    // Initialise smoothers on very first frame
    if (this.calibPitch.length === 0 && !this.calibrated) {
      this.smoothPitch = rawPitch;
      this.smoothYaw   = rawYaw;
      this.smoothRoll  = rawRoll;
    }

    // Always smooth — even during calibration so subsequent reads are ready
    this.smoothPitch = ema(this.smoothPitch, rawPitch, this.SMOOTH_ALPHA);
    this.smoothYaw   = ema(this.smoothYaw,   rawYaw,   this.SMOOTH_ALPHA);
    this.smoothRoll  = ema(this.smoothRoll,  rawRoll,  this.SMOOTH_ALPHA);

    // ── Calibration phase ──────────────────────────────────────────────────
    if (!this.calibrated) {
      this.calibPitch.push(rawPitch);
      this.calibYaw.push(rawYaw);
      this.calibRoll.push(rawRoll);

      const progress = this.calibPitch.length / this.CALIB_FRAMES;

      if (this.calibPitch.length >= this.CALIB_FRAMES) {
        const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
        this.baselinePitch = avg(this.calibPitch);
        this.baselineYaw   = avg(this.calibYaw);
        this.baselineRoll  = avg(this.calibRoll);
        this.calibrated    = true;
      }

      return this._safeSnapshot(now, true, progress);
    }

    // ── Deviation from calibrated baseline ────────────────────────────────
    const pitchDev = this.smoothPitch - this.baselinePitch;
    const yawDev   = this.smoothYaw   - this.baselineYaw;
    const rollDev  = this.smoothRoll  - this.baselineRoll;

    // ── Run classifiers ────────────────────────────────────────────────────
    this.currentPosture = this._classifyPosture(pitchDev, now);
    this.currentTurn    = this._classifyTurn(yawDev, now);
    this.currentTilt    = this._classifyTilt(rollDev, now);
    this._updateNod(pitchDev, now);
    this._updateSts(yawDev, now);
    this._updateTa(rollDev, now);

    return this._snapshot(now);
  }

  // ── A. Posture classifier ─────────────────────────────────────────────────
  private _classifyPosture(pitchDev: number, now: number): PostureState {
    if (pitchDev > this.DROOP_SLIGHT_THR) {
      // Entering or staying in droop zone
      if (this.droopEnteredAt === null) this.droopEnteredAt = now;
      const held = now - this.droopEnteredAt;

      if (pitchDev > this.DROOP_SUSTAINED_THR && held >= this.DROOP_SUSTAINED_DUR_MS) {
        return 'sustained_droop';
      }
      if (held >= this.DROOP_SLIGHT_DUR_MS) {
        return 'slight_droop';
      }
      // Within grace period — hold previous state to avoid flash
      return this.currentPosture === 'stable' ? 'stable' : this.currentPosture;

    } else if (pitchDev < this.DROOP_CLEAR_THR) {
      this.droopEnteredAt = null;
      return 'stable';
    }
    // Hysteresis band — keep current
    return this.currentPosture;
  }

  // ── B. Turn classifier ───────────────────────────────────────────────────
  // yawDev > 0 → turned LEFT; yawDev < 0 → turned RIGHT
  private _classifyTurn(yawDev: number, now: number): TurnState {
    const absYaw = Math.abs(yawDev);
    const side: 'left' | 'right' | null =
      yawDev >  this.TURN_ENTER_THR ? 'left'  :
      yawDev < -this.TURN_ENTER_THR ? 'right' : null;

    if (side === null) {
      if (absYaw < this.TURN_CLEAR_THR) {
        this.turnSide      = null;
        this.turnEnteredAt = null;
        return 'forward';
      }
      return this.currentTurn; // hysteresis band
    }

    if (side !== this.turnSide) {
      this.turnSide      = side;
      this.turnEnteredAt = now;
    } else if (this.turnEnteredAt === null) {
      this.turnEnteredAt = now;
    }

    const held = now - this.turnEnteredAt!;

    if (absYaw > this.TURN_SUSTAINED_THR && held >= this.TURN_SUSTAINED_MS) {
      return side === 'left' ? 'sustained_left' : 'sustained_right';
    }
    if (held >= this.TURN_GRACE_MS) {
      return side === 'left' ? 'turned_left' : 'turned_right';
    }
    return this.currentTurn === 'forward' ? 'forward' : this.currentTurn;
  }

  // ── C. Tilt classifier ───────────────────────────────────────────────────
  // rollDev > 0 → tilted LEFT; rollDev < 0 → tilted RIGHT (empirically confirmed)
  private _classifyTilt(rollDev: number, now: number): TiltState {
    const absRoll = Math.abs(rollDev);
    const side: 'left' | 'right' | null =
      rollDev >  this.TILT_ENTER_THR ? 'left'  :
      rollDev < -this.TILT_ENTER_THR ? 'right' : null;

    if (side === null) {
      if (absRoll < this.TILT_CLEAR_THR) {
        this.tiltSide      = null;
        this.tiltEnteredAt = null;
        return 'neutral';
      }
      return this.currentTilt;
    }

    if (side !== this.tiltSide) {
      this.tiltSide      = side;
      this.tiltEnteredAt = now;
    } else if (this.tiltEnteredAt === null) {
      this.tiltEnteredAt = now;
    }

    const held = now - this.tiltEnteredAt!;

    if (absRoll > this.TILT_SUSTAINED_THR && held >= this.TILT_SUSTAINED_MS) {
      return side === 'left' ? 'sustained_left_tilt' : 'sustained_right_tilt';
    }
    if (held >= this.TILT_GRACE_MS) {
      return side === 'left' ? 'tilted_left' : 'tilted_right';
    }
    return this.currentTilt === 'neutral' ? 'neutral' : this.currentTilt;
  }

  // ── D-1. Nod FSM (level-based, gated against sustained droop) ────────────
  private _updateNod(pitchDev: number, now: number): void {
    // Evict old timestamps
    this.nodTimestamps = this.nodTimestamps.filter(t => now - t <= this.NOD_SCORE_MS);

    switch (this.nodFSM) {

      case 'idle': {
        // Clear gate once pitchDev returns to near-neutral
        if (pitchDev < this.NOD_CLEAR_THR) this.nodGated = false;

        // Enter descending only when NOT gated (i.e. started from near-neutral)
        if (!this.nodGated && pitchDev > this.NOD_ENTER_THR) {
          this.nodFSM      = 'descending';
          this.nodDescStart = now;
          this.nodPeakDev  = pitchDev;
        }
        break;
      }

      case 'descending': {
        this.nodPeakDev = Math.max(this.nodPeakDev, pitchDev);

        // Too slow to descend → sustained droop, not a nod
        if (now - this.nodDescStart > this.NOD_DESC_TIMEOUT) {
          this.nodGated = true;   // gate: must return near-neutral before next nod
          this.nodFSM   = 'idle';
          break;
        }

        // Head starting to come back up: pitchDev dropped significantly from peak
        if (pitchDev < this.nodPeakDev - this.NOD_RECOVERY_THR) {
          this.nodFSM      = 'valley';
          this.nodVallStart = now;
        }
        break;
      }

      case 'valley': {
        // Recovery taking too long → not a real nod
        if (now - this.nodVallStart > this.NOD_VALLEY_MS) {
          this.nodFSM = 'idle';
          break;
        }

        // pitchDev returned to near-neutral → confirmed nod
        if (pitchDev < this.NOD_EXIT_THR) {
          this.nodTimestamps.push(now);
          this.nodCoolStart = now;
          this.nodFSM       = 'cooldown';
        }
        break;
      }

      case 'cooldown': {
        if (now - this.nodCoolStart > this.NOD_COOLDOWN_MS) {
          this.nodFSM = 'idle';
        }
        break;
      }
    }
  }

  // ── D-2. Side-to-side detector (yaw) ─────────────────────────────────────
  private _updateSts(yawDev: number, now: number): void {
    this.stsTimestamps = this.stsTimestamps.filter(t => now - t <= this.STS_SCORE_MS);

    // Track last time each side was seen
    if (yawDev >  this.STS_ENTER_THR) this.stsLastLeft  = now;
    if (yawDev < -this.STS_ENTER_THR) this.stsLastRight = now;

    // Both sides within window AND cooldown satisfied → STS event
    const bothRecent = (now - this.stsLastLeft  < this.STS_WINDOW_MS) &&
                       (now - this.stsLastRight < this.STS_WINDOW_MS) &&
                        this.stsLastLeft > 0 && this.stsLastRight > 0;

    if (bothRecent && (now - this.stsLastEvent > this.STS_COOL_MS)) {
      this.stsTimestamps.push(now);
      this.stsLastEvent = now;
      // Reset so the same crossing can't keep re-triggering immediately
      this.stsLastLeft  = 0;
      this.stsLastRight = 0;
    }
  }

  // ── D-3. Tilt-adjust detector (roll) ─────────────────────────────────────
  private _updateTa(rollDev: number, now: number): void {
    this.taTimestamps = this.taTimestamps.filter(t => now - t <= this.TA_SCORE_MS);

    if (rollDev >  this.TA_ENTER_THR) this.taLastLeft  = now;
    if (rollDev < -this.TA_ENTER_THR) this.taLastRight = now;

    const bothRecent = (now - this.taLastLeft  < this.TA_WINDOW_MS) &&
                       (now - this.taLastRight < this.TA_WINDOW_MS) &&
                        this.taLastLeft > 0 && this.taLastRight > 0;

    if (bothRecent && (now - this.taLastEvent > this.TA_COOL_MS)) {
      this.taTimestamps.push(now);
      this.taLastEvent = now;
      this.taLastLeft  = 0;
      this.taLastRight = 0;
    }
  }

  // ── Snapshot helpers ──────────────────────────────────────────────────────

  private _movementState(now: number): MovementState {
    const recentNods = this.nodTimestamps.filter(t => now - t <= this.NOD_DISPLAY_MS);
    const recentSts  = this.stsTimestamps.filter(t => now - t <= this.STS_DISPLAY_MS);
    const recentTa   = this.taTimestamps.filter( t => now - t <= this.TA_DISPLAY_MS);

    // Priority: nod > side-to-side > tilt-adjust
    if (recentNods.length >= 1) return 'nodding';
    if (recentSts.length  >= 1) return 'side_to_side';
    if (recentTa.length   >= 1) return 'tilt_adjust';
    return 'none';
  }

  private _snapshot(now: number): HeadAnalysisOutput {
    const pitchDev = this.smoothPitch - this.baselinePitch;
    const yawDev   = this.smoothYaw   - this.baselineYaw;
    const rollDev  = this.smoothRoll  - this.baselineRoll;

    return {
      postureState:  this.currentPosture,
      turnState:     this.currentTurn,
      tiltState:     this.currentTilt,
      movementState: this._movementState(now),

      calibrating:   false,
      calibProgress: 1,

      rawPitch: this.rawPitch,
      rawYaw:   this.rawYaw,
      rawRoll:  this.rawRoll,

      pitch: this.smoothPitch,
      yaw:   this.smoothYaw,
      roll:  this.smoothRoll,

      baselinePitch: this.baselinePitch,
      baselineYaw:   this.baselineYaw,
      baselineRoll:  this.baselineRoll,

      pitchDev,
      yawDev,
      rollDev,

      nodCount:     this.nodTimestamps.filter(t => now - t <= this.NOD_SCORE_MS).length,
      stsCount:     this.stsTimestamps.filter(t => now - t <= this.STS_SCORE_MS).length,
      nodStateName: this.nodFSM,
    };
  }

  private _safeSnapshot(now: number, calibrating: boolean, calibProgress: number): HeadAnalysisOutput {
    return {
      postureState:  'stable',
      turnState:     'forward',
      tiltState:     'neutral',
      movementState: 'none',

      calibrating,
      calibProgress,

      rawPitch: this.rawPitch,
      rawYaw:   this.rawYaw,
      rawRoll:  this.rawRoll,

      pitch: this.smoothPitch,
      yaw:   this.smoothYaw,
      roll:  this.smoothRoll,

      baselinePitch: this.baselinePitch,
      baselineYaw:   this.baselineYaw,
      baselineRoll:  this.baselineRoll,

      pitchDev: 0,
      yawDev:   0,
      rollDev:  0,

      nodCount:     0,
      stsCount:     0,
      nodStateName: 'idle',
    };
  }

  // ── Public control API ────────────────────────────────────────────────────

  /** Trigger a fresh calibration (e.g. from a UI button). */
  recalibrate(): void {
    this.calibPitch = [];
    this.calibYaw   = [];
    this.calibRoll  = [];
    this.calibrated = false;
    this.baselinePitch = 0;
    this.baselineYaw   = 0;
    this.baselineRoll  = 0;
    this._resetClassifiers();
  }

  /** Full reset (used when tab becomes visible again). */
  reset(): void {
    this.recalibrate();
    this.smoothPitch = 0;
    this.smoothYaw   = 0;
    this.smoothRoll  = 0;
  }

  private _resetClassifiers(): void {
    this.droopEnteredAt = null;
    this.currentPosture = 'stable';
    this.turnSide       = null;
    this.turnEnteredAt  = null;
    this.currentTurn    = 'forward';
    this.tiltSide       = null;
    this.tiltEnteredAt  = null;
    this.currentTilt    = 'neutral';
    this.nodFSM         = 'idle';
    this.nodGated       = false;
    this.nodDescStart   = 0;
    this.nodPeakDev     = 0;
    this.nodVallStart   = 0;
    this.nodCoolStart   = 0;
    this.nodTimestamps  = [];
    this.stsLastLeft    = 0;
    this.stsLastRight   = 0;
    this.stsLastEvent   = 0;
    this.stsTimestamps  = [];
    this.taLastLeft     = 0;
    this.taLastRight    = 0;
    this.taLastEvent    = 0;
    this.taTimestamps   = [];
  }
}
