import React from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Bell, BellOff, BellRing, CheckCircle2, XCircle, HelpCircle, FlaskConical } from 'lucide-react';
import { useFatigue } from '@/lib/FatigueContext';
import { notificationManager } from '@/lib/notification-manager';
import { formatDistanceToNowStrict } from 'date-fns';

export function NotificationStatusCard() {
  const { notifPermission, requestNotifPermission, lastNotifTime, mode } = useFatigue();

  const permissionIcon = {
    granted:     <CheckCircle2 className="w-4 h-4 text-green-400" />,
    denied:      <XCircle      className="w-4 h-4 text-destructive" />,
    default:     <HelpCircle   className="w-4 h-4 text-yellow-400" />,
    unsupported: <BellOff      className="w-4 h-4 text-muted-foreground" />,
  }[notifPermission];

  const permissionLabel = {
    granted:     'Notifications enabled',
    denied:      'Notifications blocked',
    default:     'Permission not yet granted',
    unsupported: 'Not supported in this browser',
  }[notifPermission];

  const canRequest  = notifPermission === 'default';
  const canTestSend = notifPermission === 'granted';

  const sendTestNotification = () => {
    notificationManager.send(
      'FatigueGuard Test',
      'Notifications are working correctly. You will receive fatigue alerts here.',
      mode,
      'mild',
      'fatigueguard-test'
    );
  };

  return (
    <Card className="p-4 glass-panel">
      <div className="flex items-center gap-2 mb-3">
        <BellRing className="w-4 h-4 text-cyan-400" />
        <h3 className="text-sm font-semibold">Notification Status</h3>
      </div>

      <div className="space-y-2">
        {/* Permission row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {permissionIcon}
            <span className="text-xs text-muted-foreground truncate">{permissionLabel}</span>
          </div>
          {canRequest && (
            <Button
              size="sm"
              variant="outline"
              className="h-6 px-2 text-[11px] shrink-0 border-cyan-400/40 text-cyan-400 hover:bg-cyan-400/10"
              onClick={requestNotifPermission}
            >
              Enable
            </Button>
          )}
        </div>

        {/* Test notification button */}
        {canTestSend && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Send a test notification</span>
            <Button
              size="sm"
              variant="outline"
              className="h-6 px-2 text-[11px] shrink-0 border-indigo-400/40 text-indigo-400 hover:bg-indigo-400/10 gap-1"
              onClick={sendTestNotification}
            >
              <FlaskConical className="w-3 h-3" />
              Test
            </Button>
          </div>
        )}

        {/* Last notification */}
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-muted-foreground/60 shrink-0" />
          <span className="text-xs text-muted-foreground">
            {lastNotifTime > 0
              ? `Last sent ${formatDistanceToNowStrict(new Date(lastNotifTime))} ago`
              : 'No notifications sent yet'}
          </span>
        </div>

        {/* Explainer */}
        {notifPermission === 'granted' && (
          <p className="text-[11px] text-muted-foreground/60 leading-snug pt-1 border-t border-white/5">
            Background alerts will be sent even when this tab is not active.
            Minimum 60 s between notifications.
          </p>
        )}
        {notifPermission === 'denied' && (
          <p className="text-[11px] text-destructive/70 leading-snug pt-1 border-t border-white/5">
            Notifications are blocked. Open your browser settings and allow notifications for this site.
          </p>
        )}
        {notifPermission === 'default' && (
          <p className="text-[11px] text-muted-foreground/60 leading-snug pt-1 border-t border-white/5">
            Enable notifications to receive fatigue and posture alerts when you're in another tab.
          </p>
        )}
      </div>
    </Card>
  );
}
