import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ShieldAlert, AlertCircle, Coffee, Bell, BellOff } from 'lucide-react';
import { format } from 'date-fns';

const MODE_LABELS: Record<string, string> = {
  work: 'Work',
  study: 'Study',
  driving: 'Driving β',
  sleep: 'Sleep β',
};

export function AlertHistory() {
  const { alertHistory } = useFatigue();

  return (
    <Card className="p-6 glass-panel h-[300px] flex flex-col">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Alert History</h3>
          <p className="text-sm text-muted-foreground">Recent intervention triggers</p>
        </div>
        <div className="px-2.5 py-1 bg-secondary rounded-full text-xs font-medium text-secondary-foreground border border-white/5">
          {alertHistory.length} Total
        </div>
      </div>

      <ScrollArea className="flex-1 pr-4 -mr-4">
        {alertHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-2">
            <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mb-2">
              <ShieldAlert className="w-5 h-5 opacity-50" />
            </div>
            <span className="text-sm font-medium">No alerts yet</span>
            <span className="text-xs text-center">Session looking clean and focused.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {alertHistory.map((alert, i) => (
              <div
                key={alert.id || i}
                className="flex gap-3 items-start p-3 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 transition-colors"
              >
                {/* Severity icon */}
                <div className={`mt-0.5 shrink-0 ${
                  alert.type === 'urgent_high_risk' ? 'text-destructive' :
                  alert.type === 'moderate_break'   ? 'text-orange-500' : 'text-yellow-500'
                }`}>
                  {alert.type === 'urgent_high_risk' ? <ShieldAlert className="w-4 h-4" /> :
                   alert.type === 'moderate_break'   ? <Coffee      className="w-4 h-4" /> :
                                                       <AlertCircle  className="w-4 h-4" />}
                </div>

                <div className="min-w-0 flex-1">
                  {/* Header row */}
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-semibold truncate capitalize">
                        {alert.type.replace(/_/g, ' ')}
                      </span>
                      {alert.mode && (
                        <span className="shrink-0 text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-white/10 text-muted-foreground uppercase tracking-wide">
                          {MODE_LABELS[alert.mode] ?? alert.mode}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground shrink-0 font-mono">
                      {format(new Date(alert.timestamp), 'HH:mm:ss')}
                    </span>
                  </div>

                  {/* Recommendation */}
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {alert.recommendation}
                  </p>

                  {/* Footer row */}
                  <div className="flex items-center gap-3 mt-1">
                    <span className="text-[10px] text-muted-foreground/60">
                      Score: {alert.fatigueScore}
                    </span>
                    {alert.notificationSent !== undefined && (
                      <span className={`flex items-center gap-1 text-[10px] ${
                        alert.notificationSent ? 'text-cyan-400/70' : 'text-muted-foreground/40'
                      }`}>
                        {alert.notificationSent
                          ? <><Bell className="w-2.5 h-2.5" /> Notified</>
                          : <><BellOff className="w-2.5 h-2.5" /> No notification</>}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </Card>
  );
}
