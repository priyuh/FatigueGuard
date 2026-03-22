import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useFatigueEngine, OperatingMode, FatigueMetrics } from '@/hooks/use-fatigue-engine';
import { getModeConfig } from '@/lib/mode-config';
import { useSaveSessionEvent } from '@workspace/api-client-react';
import { useToast } from '@/hooks/use-toast';
import { notificationManager, NotificationPermissionState } from '@/lib/notification-manager';
import { monitoringController, MonitoringState, MonitoringStatus } from '@/lib/monitoring-controller';
import { reminderManager, Reminder } from '@/lib/reminder-manager';
import { alertSoundManager } from '@/lib/alert-sound';
import { noFaceManager, NoFacePhase, BreakSummary } from '@/lib/no-face-manager';

export interface Alert {
  id: string;
  timestamp: string;
  type: 'subtle_warning' | 'moderate_break' | 'urgent_high_risk';
  message: string;
  recommendation: string;
  fatigueScore: number;
  mode: OperatingMode;
  notificationSent: boolean;
}

interface FatigueContextType {
  mode: OperatingMode;
  setMode: (m: OperatingMode) => void;
  isDemoMode: boolean;
  setDemoMode: (v: boolean) => void;
  isDebugMode: boolean;
  setDebugMode: (v: boolean) => void;
  videoRef: React.RefObject<HTMLVideoElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  isReady: boolean;
  faceDetected: boolean;
  isTabVisible: boolean;
  metrics: FatigueMetrics;
  activeAlert: Alert | null;
  dismissAlert: () => void;
  alertHistory: Alert[];
  sessionHistory: { time: string; score: number }[];
  // Study sprint
  sprintDuration: number | null;
  setSprintDuration: (d: number | null) => void;
  sprintRemaining: number | null;
  startSprint: () => void;
  stopSprint: () => void;
  // Notifications
  notifPermission: NotificationPermissionState;
  requestNotifPermission: () => Promise<void>;
  lastNotifTime: number;
  // Wellness reminders
  activeReminder: Reminder | null;
  dismissReminder: () => void;
  // Monitoring state
  monitoringStatus: MonitoringStatus;
  // Manual recalibration
  recalibrate: () => void;
  // Alert sound
  isSoundMuted: boolean;
  toggleSoundMute: () => void;
  // High-fatigue modal
  isHighFatigueModalOpen: boolean;
  dismissHighFatigueModal: () => void;
  // No-face / break tracking
  noFacePhase: NoFacePhase;
  noFaceAwayDurationSecs: number;
  lastBreakSummary: BreakSummary | null;
  dismissBreakSummary: () => void;
}

const FatigueContext = createContext<FatigueContextType | null>(null);

