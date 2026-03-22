import React, { useEffect, useState } from "react";
import {
  X, Save, Send, Bell, BellOff, Moon, Sun, Clock, PhoneCall,
  CheckCircle, XCircle, Loader2, User,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { useAuth, type UserProfile } from "@/lib/AuthContext";

// ── Helpers ────────────────────────────────────────────────────────────────

const E164_RE = /^\+[1-9]\d{7,14}$/;

function validatePhone(p: string): string | null {
  if (!p) return null;
  if (!E164_RE.test(p)) return "Use E.164 format, e.g. +12125551234";
  return null;
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-xs font-semibold uppercase tracking-widest text-primary/70 mb-3 mt-5 first:mt-0">
      {children}
    </h3>
  );
}

function Toggle({
  enabled, onChange, label, description,
}: {
  enabled: boolean; onChange: (v: boolean) => void;
  label: string; description?: string;
}) {
  return (
    <label className="flex items-start gap-3 cursor-pointer group">
      <div className="relative mt-0.5">
        <input
          type="checkbox"
          checked={enabled}
          onChange={e => onChange(e.target.checked)}
          className="sr-only"
        />
        <div
          className={`w-9 h-5 rounded-full transition-colors ${enabled ? "bg-primary" : "bg-white/15"}`}
          onClick={() => onChange(!enabled)}
        >
          <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-4" : "translate-x-0.5"}`} />
        </div>
      </div>
      <div>
        <p className="text-sm font-medium text-foreground/90">{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
    </label>
  );
}

function TextInput({
  label, value, onChange, placeholder, type = "text", error,
}: {
  label: string; value: string; onChange: (v: string) => void;
  placeholder?: string; type?: string; error?: string | null;
}) {
  return (
    <div>
      <label className="block text-xs font-medium text-muted-foreground mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={`w-full px-3 py-2 rounded-lg bg-white/5 border text-sm text-foreground placeholder:text-muted-foreground/50 outline-none focus:ring-1 transition-colors ${
          error ? "border-red-500/50 focus:border-red-500 focus:ring-red-500/20" :
          "border-white/10 focus:border-primary/50 focus:ring-primary/20"
        }`}
      />
      {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
    </div>
  );
}

function TimeInput({
  label, value, onChange,
}: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label className="block text-xs font-medium text-muted-foreground mb-1.5">{label}</label>
      <input
        type="time"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-foreground outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/20 transition-colors"
      />
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

interface Props { onClose: () => void }

export function UserSettingsPanel({ onClose }: Props) {
  const { user, profile, saveProfile, sendTestSms, smsState } = useAuth();

  // Local form state (initialised from profile)
  const [displayName,       setDisplayName]       = useState("");
  const [phoneNumber,       setPhoneNumber]        = useState("");
  const [smsAlertsEnabled,  setSmsAlertsEnabled]   = useState(false);
  const [targetBedtime,     setTargetBedtime]      = useState("");
  const [targetWakeTime,    setTargetWakeTime]     = useState("");
  const [quietHoursEnabled, setQuietHoursEnabled]  = useState(false);
  const [quietHoursStart,   setQuietHoursStart]    = useState("22:00");
  const [quietHoursEnd,     setQuietHoursEnd]      = useState("07:00");
  const [preferredMode,     setPreferredMode]      = useState("work");

  const [phoneError,   setPhoneError]   = useState<string | null>(null);
  const [saving,       setSaving]       = useState(false);
  const [saveMsg,      setSaveMsg]      = useState<{ ok: boolean; text: string } | null>(null);

  // Populate form when profile loads
  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName ?? "");
    setPhoneNumber(profile.phoneNumber ?? "");
    setSmsAlertsEnabled(profile.smsAlertsEnabled);
    setTargetBedtime(profile.targetBedtime ?? "");
    setTargetWakeTime(profile.targetWakeTime ?? "");
    setQuietHoursEnabled(profile.quietHoursEnabled);
    setQuietHoursStart(profile.quietHoursStart ?? "22:00");
    setQuietHoursEnd(profile.quietHoursEnd ?? "07:00");
    setPreferredMode(profile.preferredMode ?? "work");
  }, [profile]);

  const handleSave = async () => {
    // Validate phone
    const phoneErr = phoneNumber ? validatePhone(phoneNumber) : null;
    setPhoneError(phoneErr);
    if (phoneErr) return;

    setSaving(true);
    setSaveMsg(null);
    try {
      await saveProfile({
        displayName:      displayName || undefined,
        phoneNumber:      phoneNumber || null as unknown as undefined,
        smsAlertsEnabled, targetBedtime: targetBedtime || null as unknown as undefined,
        targetWakeTime:   targetWakeTime || null as unknown as undefined,
        quietHoursEnabled, quietHoursStart, quietHoursEnd, preferredMode,
      } as Partial<UserProfile>);
      setSaveMsg({ ok: true, text: "Settings saved!" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Save failed";
      setSaveMsg({ ok: false, text: msg });
    } finally {
      setSaving(false);
      setTimeout(() => setSaveMsg(null), 4000);
    }
  };

  const modes = [
    { id: "work",    label: "Work" },
    { id: "study",   label: "Study" },
    { id: "driving", label: "Driving" },
    { id: "sleep",   label: "Sleep" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto glass-panel border-white/10 p-6">

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center">
              <User className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">User Settings</h2>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ── Profile ─────────────────────────────────────────────────────── */}
        <SectionTitle>Profile</SectionTitle>
        <TextInput
          label="Display name"
          value={displayName}
          onChange={setDisplayName}
          placeholder="Your name"
        />

        {/* ── SMS Alerts ───────────────────────────────────────────────────── */}
        <SectionTitle>SMS Alerts</SectionTitle>

        <div className="space-y-4">
          <TextInput
            label="Phone number (E.164 format)"
            value={phoneNumber}
            onChange={v => { setPhoneNumber(v); setPhoneError(null); }}
            placeholder="+12125551234"
            error={phoneError}
          />

          <Toggle
            enabled={smsAlertsEnabled}
            onChange={setSmsAlertsEnabled}
            label="Enable SMS alerts"
            description="Receive fatigue alerts and sleep reminders via text message"
          />

          {/* Test SMS */}
          <div className="flex items-center gap-3">
            <button
              onClick={sendTestSms}
              disabled={smsState.status === "sending" || !phoneNumber}
              className="flex items-center gap-2 px-4 py-2 rounded-lg border bg-white/5 border-white/10 text-xs font-semibold text-muted-foreground hover:bg-primary/10 hover:border-primary/30 hover:text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {smsState.status === "sending" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <PhoneCall className="w-3.5 h-3.5" />
              )}
              Send test SMS
            </button>

            {smsState.status === "sent" && (
              <span className="flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle className="w-3.5 h-3.5" />
                Sent!
              </span>
            )}
            {smsState.status === "error" && (
              <span className="flex items-center gap-1 text-xs text-red-400 max-w-[220px]">
                <XCircle className="w-3.5 h-3.5" />
                {smsState.message}
              </span>
            )}
          </div>

          {smsState.status === "sent" && (
            <p className="text-[11px] text-muted-foreground/60">
              Sent at {("at" in smsState) ? smsState.at.toLocaleTimeString() : ""}
            </p>
          )}
        </div>

        {/* ── Sleep Schedule ───────────────────────────────────────────────── */}
        <SectionTitle>Sleep Schedule</SectionTitle>

        <div className="grid grid-cols-2 gap-3 mb-4">
          <TimeInput
            label="Target bedtime"
            value={targetBedtime}
            onChange={setTargetBedtime}
          />
          <TimeInput
            label="Wake time"
            value={targetWakeTime}
            onChange={setTargetWakeTime}
          />
        </div>

        <Toggle
          enabled={quietHoursEnabled}
          onChange={setQuietHoursEnabled}
          label="Quiet hours"
          description="Suppress non-critical alerts during this period"
        />

        {quietHoursEnabled && (
          <div className="grid grid-cols-2 gap-3 mt-3">
            <TimeInput label="Start" value={quietHoursStart} onChange={setQuietHoursStart} />
            <TimeInput label="End"   value={quietHoursEnd}   onChange={setQuietHoursEnd} />
          </div>
        )}

        {/* Bedtime summary */}
        {targetBedtime && (
          <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground bg-indigo-500/8 border border-indigo-500/15 rounded-lg px-3 py-2">
            <Moon className="w-3.5 h-3.5 text-indigo-400" />
            <span>Bedtime reminder will be sent 30 min before {targetBedtime}</span>
          </div>
        )}

        {/* ── Preferences ──────────────────────────────────────────────────── */}
        <SectionTitle>Default Mode</SectionTitle>
        <div className="flex gap-2 flex-wrap">
          {modes.map(m => (
            <button
              key={m.id}
              onClick={() => setPreferredMode(m.id)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                preferredMode === m.id
                  ? "bg-primary/20 border-primary/50 text-primary"
                  : "bg-white/5 border-white/10 text-muted-foreground hover:bg-white/10"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* ── Save ─────────────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between mt-8 pt-4 border-t border-white/8">
          <div>
            {saveMsg && (
              <span className={`flex items-center gap-1.5 text-xs ${saveMsg.ok ? "text-emerald-400" : "text-red-400"}`}>
                {saveMsg.ok ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                {saveMsg.text}
              </span>
            )}
          </div>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Save settings
          </button>
        </div>
      </Card>
    </div>
  );
}
