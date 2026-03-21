import React, { createContext, useContext, useState, useEffect } from 'react';
import { useFatigueEngine, OperatingMode, FatigueMetrics } from '@/hooks/use-fatigue-engine';
import { useSaveSessionEvent } from '@workspace/api-client-react';
import { useToast } from '@/hooks/use-toast';

export interface Alert {
  id: string;
  timestamp: string;
  type: 'subtle_warning' | 'moderate_break' | 'urgent_high_risk';
  message: string;
  recommendation: string;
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
  sessionHistory: { time: string, score: number }[];
}

const FatigueContext = createContext<FatigueContextType | null>(null);

export function FatigueProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<OperatingMode>('work');
  const [isDemoMode, setDemoMode] = useState(false);
  const [activeAlert, setActiveAlert] = useState<Alert | null>(null);
  const [sessionHistory, setSessionHistory] = useState<{ time: string, score: number }[]>([]);
  
  const { videoRef, canvasRef, state } = useFatigueEngine(mode, isDemoMode);
  const { isReady, faceDetected, metrics } = state;
  const { toast } = useToast();
  
  const saveEventMutation = useSaveSessionEvent();
  const lastAlertTime = React.useRef<number>(0);

  // Maintain chart history (last 10 minutes = 600 seconds, updating every 2s for chart brevity)
  useEffect(() => {
    const interval = setInterval(() => {
      setSessionHistory(prev => {
        const nowStr = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute:'2-digit', second:'2-digit' });
        const newHistory = [...prev, { time: nowStr, score: metrics.score }];
        if (newHistory.length > 300) newHistory.shift(); // Keep last 10 mins (at 2s intervals)
        return newHistory;
      });
    }, 2000);
    return () => clearInterval(interval);
  }, [metrics.score]);

  // Alert Manager Logic
  useEffect(() => {
    const now = Date.now();
    // 30s cooldown between alerts
    if (now - lastAlertTime.current < 30000 && !isDemoMode) return;
    if (isDemoMode && now - lastAlertTime.current < 8000) return; // Faster alerts in demo

    let newAlert: Alert | null = null;
    const baseId = Date.now().toString();
    const isoTime = new Date().toISOString();

    if (metrics.level === 'high_risk') {
      newAlert = {
        id: baseId,
        timestamp: isoTime,
        type: 'urgent_high_risk',
        message: 'High fatigue risk detected!',
        recommendation: 'Please stop activities immediately. Take a 15 minute break or rest your eyes.'
      };
    } else if (metrics.level === 'moderate') {
      newAlert = {
        id: baseId,
        timestamp: isoTime,
        type: 'moderate_break',
        message: 'Moderate fatigue detected.',
        recommendation: 'Consider taking a short break, standing up, and hydrating.'
      };
    } else if (metrics.level === 'mild' && metrics.score > 40) { // Only alert on upper end of mild
      newAlert = {
        id: baseId,
        timestamp: isoTime,
        type: 'subtle_warning',
        message: 'Early signs of fatigue.',
        recommendation: 'Take a moment to look away from the screen and stretch.'
      };
    }

    if (newAlert) {
      setActiveAlert(newAlert);
      lastAlertTime.current = now;
      
      // Auto-save event when alert triggers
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
          mode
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
      // Don't spam empty events if not monitoring properly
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
          mode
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
      sessionHistory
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
