/**
 * no-face-manager.ts — Tracks user absence from the camera view.
 *
 * State machine:
 *   present → checking  (face disappears)
 *   checking → away     (still absent after GRACE_MS)
 *   checking → present  (quick return — no break recorded)
 *   away → present      (return from real absence — break classified)
 *
 * The manager is a pure singleton; it has no React dependencies.
 * Call update() at ~1 Hz from a stable interval in FatigueContext.
 */

export type NoFacePhase = 'present' | 'checking' | 'away';
export type BreakType   = 'micro' | 'short' | 'break' | 'recovery';

export interface BreakSummary {
  durationSecs:    number;
  type:            BreakType;
  scoreAtLeave:    number;
  levelAtLeave:    string;
  wasHighFatigue:  boolean;
  suggestedDecayPts: number;  // informational — how much fatigue likely reduced
  message:         string;
  submessage:      string;
}

// ── Thresholds ─────────────────────────────────────────────────────────────
const GRACE_MS  = 3_000;  // absence must last this long before entering 'away'
const MICRO_S   = 30;     // < 30 s  → micro-break
const SHORT_S   = 180;    // < 3 min → short break
const LONG_S    = 600;    // < 10 min → break; ≥ 10 min → recovery

// Points of fatigue reduction awarded per break type (informational)
const DECAY: Record<BreakType, number> = {
  micro:    0,
  short:    8,
  break:    20,
  recovery: 35,
};

type Listener = () => void;

// ── Manager ────────────────────────────────────────────────────────────────
class NoFaceManager {
  private _phase: NoFacePhase = 'present';
  private _goneAt  = 0;   // when face first disappeared
  private _awayAt  = 0;   // when we officially declared 'away'
  private _scoreAtLeave = 0;
  private _levelAtLeave = 'focused';
  private _lastBreakSummary: BreakSummary | null = null;
  private listeners: Listener[] = [];

  /**
   * Call at ~1 Hz with the current face-detection flag and fatigue state.
   */
  update(faceDetected: boolean, score: number, level: string): void {
    const now = Date.now();

    if (faceDetected) {
      if (this._phase === 'away') {
        // Real return — classify the break
        const durationSecs = Math.max(0, Math.round((now - this._awayAt) / 1000));
        this._lastBreakSummary = this._classify(durationSecs);
        this._resetAbsenceTracking();
        this._phase = 'present';
        this._notify();
      } else if (this._phase === 'checking') {
        // Quick return within grace period — not a real break
        this._resetAbsenceTracking();
        this._phase = 'present';
        this._notify();
      }
      // else: already present — nothing to do
    } else {
      if (this._phase === 'present') {
        // Face just disappeared — start grace period
        this._phase = 'checking';
        this._goneAt = now;
        this._scoreAtLeave = score;
        this._levelAtLeave = level;
        this._notify();
      } else if (this._phase === 'checking') {
        if (now - this._goneAt >= GRACE_MS) {
          // Grace expired — officially away
          this._phase = 'away';
          this._awayAt = now;
          this._notify();
        }
        // else: still in grace period — wait
      } else if (this._phase === 'away') {
        // Still away — notify so UI timer can tick
        this._notify();
      }
    }
  }

  private _classify(durationSecs: number): BreakSummary {
    const type: BreakType =
      durationSecs < MICRO_S ? 'micro' :
      durationSecs < SHORT_S ? 'short' :
      durationSecs < LONG_S  ? 'break' : 'recovery';

    const wasHighFatigue =
      this._scoreAtLeave >= 76 ||
      this._levelAtLeave === 'high_risk';

    const decay = DECAY[type];

    let message    = '';
    let submessage = '';

    switch (type) {
      case 'micro':
        message    = 'Welcome back';
        submessage = 'Brief absence — fatigue state unchanged.';
        break;
      case 'short':
        message    = 'Short break detected';
        submessage = wasHighFatigue
          ? 'Fatigue reduced slightly. A longer break would help more.'
          : `Fatigue eased by ~${decay} pts — good job stepping away.`;
        break;
      case 'break':
        message    = 'Good break taken';
        submessage = wasHighFatigue
          ? `Strong recovery detected — fatigue reduced by ~${decay} pts.`
          : `Nice break — fatigue reduced by ~${decay} pts.`;
        break;
      case 'recovery':
        message    = 'Full recovery break';
        submessage = `Extended rest — fatigue reduced by ~${decay} pts. You should feel refreshed.`;
        break;
    }

    return {
      durationSecs,
      type,
      scoreAtLeave:      this._scoreAtLeave,
      levelAtLeave:      this._levelAtLeave,
      wasHighFatigue,
      suggestedDecayPts: decay,
      message,
      submessage,
    };
  }

  private _resetAbsenceTracking(): void {
    this._goneAt = 0;
    this._awayAt = 0;
  }

  // ── Accessors ─────────────────────────────────────────────────────────────

  get phase(): NoFacePhase { return this._phase; }

  get awayDurationSecs(): number {
    if (this._phase !== 'away' || this._awayAt === 0) return 0;
    return Math.max(0, Math.round((Date.now() - this._awayAt) / 1000));
  }

  get scoreAtLeave(): number  { return this._scoreAtLeave; }
  get levelAtLeave(): string  { return this._levelAtLeave; }
  get lastBreakSummary(): BreakSummary | null { return this._lastBreakSummary; }

  clearBreakSummary(): void {
    this._lastBreakSummary = null;
    this._notify();
  }

  // ── Pub/sub ───────────────────────────────────────────────────────────────

  subscribe(fn: Listener): () => void {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter(l => l !== fn); };
  }

  private _notify(): void {
    this.listeners.forEach(fn => fn());
  }
}

export const noFaceManager = new NoFaceManager();
