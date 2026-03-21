import React from 'react';
import { useGetSessionEvents } from '@workspace/api-client-react';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ShieldAlert, AlertCircle, Coffee, Clock } from 'lucide-react';
import { format } from 'date-fns';

export function AlertHistory() {
  const { data: events, isLoading } = useGetSessionEvents();

  // Filter only events that were alerts
  const alerts = events?.filter(e => e.alertTriggered) || [];

  return (
    <Card className="p-6 glass-panel h-[300px] flex flex-col">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-lg font-semibold">Alert History</h3>
          <p className="text-sm text-muted-foreground">Recent intervention triggers</p>
        </div>
        <div className="px-2.5 py-1 bg-secondary rounded-full text-xs font-medium text-secondary-foreground border border-white/5">
          {alerts.length} Total
        </div>
      </div>

      <ScrollArea className="flex-1 pr-4 -mr-4">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-2">
            <Clock className="w-6 h-6 animate-spin" />
            <span className="text-sm">Loading history...</span>
          </div>
        ) : alerts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground gap-2">
            <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mb-2">
              <ShieldAlert className="w-5 h-5 opacity-50" />
            </div>
            <span className="text-sm font-medium">No alerts yet</span>
            <span className="text-xs text-center">Session looking clean and focused.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.reverse().map((alert, i) => (
              <div key={alert.id || i} className="flex gap-3 items-start p-3 rounded-xl bg-white/5 border border-white/5 hover:bg-white/10 transition-colors">
                <div className={`mt-0.5 shrink-0 ${
                  alert.alertType === 'urgent_high_risk' ? 'text-destructive' :
                  alert.alertType === 'moderate_break' ? 'text-orange-500' : 'text-yellow-500'
                }`}>
                  {alert.alertType === 'urgent_high_risk' ? <ShieldAlert className="w-4 h-4" /> :
                   alert.alertType === 'moderate_break' ? <Coffee className="w-4 h-4" /> :
                   <AlertCircle className="w-4 h-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-sm font-semibold truncate capitalize">
                      {alert.alertType?.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[10px] text-muted-foreground shrink-0 font-mono">
                      {format(new Date(alert.timestamp), 'HH:mm:ss')}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {alert.recommendation || `Fatigue score peaked at ${alert.fatigueScore}`}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </Card>
  );
}
