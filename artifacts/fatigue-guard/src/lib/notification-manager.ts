export interface NotificationEvent {
  id: string;
  timestamp: number;
  title: string;
  body: string;
  delivered: boolean;
  mode: string;
  severity: 'mild' | 'moderate' | 'high';
}

export type NotificationPermissionState = 'default' | 'granted' | 'denied' | 'unsupported';

const NOTIFICATION_COOLDOWN_MS = 60_000;

class NotificationManager {
  private lastSentTime = 0;
  private _permission: NotificationPermissionState = 'default';
  private _history: NotificationEvent[] = [];
  private listeners: Array<() => void> = [];

  constructor() {
    if (!('Notification' in window)) {
      this._permission = 'unsupported';
    } else {
      this._permission = Notification.permission as NotificationPermissionState;
    }
  }

  get permission(): NotificationPermissionState {
    return this._permission;
  }

  get history(): NotificationEvent[] {
    return this._history;
  }

  get isSupported(): boolean {
    return this._permission !== 'unsupported';
  }

  get isGranted(): boolean {
    return this._permission === 'granted';
  }

  async requestPermission(): Promise<NotificationPermissionState> {
    if (!this.isSupported) return 'unsupported';
    if (this._permission === 'granted') return 'granted';

    try {
      const result = await Notification.requestPermission();
      this._permission = result as NotificationPermissionState;
      this.notify();
      return this._permission;
    } catch {
      this._permission = 'denied';
      this.notify();
      return 'denied';
    }
  }

  canSend(): boolean {
    return this.isGranted && Date.now() - this.lastSentTime >= NOTIFICATION_COOLDOWN_MS;
  }

  send(
    title: string,
    body: string,
    mode: string,
    severity: NotificationEvent['severity'],
    tag = 'fatigueguard'
  ): boolean {
    const event: NotificationEvent = {
      id: String(Date.now()),
      timestamp: Date.now(),
      title,
      body,
      delivered: false,
      mode,
      severity,
    };

    if (this.canSend()) {
      try {
        const n = new Notification(title, {
          body,
          icon: '/favicon.ico',
          tag,
          renotify: true,
          requireInteraction: severity === 'high',
        });
        n.onclick = () => {
          window.focus();
          n.close();
        };
        event.delivered = true;
        this.lastSentTime = Date.now();
      } catch (e) {
        console.warn('[NotificationManager] Failed to show notification:', e);
      }
    }

    this._history = [event, ...this._history].slice(0, 50);
    this.notify();
    return event.delivered;
  }

  /** UNIX timestamp (ms) of last sent notification, or 0 if never sent */
  get lastSentAt(): number {
    return this.lastSentTime;
  }

  timeSinceLastNotification(): number {
    return this.lastSentTime ? Date.now() - this.lastSentTime : -1;
  }

  subscribe(fn: () => void) {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter(l => l !== fn); };
  }

  private notify() {
    this.listeners.forEach(fn => fn());
  }
}

// Singleton instance
export const notificationManager = new NotificationManager();
