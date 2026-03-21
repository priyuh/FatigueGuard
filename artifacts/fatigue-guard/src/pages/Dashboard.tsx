import React from 'react';
import { TopBar } from '@/components/TopBar';
import { WebcamFeed } from '@/components/WebcamFeed';
import { AlertBanner } from '@/components/AlertBanner';
import { FatigueGauge } from '@/components/FatigueGauge';
import { MetricsCards } from '@/components/MetricsCards';
import { SessionChart } from '@/components/SessionChart';
import { AlertHistory } from '@/components/AlertHistory';
import { PrivacyNotice } from '@/components/PrivacyNotice';
import { ModeInfoPanel } from '@/components/ModeInfoPanel';
import { StudySprintPanel } from '@/components/StudySprintPanel';
import { DebugPanel } from '@/components/DebugPanel';
import { useFatigue } from '@/lib/FatigueContext';

export default function Dashboard() {
  const { isDemoMode, isDebugMode, mode } = useFatigue();

  return (
    <div className="min-h-screen bg-background relative overflow-x-hidden selection:bg-primary/30">
      {/* Decorative Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-primary/10 blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] rounded-full bg-indigo-500/10 blur-[120px]" />
      </div>

      <TopBar />

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">

        {isDemoMode && (
          <div className="w-full bg-indigo-500/20 border border-indigo-500/50 text-indigo-200 p-3 rounded-lg text-center text-sm font-bold uppercase tracking-widest animate-pulse">
            Demo Mode — Simulating progressive fatigue scenario
          </div>
        )}

        {/* Top Row: Camera + Gauge */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 flex flex-col gap-4">
            <WebcamFeed />
            <AlertBanner />
          </div>
          <div className="lg:col-span-1 flex flex-col gap-4">
            <FatigueGauge />
          </div>
        </div>

        {/* Mode Info + Study Sprint (study only) */}
        <div className={`grid gap-6 ${mode === 'study' ? 'grid-cols-1 lg:grid-cols-3' : 'grid-cols-1'}`}>
          <div className={mode === 'study' ? 'lg:col-span-2' : ''}>
            <ModeInfoPanel />
          </div>
          {mode === 'study' && (
            <div className="lg:col-span-1">
              <StudySprintPanel />
            </div>
          )}
        </div>

        {/* Metric Cards */}
        <MetricsCards />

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
