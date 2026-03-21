import { ema } from './math-utils';

// ─────────────────────────────────────────────────────────────────────────────
// Re-export everything from the new head-analyzer module.
// All consumers that import { PostureAnalyzer, PostureDebugInfo, PostureState … }
// from '@/lib/detectors' continue to work without changes.
// ─────────────────────────────────────────────────────────────────────────────
export type {
  PostureState,
  TurnState,
  TiltState,
  MovementState,
  NodFSMState,
  HeadAnalysisOutput as PostureDebugInfo,
} from './head-analyzer';

export { HeadAnalyzer as PostureAnalyzer, HeadAnalyzer } from './head-analyzer';

// ─────────────────────────────────────────────────────────────────────────────
// Yawn Detector — state machine (unchanged, reliable)
// ─────────────────────────────────────────────────────────────────────────────

export type YawnState = 'closed' | 'candidate' | 'confirmed' | 'cooldown';

export interface YawnDebugInfo {
  state:            YawnState;
  duration:         number;
  peak:             number;
  lastConfirmedMs:  number;
  confirmedCount:   number;
}

export class YawnDetector {
  private state: YawnState = 'closed';
  private openStartTime   = 0;
  private peakMAR         = 0;
  private lastConfirmedTime = 0;
  private confirmedCount  = 0;
  private justFiredEvent  = false;

  private readonly OPEN_THRESHOLD: number;
  private readonly PEAK_THRESHOLD: number;
  private readonly MIN_DURATION_MS = 1400;
  private readonly COOLDOWN_MS     = 8000;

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
          this.state   = 'closed';
          this.peakMAR = 0;
        } else {
          this.peakMAR = Math.max(this.peakMAR, mar);
          const duration = now - this.openStartTime;
          if (duration >= this.MIN_DURATION_MS && this.peakMAR >= this.PEAK_THRESHOLD) {
            this.state            = 'confirmed';
            this.lastConfirmedTime = now;
            this.confirmedCount++;
            this.justFiredEvent   = true;
          }
        }
        break;

      case 'confirmed':
        if (mar < this.OPEN_THRESHOLD) this.state = 'cooldown';
        break;

      case 'cooldown':
        if (now - this.lastConfirmedTime > this.COOLDOWN_MS) {
          this.state   = 'closed';
          this.peakMAR = 0;
        }
        break;
    }

    return this.justFiredEvent;
  }

  getDebugInfo(now: number): YawnDebugInfo {
    return {
      state:           this.state,
      duration:        this.state === 'candidate' ? now - this.openStartTime : 0,
      peak:            this.peakMAR,
      lastConfirmedMs: this.lastConfirmedTime,
      confirmedCount:  this.confirmedCount,
    };
  }

  reset() {
    this.state          = 'closed';
    this.openStartTime  = 0;
    this.peakMAR        = 0;
    this.confirmedCount = 0;
    this.justFiredEvent = false;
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
