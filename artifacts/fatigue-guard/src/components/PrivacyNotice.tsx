import React from 'react';
import { ShieldCheck } from 'lucide-react';

export function PrivacyNotice() {
  return (
    <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/20 text-emerald-600/90 dark:text-emerald-400/90 text-sm">
      <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold mb-1">Privacy-First Processing</p>
        <p className="opacity-80 leading-relaxed">
          All video processing and AI model inference runs entirely locally in your browser. 
          No video or images are ever transmitted or stored on any server. Only anonymous numeric fatigue scores are logged for your session history.
        </p>
      </div>
    </div>
  );
}