export function FatigueProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode]           = useState<OperatingMode>('work');
  const [isDemoMode, setDemoMode] = useState(false);
  const [isDebugMode, setDebugMode] = useState(false);
  const [activeAlert, setActiveAlert] = useState<Alert | null>(null);
  const [alertHistory, setAlertHistory] = useState<Alert[]>([]);
  const [sessionHistory, setSessionHistory] = useState<{ time: string; score: number }[]>([]);
  const [sprintDuration, setSprintDuration] = useState<number | null>(25 * 60);
  const [sprintRemaining, setSprintRemaining] = useState<number | null>(null);
  const [activeReminder, setActiveReminder] = useState<Reminder | null>(null);

  // ── Alert sound ────────────────────────────────────────────────────────────
  const [isSoundMuted, setIsSoundMuted] = useState(alertSoundManager.muted);
  const prevSoundLevelRef   = useRef<'none' | 'warn' | 'high'>('none');
  const lastSoundPlayedRef  = useRef(0);
  const SOUND_COOLDOWN_MS   = 30_000; // min ms before replaying the same sound level

  // ── No-face / break tracking ───────────────────────────────────────────────
  const [noFacePhase, setNoFacePhase]                   = useState<NoFacePhase>(noFaceManager.phase);
  const [noFaceAwayDurationSecs, setNoFaceAwayDurationSecs] = useState(0);
  const [lastBreakSummary, setLastBreakSummary]         = useState<BreakSummary | null>(null);
  // Stable refs so the 1-Hz interval closure never captures stale values
  const faceDetectedRef = useRef(false);
  const nfScoreRef      = useRef(0);
  const nfLevelRef      = useRef('focused');
  const prevNfPhaseRef  = useRef<NoFacePhase>('present'); // to detect transitions

  // ── High-fatigue modal ─────────────────────────────────────────────────────
  const [isHighFatigueModalOpen, setIsHighFatigueModalOpen] = useState(false);
  const hfModalOpenRef       = useRef(false);    // stable ref to avoid stale closure
  const hfBeenBelowRef       = useRef(true);     // true = score was below threshold recently
  const hfDismissedAtRef     = useRef(0);        // timestamp of last dismissal
  const HF_THRESHOLD         = 75;
  const HF_CLEAR             = 65;               // hysteresis — must drop this low before re-arming
  const HF_REOPEN_COOLDOWN   = 10 * 60_000;      // 10 min before auto-reopen when score stays high

  // Notification state (sync from singleton + live Notification.permission check)
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(
    notificationManager.permission
  );
  // UNIX timestamp of last sent notification (0 = never)
  const [lastNotifTime, setLastNotifTime] = useState(notificationManager.lastSentAt);

  // Monitoring state (sync from singleton)
  const [monitoringStatus, setMonitoringStatus] = useState<MonitoringStatus>(
    monitoringController.status
  );

  const { videoRef, canvasRef, state, recalibrate } = useFatigueEngine(mode, isDemoMode);
  const { isReady, faceDetected, isTabVisible, metrics } = state;
  const { toast } = useToast();
  const saveEvent = useSaveSessionEvent();
  const lastAlertTime = useRef(0);
  const sprintIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sessionStartRef = useRef<number>(0);

  // Sync alert sound manager mute state
  useEffect(() => {
    return alertSoundManager.subscribe(() => {
      setIsSoundMuted(alertSoundManager.muted);
    });
  }, []);

  // ── No-face manager integration ────────────────────────────────────────────

  // Keep stable refs in sync with the latest values so the 1-Hz interval
  // always reads current data without being recreated on every change.
  useEffect(() => { faceDetectedRef.current = faceDetected; },   [faceDetected]);
  useEffect(() => { nfScoreRef.current      = metrics.score; },  [metrics.score]);
  useEffect(() => { nfLevelRef.current      = metrics.level; },  [metrics.level]);

  // 1-Hz tick: drives the no-face state machine
  useEffect(() => {
    const iv = setInterval(() => {
      noFaceManager.update(
        faceDetectedRef.current,
        nfScoreRef.current,
        nfLevelRef.current,
      );
    }, 1000);
    return () => clearInterval(iv);
  }, []); // stable — never recreated

  // Subscribe to no-face manager and sync React state
  const notifPermissionRef = useRef<NotificationPermissionState>('default');
  const modeRef            = useRef<OperatingMode>('work');
  useEffect(() => { notifPermissionRef.current = notifPermission; }, [notifPermission]);
  useEffect(() => { modeRef.current = mode; }, [mode]);

  useEffect(() => {
    return noFaceManager.subscribe(() => {
      const phase   = noFaceManager.phase;
      const summary = noFaceManager.lastBreakSummary;
      const prevPhase = prevNfPhaseRef.current;

      setNoFacePhase(phase);
      setNoFaceAwayDurationSecs(noFaceManager.awayDurationSecs);
      setLastBreakSummary(summary);

      // Detect the away→present transition to show feedback
      if (prevPhase === 'away' && phase === 'present' && summary) {
        if (summary.type !== 'micro') {
          toast({ title: summary.message, description: summary.submessage });
        }
        // Browser notification if user had high fatigue when they left
        if (summary.wasHighFatigue && notifPermissionRef.current === 'granted') {
          notificationManager.send(
            'FatigueGuard: Break Complete',
            `You took a ${summary.type.replace('_', ' ')} break. ${summary.submessage}`,
            modeRef.current,
            summary.type === 'recovery' || summary.type === 'break' ? 'moderate' : 'mild',
            'fatigueguard-break',
          );
        }
      }

      prevNfPhaseRef.current = phase;
    });
  }, []); // stable — toast and notificationManager are stable references

  // ── Sound + high-fatigue modal trigger ─────────────────────────────────────
  // Runs every time the score or level changes.
  // Sound fires on upward level crossings (or same-level cooldown elapsed).
  // Modal fires when score first crosses 75 from below; re-arms after score
  // drops below HF_CLEAR, then rises above HF_THRESHOLD again, OR after
  // HF_REOPEN_COOLDOWN ms has elapsed since the last dismissal.
  //
  // IMPORTANT: hfModalOpenRef is updated SYNCHRONOUSLY here (not via a
  // separate effect) to avoid a one-render lag that would cause double-opens.
  useEffect(() => {
    if (!faceDetected && !isDemoMode) return;

    const score = metrics.score;
    const level = metrics.level;
    const now   = Date.now();

    // ── Sound ──────────────────────────────────────────────────────────────
    const soundLevel: 'none' | 'warn' | 'high' =
      level === 'high_risk' ? 'high' :
      level === 'moderate'  ? 'warn' : 'none';

    const prevLevel = prevSoundLevelRef.current;
    const ord = (l: string) => l === 'high' ? 2 : l === 'warn' ? 1 : 0;
    const goingUp      = ord(soundLevel) > ord(prevLevel);
    const cooldownDone = soundLevel !== 'none' &&
                         soundLevel === prevLevel &&
                         now - lastSoundPlayedRef.current > SOUND_COOLDOWN_MS;

    if (soundLevel !== 'none' && (goingUp || cooldownDone)) {
      const played = alertSoundManager.play(soundLevel);
      if (played) lastSoundPlayedRef.current = now;
    }
    prevSoundLevelRef.current = soundLevel;

    // ── Modal ──────────────────────────────────────────────────────────────
    if (score > HF_THRESHOLD) {
      if (hfBeenBelowRef.current) {
        // First crossing above threshold — open immediately.
        // Sync ref synchronously so the next effect run sees it as open.
        setIsHighFatigueModalOpen(true);
        hfModalOpenRef.current = true;
        hfBeenBelowRef.current = false;
      } else if (!hfModalOpenRef.current) {
        // Modal was dismissed while score is still high.
        // Only reopen once the cooldown has elapsed (and was actually dismissed,
        // i.e. hfDismissedAtRef > 0 — guards against the 0-epoch false positive).
        if (hfDismissedAtRef.current > 0 &&
            now - hfDismissedAtRef.current > HF_REOPEN_COOLDOWN) {
          setIsHighFatigueModalOpen(true);
          hfModalOpenRef.current = true;
        }
      }
    } else if (score < HF_CLEAR) {
      // Score returned to safe zone — re-arm for the next crossing.
      hfBeenBelowRef.current = true;
    }
  }, [metrics.score, metrics.level, faceDetected, isDemoMode]);

  // Sync notification manager state
  useEffect(() => {
    return notificationManager.subscribe(() => {
      setNotifPermission(notificationManager.permission);
      setLastNotifTime(notificationManager.lastSentAt);
    });
  }, []);

  // Periodically re-check the real browser permission in case user changed it in settings
  useEffect(() => {
    const iv = setInterval(() => {
      if ('Notification' in window) {
        const live = Notification.permission as NotificationPermissionState;
        setNotifPermission(prev => (prev !== live ? live : prev));
      }
    }, 3000);
    return () => clearInterval(iv);
  }, []);

  // Sync monitoring controller state
  useEffect(() => {
    return monitoringController.subscribe(status => {
      setMonitoringStatus(status);
    });
  }, []);

  // Update monitoring controller when camera becomes ready
  useEffect(() => {
    monitoringController.setCameraActive(isReady);
    if (isReady && sessionStartRef.current === 0) {
      sessionStartRef.current = Date.now();
    }
  }, [isReady]);

  // Subscribe to reminder manager updates
  useEffect(() => {
    return reminderManager.subscribe(() => {
      setActiveReminder(reminderManager.active);
    });
  }, []);

  // Evaluate wellness reminders every 10 s
  useEffect(() => {
    const iv = setInterval(() => {
      if (!faceDetected && !isDemoMode) return;
      const sessionSecs = sessionStartRef.current > 0
        ? Math.floor((Date.now() - sessionStartRef.current) / 1000)
        : 0;
      reminderManager.evaluate(metrics, sessionSecs, faceDetected || isDemoMode);
      // When a new reminder fires and notifications are granted, also push it as a notification
      if (reminderManager.active && notifPermission === 'granted') {
        notificationManager.send(
          `FatigueGuard Reminder: ${reminderManager.active.title}`,
          reminderManager.active.body,
          mode,
          'mild',
          'fatigueguard-reminder'
        );
      }
    }, 10_000);
    return () => clearInterval(iv);
  }, [faceDetected, isDemoMode, metrics, mode, notifPermission]);

  // Register service worker
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .catch(err => console.warn('[SW] Registration failed:', err));
    }
  }, []);

  // Session chart (every 2 s, up to 5 min)
  useEffect(() => {
    const iv = setInterval(() => {
      if (!isTabVisible && !isDemoMode) return;
      setSessionHistory(prev => {
        const t = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const next = [...prev, { time: t, score: metrics.score }];
        if (next.length > 150) next.shift();
        return next;
      });
    }, 2000);
    return () => clearInterval(iv);
  }, [metrics.score, isTabVisible, isDemoMode]);

  // Alert manager
  useEffect(() => {
    // Allow alerts in demo mode, or when face detected, regardless of tab visibility
    if (!faceDetected && !isDemoMode) return;

    const now = Date.now();
    const cooldown = isDemoMode ? 8000 : 30000;
    if (now - lastAlertTime.current < cooldown) return;

    const cfg = getModeConfig(mode);
    let alertType: Alert['type'] | null = null;
    let message = '';
    let recommendation = '';
    let notifMsg = '';

    if (metrics.level === 'high_risk') {
      alertType = 'urgent_high_risk';
      message = cfg.alertMessages.high;
      recommendation = cfg.recommendations.high;
      notifMsg = cfg.notificationMessages.high;
    } else if (metrics.level === 'moderate') {
      alertType = 'moderate_break';
      message = cfg.alertMessages.moderate;
      recommendation = cfg.recommendations.moderate;
      notifMsg = cfg.notificationMessages.moderate;
    } else if (metrics.level === 'mild' && metrics.score > 40) {
      alertType = 'subtle_warning';
      message = cfg.alertMessages.mild;
      recommendation = cfg.recommendations.mild;
      notifMsg = cfg.notificationMessages.mild;
    }

    if (!alertType) return;

    const severity = alertType === 'urgent_high_risk' ? 'high' : alertType === 'moderate_break' ? 'moderate' : 'mild';

    // Send browser notification (especially useful when tab is not visible)
    const notifTitle = `FatigueGuard${cfg.isBeta ? ` (${mode} Beta)` : ''}: ${severity === 'high' ? 'High Alert' : severity === 'moderate' ? 'Warning' : 'Reminder'}`;
    const notifSent = notificationManager.send(notifTitle, notifMsg, mode, severity);
    // lastNotifTime is kept in sync via the notificationManager subscriber

    const newAlert: Alert = {
      id: String(now),
      timestamp: new Date().toISOString(),
      type: alertType,
      message,
      recommendation,
      fatigueScore: metrics.score,
      mode,
      notificationSent: notifSent,
    };

    setActiveAlert(newAlert);
    setAlertHistory(prev => [newAlert, ...prev]);
    lastAlertTime.current = now;

    saveEvent.mutate({
      data: {
        timestamp: new Date().toISOString(),
        fatigueScore: metrics.score,
        fatigueLevel: metrics.level,
        blinkRate: metrics.blinkRate,
        perclos: metrics.perclos,
        yawnCount: metrics.yawnCount,
        headNodCount: metrics.headNodCount,
        alertTriggered: true,
        alertType,
        recommendation,
        mode,
      },
    });

    // Only show in-app toast when user is looking at the tab
    if (isTabVisible) {
      toast({
        title: message,
        description: recommendation,
        variant: alertType === 'urgent_high_risk' ? 'destructive' : 'default',
      });
    }
  }, [metrics.score, metrics.level, isDemoMode, faceDetected, isTabVisible, mode]);

  // Periodic backend sync (15 s)
  useEffect(() => {
    const iv = setInterval(() => {
      if (!faceDetected && !isDemoMode) return;
      if (!isTabVisible && !isDemoMode) return;
      saveEvent.mutate({
        data: {
          timestamp: new Date().toISOString(),
          fatigueScore: metrics.score,
          fatigueLevel: metrics.level,
          blinkRate: metrics.blinkRate,
          perclos: metrics.perclos,
          yawnCount: metrics.yawnCount,
          headNodCount: metrics.headNodCount,
          alertTriggered: false,
          mode,
        },
      });
    }, 15000);
    return () => clearInterval(iv);
  }, [metrics, faceDetected, isDemoMode, isTabVisible, mode]);

  // Study sprint countdown
  const startSprint = () => {
    if (sprintDuration === null) return;
    setSprintRemaining(sprintDuration);
    if (sprintIntervalRef.current) clearInterval(sprintIntervalRef.current);
    sprintIntervalRef.current = setInterval(() => {
      setSprintRemaining(prev => {
        if (prev === null || prev <= 1) {
          clearInterval(sprintIntervalRef.current!);
          toast({ title: 'Focus sprint complete!', description: 'Take a well-deserved break.' });
          return null;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const stopSprint = () => {
    if (sprintIntervalRef.current) clearInterval(sprintIntervalRef.current);
    setSprintRemaining(null);
  };

  const dismissAlert = () => setActiveAlert(null);

  const dismissHighFatigueModal = () => {
    setIsHighFatigueModalOpen(false);
    hfModalOpenRef.current = false;       // sync ref synchronously to prevent re-trigger
    hfDismissedAtRef.current = Date.now();
  };

  const toggleSoundMute = () => alertSoundManager.toggleMute();

  const dismissBreakSummary = () => {
    noFaceManager.clearBreakSummary();
    setLastBreakSummary(null);
  };

  const dismissReminder = () => {
    reminderManager.dismiss();
    setActiveReminder(null);
  };

  const requestNotifPermission = async () => {
    await notificationManager.requestPermission();
    setNotifPermission(notificationManager.permission);
  };

  return (
    <FatigueContext.Provider value={{
      mode, setMode,
      isDemoMode, setDemoMode,
      isDebugMode, setDebugMode,
      videoRef, canvasRef,
      isReady, faceDetected, isTabVisible, metrics,
      activeAlert, dismissAlert, alertHistory,
      sessionHistory,
      sprintDuration, setSprintDuration,
      sprintRemaining, startSprint, stopSprint,
      notifPermission, requestNotifPermission, lastNotifTime,
      activeReminder, dismissReminder,
      monitoringStatus,
      recalibrate,
      isSoundMuted,
      toggleSoundMute,
      isHighFatigueModalOpen,
      dismissHighFatigueModal,
      noFacePhase,
      noFaceAwayDurationSecs,
      lastBreakSummary,
      dismissBreakSummary,
    }}>
      {children}
    </FatigueContext.Provider>
  );
}

export function useFatigue() {
  const ctx = useContext(FatigueContext);
  if (!ctx) throw new Error('useFatigue must be used within FatigueProvider');
  return ctx;
}
