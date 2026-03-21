import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useFatigueEngine, OperatingMode, FatigueMetrics } from '@/hooks/use-fatigue-engine';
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
  setMode: (mode: OperatingMode) => void;
  isDemoMode: boolean;
  setDemoMode: (val: boolean) => void;
  videoRef: React.RefObject<HTMLVideoElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  isReady: boolean;
  faceDetected: boolean;
  metrics: FatigueMetrics;
  activeAlert: Alert | null;
  dismissAlert: () => void;
  alertHistory: Alert[];
  sessionHistory: { time: string, score: number }[];
}

const FatigueContext = createContext<FatigueContextType | null>(null);

export function FatigueProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<OperatingMode>('work');
  const [isDemoMode, setDemoMode] = useState(false);
  const [activeAlert, setActiveAlert] = useState<Alert | null>(null);
  const [alertHistory, setAlertHistory] = useState<Alert[]>([]);
  const [sessionHistory, setSessionHistory] = useState<{ time: string, score: number }[]>([]);

  const { videoRef, canvasRef, state } = useFatigueEngine(mode, isDemoMode);
  const { isReady, faceDetected, metrics } = state;
  const { toast } = useToast();

  const saveEventMutation = useSaveSessionEvent();
  const lastAlertTime = useRef<number>(0);

  // Maintain chart history (last 10 minutes, updating every 2s)
  useEffect(() => {
    const interval = setInterval(() => {
      setSessionHistory(prev => {
        const nowStr = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const newHistory = [...prev, { time: nowStr, score: metrics.score }];
        if (newHistory.length > 300) newHistory.shift();
        return newHistory;
      });
    }, 2000);
    return () => clearInterval(interval);
  }, [metrics.score]);

  // Alert Manager Logic
  useEffect(() => {
    const now = Date.now();
    const cooldown = isDemoMode ? 8000 : 30000;
    if (now - lastAlertTime.current < cooldown) return;

    let newAlert: Alert | null = null;
    const baseId = Date.now().toString();
    const isoTime = new Date().toISOString();

    if (metrics.level === 'high_risk') {
      newAlert = {
        id: baseId,
        timestamp: isoTime,
        type: 'urgent_high_risk',
        message: 'High fatigue risk detected!',
        recommendation: 'Please stop activities immediately. Take a 15 minute break or rest your eyes.',
        fatigueScore: metrics.score,
      };
    } else if (metrics.level === 'moderate') {
      newAlert = {
        id: baseId,
        timestamp: isoTime,
        type: 'moderate_break',
        message: 'Moderate fatigue detected.',
        recommendation: 'Consider taking a short break, standing up, and hydrating.',
        fatigueScore: metrics.score,
      };
    } else if (metrics.level === 'mild' && metrics.score > 40) {
      newAlert = {
        id: baseId,
        timestamp: isoTime,
        type: 'subtle_warning',
        message: 'Early signs of fatigue.',
        recommendation: 'Take a moment to look away from the screen and stretch.',
        fatigueScore: metrics.score,
      };
    }

    if (newAlert) {
      setActiveAlert(newAlert);
      // Accumulate into persistent local history
      setAlertHistory(prev => [newAlert!, ...prev]);
      lastAlertTime.current = now;

      // Save to backend
      saveEventMutation.mutate({
        data: {
          timestamp: isoTime,
          fatigueScore: metrics.score,
          fatigueLevel: metrics.level,
          blinkRate: metrics.blinkRate,
          perclos: metrics.perclos,
          yawnCount: metrics.yawnCount,
          headNodCount: metrics.headNodCount,
          alertTriggered: true,
          alertType: newAlert.type,
          recommendation: newAlert.recommendation,
          mode,
        }
      });

      toast({
        title: newAlert.message,
        description: newAlert.recommendation,
        variant: newAlert.type === 'urgent_high_risk' ? 'destructive' : 'default',
      });
    }
  }, [metrics.score, metrics.level, isDemoMode, mode, toast]);

  // Periodic Backend Sync (Every 15s)
  useEffect(() => {
    const interval = setInterval(() => {
      if (!faceDetected && !isDemoMode) return;

      saveEventMutation.mutate({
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
        }
      });
    }, 15000);
    return () => clearInterval(interval);
  }, [metrics, faceDetected, isDemoMode, mode]);

  const dismissAlert = () => setActiveAlert(null);

  return (
    <FatigueContext.Provider value={{
      mode, setMode,
      isDemoMode, setDemoMode,
      videoRef, canvasRef,
      isReady, faceDetected, metrics,
      activeAlert, dismissAlert,
      alertHistory,
      sessionHistory,
    }}>
      {children}
    </FatigueContext.Provider>
  );
}

export function useFatigue() {
  const ctx = useContext(FatigueContext);
  if (!ctx) throw new Error("useFatigue must be used within a FatigueProvider");
  return ctx;
}
