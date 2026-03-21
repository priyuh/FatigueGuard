import React from 'react';
import { useFatigue } from '@/lib/FatigueContext';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { FlaskConical } from 'lucide-react';
import { useClearSession } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { getGetSessionEventsQueryKey } from '@workspace/api-client-react';

export function DemoMode() {
  const { isDemoMode, setDemoMode } = useFatigue();
  const clearSession = useClearSession();
  const queryClient = useQueryClient();

  const handleToggle = (checked: boolean) => {
    setDemoMode(checked);
    if (checked) {
      // Clear history to make demo clean
      clearSession.mutate(undefined, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetSessionEventsQueryKey() })
      });
    }
  };

  return (
    <div className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border transition-colors duration-300 ${
      isDemoMode ? 'bg-indigo-500/10 border-indigo-500/30' : 'bg-secondary border-white/5'
    }`}>
      <div className={`p-1.5 rounded-md ${isDemoMode ? 'bg-indigo-500/20 text-indigo-400' : 'bg-white/5 text-muted-foreground'}`}>
        <FlaskConical className="w-4 h-4" />
      </div>
      <div className="flex flex-col">
        <Label htmlFor="demo-mode" className="text-sm font-semibold cursor-pointer select-none">
          Demo Mode
        </Label>
        <span className="text-[10px] text-muted-foreground uppercase tracking-widest">
          Simulate Fatigue
        </span>
      </div>
      <Switch 
        id="demo-mode" 
        checked={isDemoMode}
        onCheckedChange={handleToggle}
        className="ml-2"
      />
    </div>
  );
}
