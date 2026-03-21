export type MonitoringState = 'active' | 'background_limited' | 'paused';

export interface MonitoringStatus {
  state: MonitoringState;
  label: string;
  detail: string;
  isTabVisible: boolean;
  isWindowFocused: boolean;
  isCameraActive: boolean;
}

type Listener = (status: MonitoringStatus) => void;

class MonitoringController {
  private _isTabVisible = !document.hidden;
  private _isWindowFocused = document.hasFocus();
  private _isCameraActive = false;
  private listeners: Listener[] = [];

  constructor() {
    document.addEventListener('visibilitychange', () => {
      this._isTabVisible = !document.hidden;
      this.emit();
    });
    window.addEventListener('focus', () => {
      this._isWindowFocused = true;
      this.emit();
    });
    window.addEventListener('blur', () => {
      this._isWindowFocused = false;
      this.emit();
    });
  }

  setCameraActive(active: boolean) {
    this._isCameraActive = active;
    this.emit();
  }

  get isTabVisible()    { return this._isTabVisible; }
  get isWindowFocused() { return this._isWindowFocused; }
  get isCameraActive()  { return this._isCameraActive; }

  get state(): MonitoringState {
    if (!this._isCameraActive) return 'paused';
    if (!this._isTabVisible)   return 'background_limited';
    return 'active';
  }

  get status(): MonitoringStatus {
    const s = this.state;
    let label = 'Active Monitoring';
    let detail = 'Full real-time analysis running.';

    if (s === 'background_limited') {
      label = 'Background Monitoring (Limited)';
      detail = 'Tab inactive — webcam analysis is paused by browser. Last known state preserved.';
    } else if (s === 'paused') {
      label = 'Paused';
      detail = 'Camera not active or initialising.';
    }

    return {
      state: s,
      label,
      detail,
      isTabVisible: this._isTabVisible,
      isWindowFocused: this._isWindowFocused,
      isCameraActive: this._isCameraActive,
    };
  }

  subscribe(fn: Listener): () => void {
    this.listeners.push(fn);
    return () => { this.listeners = this.listeners.filter(l => l !== fn); };
  }

  private emit() {
    this.listeners.forEach(fn => fn(this.status));
  }
}

export const monitoringController = new MonitoringController();
