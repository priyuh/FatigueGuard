/**
 * alert-sound.ts — Programmatic alert tone generator.
 *
 * Uses the Web Audio API to synthesise tones in-browser with no external files.
 *
 * Browser autoplay policy: AudioContext starts in "suspended" state until a
 * user gesture (click, keypress) occurs. The module registers a one-time
 * listener to resume the context on first interaction. If no gesture has
 * occurred yet, play() returns false silently — the caller should handle this
 * gracefully (e.g. retry after the next user click).
 *
 * Tones:
 *   'warn'  → single 600 Hz sine, 250 ms (moderate fatigue)
 *   'high'  → double 880 Hz burst, 180 ms each (high-risk fatigue)
 *
 * Mute preference is persisted to localStorage ('fg-sound-muted').
 */

export type AlertSoundLevel = 'warn' | 'high';

type Listener = () => void;

class AlertSoundManager {
  private ctx: AudioContext | null = null;
  private _muted: boolean;
  private _audioUnlocked = false;
  private _lastPlayedAt = 0;
  private listeners: Listener[] = [];

  constructor() {
    this._muted =
      typeof localStorage !== 'undefined' &&
      localStorage.getItem('fg-sound-muted') === 'true';

    // Register one-time listeners to unlock AudioContext on first user gesture.
    // Modern browsers block audio until the user interacts with the page.
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this._initCtx();
        this._audioUnlocked = true;
        this._notify();
        document.removeEventListener('click', unlock);
        document.removeEventListener('keydown', unlock);
      };
      document.addEventListener('click', unlock, { passive: true });
      document.addEventListener('keydown', unlock, { passive: true });
    }
  }

  private _initCtx(): AudioContext | null {
    try {
      if (!this.ctx) this.ctx = new AudioContext();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch {
      return null;
    }
  }

  private _tone(freq: number, durationSec: number, delaySec = 0, vol = 0.35): void {
    const ctx = this._initCtx();
    if (!ctx) return;

    const osc  = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const t = ctx.currentTime + delaySec;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.015);               // fast attack
    gain.gain.exponentialRampToValueAtTime(0.001, t + durationSec);  // natural decay

    osc.start(t);
    osc.stop(t + durationSec + 0.02);
  }

  /**
   * Play an alert tone.
   * @returns true if the sound was scheduled; false if muted or audio never
   * unlocked (i.e. no user gesture has occurred yet on this page).
   *
   * Note: we trust `_audioUnlocked` rather than checking `ctx.state === 'suspended'`
   * because resume() is async — the state can still read as 'suspended' for a
   * brief moment after the user gesture fires, which would cause a false negative.
   * Once the gesture has occurred, WebAudio will schedule queued nodes correctly.
   */
  play(level: AlertSoundLevel): boolean {
    if (this._muted) return false;
    if (!this._audioUnlocked) return false;

    const ctx = this._initCtx();
    if (!ctx) return false;

    // Ensure the context is running; if it's still transitioning from a gesture,
    // resume it again (no-op if already running).
    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
    }

    if (level === 'warn') {
      this._tone(600, 0.25);
    } else {
      // Two short urgent bursts
      this._tone(880, 0.18, 0);
      this._tone(880, 0.18, 0.28);
    }

    this._lastPlayedAt = Date.now();
    this._notify(); // update debug panel timestamp in real time
    return true;
  }

  get muted()          { return this._muted; }
  get audioUnlocked()  { return this._audioUnlocked; }
  get lastPlayedAt()   { return this._lastPlayedAt; }

  toggleMute(): void {
    this._muted = !this._muted;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('fg-sound-muted', String(this._muted));
    }
    this._notify();
  }

  subscribe(fn: Listener): () => void {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter(l => l !== fn); };
  }

  private _notify(): void {
    this.listeners.forEach(l => l());
  }
}

export const alertSoundManager = new AlertSoundManager();
