import type { FatigueMetrics } from '@/hooks/use-fatigue-engine';

export interface Reminder {
  id: string;
  category: 'posture' | 'eye' | 'break' | 'wellness';
  title: string;
  body: string;
  triggerWhen: (m: FatigueMetrics, sessionSecs: number) => boolean;
}

const REMINDERS: Reminder[] = [
  // ── Posture ──────────────────────────────────────────────────────────────
  {
    id: 'sit_straight',
    category: 'posture',
    title: 'Sit Straight',
    body: 'Sustained downward head tilt detected. Sit up and align your neck with your spine.',
    triggerWhen: (m) => m.postureState === 'sustained_droop' || m.movementState === 'nodding',
  },
  {
    id: 'lift_chin',
    category: 'posture',
    title: 'Lift Your Chin Slightly',
    body: 'Your head is drooping forward. Gently raise your chin to a neutral position.',
    triggerWhen: (m) => m.postureState === 'slight_droop',
  },
  {
    id: 'roll_shoulders',
    category: 'posture',
    title: 'Roll Your Shoulders Back',
    body: 'Extended screen time can tense your shoulders. Roll them back and down slowly.',
    triggerWhen: (m, secs) => secs > 30 * 60 && m.level !== 'focused',
  },

  // ── Eye ──────────────────────────────────────────────────────────────────
  {
    id: 'blink_eyes',
    category: 'eye',
    title: 'Blink and Relax Your Eyes',
    body: 'High eye-closure ratio detected. Blink slowly and fully a few times to refresh your vision.',
    triggerWhen: (m) => m.perclos > 20,
  },

  // ── Break ─────────────────────────────────────────────────────────────────
  {
    id: 'screen_break',
    category: 'break',
    title: 'Take a Short Screen Break',
    body: "You've been monitoring for a while. Look away from the screen and rest your eyes for 2 minutes.",
    triggerWhen: (_, secs) => secs > 45 * 60,
  },
  {
    id: 'stretch',
    category: 'break',
    title: 'Stretch for 30 Seconds',
    body: 'Fatigue is rising. Stand up, stretch your neck, shoulders and back.',
    triggerWhen: (m) => m.level === 'moderate' || m.level === 'high_risk',
  },

  // ── Wellness ──────────────────────────────────────────────────────────────
  {
    id: 'hydrate',
    category: 'wellness',
    title: 'Hydrate Soon',
    body: "Dehydration can worsen fatigue. Grab a glass of water before continuing.",
    triggerWhen: (m, secs) => secs > 60 * 60 && m.level !== 'focused',
  },
];

const COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes between the same reminder

class ReminderManager {
  private lastShownAt: Map<string, number> = new Map();
  private _active: Reminder | null = null;
  private listeners: Array<() => void> = [];

  evaluate(metrics: FatigueMetrics, sessionSecs: number, faceDetected: boolean): void {
    if (!faceDetected) return;

    const now = Date.now();

    // Find highest-priority triggered reminder that isn't on cooldown
    for (const reminder of REMINDERS) {
      const lastShown = this.lastShownAt.get(reminder.id) ?? 0;
      if (now - lastShown < COOLDOWN_MS) continue;
      if (!reminder.triggerWhen(metrics, sessionSecs)) continue;

      this._active = reminder;
      this.lastShownAt.set(reminder.id, now);
      this.emit();
      return;
    }
  }

  dismiss() {
    this._active = null;
    this.emit();
  }

  get active(): Reminder | null {
    return this._active;
  }

  /** For test: reset all cooldowns */
  resetCooldowns() {
    this.lastShownAt.clear();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter(l => l !== fn); };
  }

  private emit() {
    this.listeners.forEach(fn => fn());
  }
}

export const reminderManager = new ReminderManager();
