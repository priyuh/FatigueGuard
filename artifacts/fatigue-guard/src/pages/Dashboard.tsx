import React, { useState } from 'react';
import { TopBar }               from '@/components/TopBar';
import { WebcamFeed }           from '@/components/WebcamFeed';
import { AlertBanner }          from '@/components/AlertBanner';
import { FatigueGauge }         from '@/components/FatigueGauge';
import { MetricsCards }         from '@/components/MetricsCards';
import { SessionChart }         from '@/components/SessionChart';
import { AlertHistory }         from '@/components/AlertHistory';
import { PrivacyNotice }        from '@/components/PrivacyNotice';
import { ModeInfoPanel }        from '@/components/ModeInfoPanel';
import { StudySprintPanel }     from '@/components/StudySprintPanel';
import { DebugPanel }           from '@/components/DebugPanel';
import { SleepModePanel }       from '@/components/SleepModePanel';
import { DrivingModePanel }     from '@/components/DrivingModePanel';
import { WellnessNudgeCard }    from '@/components/WellnessNudgeCard';
import { NoFaceBanner }        from '@/components/NoFaceBanner';
import { UserSettingsPanel }   from '@/components/UserSettingsPanel';
import { useFatigue }           from '@/lib/FatigueContext';

export default function Dashboard() {
  const { isDemoMode, isDebugMode, mode, monitoringStatus } = useFatigue();
  const { state: monState, detail: monDetail } = monitoringStatus;
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background relative overflow-x-hidden selection:bg-primary/30">
      {/* Decorative Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className={`absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full blur-[120px] ${
          mode === 'driving' ? 'bg-orange-500/10' :
          mode === 'sleep'   ? 'bg-indigo-500/10' :
          'bg-primary/10'
        }`} />
        <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] rounded-full bg-indigo-500/10 blur-[120px]" />
      </div>

      <TopBar onSettingsOpen={() => setSettingsOpen(true)} />
      {settingsOpen && <UserSettingsPanel onClose={() => setSettingsOpen(false)} />}

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">

        {/* Demo mode banner */}
        {isDemoMode && (
          <div className="w-full bg-indigo-500/20 border border-indigo-500/50 text-indigo-200 p-3 rounded-lg text-center text-sm font-bold uppercase tracking-widest animate-pulse">
            Demo Mode — Simulating progressive fatigue scenario
          </div>
        )}

        {/* Background-monitoring notice when tab is not active */}
        {monState === 'background_limited' && (
          <div className="w-full flex items-center gap-3 bg-amber-500/10 border border-amber-500/30 text-amber-300 p-3 rounded-lg text-sm">
            <span className="shrink-0 font-bold uppercase text-[11px] tracking-widest px-2 py-0.5 rounded bg-amber-500/20">
              Notice
            </span>
            <span>{monDetail}</span>
          </div>
        )}

        {/* Top Row: Camera + Gauge */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Left column: Mode info → Camera → Alert */}
          <div className="lg:col-span-2 flex flex-col gap-4">
            <ModeInfoPanel />
            <WebcamFeed />
            <AlertBanner />
            <NoFaceBanner />
          </div>

          {/* Right column: Score gauge + (study) sprint timer */}
          <div className="lg:col-span-1 flex flex-col gap-4">
            <FatigueGauge />
            {mode === 'study' && <StudySprintPanel />}
          </div>
        </div>

        {/* Mode-specific panels */}
        {mode === 'driving' && <DrivingModePanel />}
        {mode === 'sleep'   && <SleepModePanel />}

        {/* Metric Cards */}
        <MetricsCards />

        {/* Wellness nudge (shown when a reminder is active) */}
        <WellnessNudgeCard />

        {/* Charts + History */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2">
            <SessionChart />
          </div>
          <div className="lg:col-span-1">
            <AlertHistory />
          </div>
        </div>

        {/* Debug Panel (toggled) */}
        {isDebugMode && <DebugPanel />}

        <div className="pt-4">
          <PrivacyNotice />
        </div>
      </main>
    </div>
  );
}
