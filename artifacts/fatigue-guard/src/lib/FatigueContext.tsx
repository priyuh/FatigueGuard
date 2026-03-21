import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useFatigueEngine, OperatingMode, FatigueMetrics } from '@/hooks/use-fatigue-engine';
import { getModeConfig } from '@/lib/mode-config';
import { useSaveSessionEvent } from '@workspace/api-client-react';
import { useToast } from '@/hooks/use-toast';

export interface Alert {
  id: string;
  timestamp: string;
  type: 'subtle_warning' | 'moderate_break' | 'urgent_high_risk';
  message: string;
  recommendation: string;
  fatigueScore: number;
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
  sprintDuration: number | null;   // chosen sprint in seconds, null = no sprint
  setSprintDuration: (d: number | null) => void;
  sprintRemaining: number | null;  // countdown in seconds, null = not running
  startSprint: () => void;
  stopSprint: () => void;
}

const FatigueContext = createContext<FatigueContextType | null>(null);

export function FatigueProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode]         = useState<OperatingMode>('work');
  const [isDemoMode, setDemoMode] = useState(false);
  const [isDebugMode, setDebugMode] = useState(false);
  const [activeAlert, setActiveAlert] = useState<Alert | null>(null);
  const [alertHistory, setAlertHistory] = useState<Alert[]>([]);
  const [sessionHistory, setSessionHistory] = useState<{ time: string; score: number }[]>([]);
  const [sprintDuration, setSprintDuration] = useState<number | null>(25 * 60);
  const [sprintRemaining, setSprintRemaining] = useState<number | null>(null);

  const { videoRef, canvasRef, state } = useFatigueEngine(mode, isDemoMode);
  const { isReady, faceDetected, isTabVisible, metrics } = state;
  const { toast } = useToast();
  const saveEvent = useSaveSessionEvent();
  const lastAlertTime = useRef(0);
  const sprintIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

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
    if (!isTabVisible && !isDemoMode) return;

    const now = Date.now();
    const cooldown = isDemoMode ? 8000 : 30000;
    if (now - lastAlertTime.current < cooldown) return;

    const cfg = getModeConfig(mode);
    let alertType: Alert['type'] | null = null;
    let message = '';
    let recommendation = '';

    if (metrics.level === 'high_risk') {
      alertType = 'urgent_high_risk';
      message = cfg.alertMessages.high;
      recommendation = cfg.recommendations.high;
    } else if (metrics.level === 'moderate') {
      alertType = 'moderate_break';
      message = cfg.alertMessages.moderate;
      recommendation = cfg.recommendations.moderate;
    } else if (metrics.level === 'mild' && metrics.score > 40) {
      alertType = 'subtle_warning';
      message = cfg.alertMessages.mild;
      recommendation = cfg.recommendations.mild;
    }

    if (!alertType) return;

    const newAlert: Alert = {
      id: String(now),
      timestamp: new Date().toISOString(),
      type: alertType,
      message,
      recommendation,
      fatigueScore: metrics.score,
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

    toast({
      title: message,
      description: recommendation,
      variant: alertType === 'urgent_high_risk' ? 'destructive' : 'default',
    });
  }, [metrics.score, metrics.level, isDemoMode, isTabVisible, mode]);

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
