import React, {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "@/lib/supabase";

// ── Types ──────────────────────────────────────────────────────────────────

export interface UserProfile {
  userId:            string;
  email:             string | null;
  displayName:       string | null;
  phoneNumber:       string | null;
  smsAlertsEnabled:  boolean;
  pushAlertsEnabled: boolean;
  targetBedtime:     string | null;
  targetWakeTime:    string | null;
  quietHoursEnabled: boolean;
  quietHoursStart:   string | null;
  quietHoursEnd:     string | null;
  preferredMode:     string;
  lastSmsAt:         string | null;
  createdAt:         string;
  updatedAt:         string;
}

export type SmsState =
  | { status: "idle" }
  | { status: "sending" }
  | { status: "sent"; at: Date }
  | { status: "error"; message: string };

interface AuthContextType {
  user:            User | null;
  session:         Session | null;
  profile:         UserProfile | null;
  loading:         boolean;
  profileLoading:  boolean;
  supabaseReady:   boolean;
  signInWithGoogle: () => Promise<void>;
  signOut:         () => Promise<void>;
  saveProfile:     (data: Partial<UserProfile>) => Promise<void>;
  sendTestSms:     () => Promise<void>;
  sendFatigueAlertSms: (mode: string) => Promise<void>;
  smsState:        SmsState;
}

// ── Context ────────────────────────────────────────────────────────────────

const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth(): AuthContextType {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

// ── Helpers ────────────────────────────────────────────────────────────────

async function apiFetch<T>(
  path: string,
  method: "GET" | "PUT" | "POST",
  token: string | null,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(path, {
    method,
    headers,
    body: body != null ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// ── Provider ───────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user,           setUser]           = useState<User | null>(null);
  const [session,        setSession]        = useState<Session | null>(null);
  const [profile,        setProfile]        = useState<UserProfile | null>(null);
  const [loading,        setLoading]        = useState(true);
  const [profileLoading, setProfileLoading] = useState(false);
  const [smsState,       setSmsState]       = useState<SmsState>({ status: "idle" });
  const sessionRef = useRef<Session | null>(null);

  // Keep sessionRef in sync for use in callbacks
  useEffect(() => { sessionRef.current = session; }, [session]);

  // ── Fetch profile ─────────────────────────────────────────────────────────
  const fetchProfile = useCallback(async (tok: string) => {
    setProfileLoading(true);
    try {
      const p = await apiFetch<UserProfile>("/api/profile", "GET", tok);
      setProfile(p);
    } catch (err: unknown) {
      // 404 → profile doesn't exist yet (first login)
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes("404")) {
        console.warn("[AuthContext] fetchProfile error:", msg);
      }
      setProfile(null);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  // ── Ensure profile row exists on first login ───────────────────────────────
  const ensureProfile = useCallback(async (u: User, tok: string) => {
    setProfileLoading(true);
    try {
      const p = await apiFetch<UserProfile>("/api/profile", "PUT", tok, {
        email:       u.email,
        displayName: u.user_metadata?.["full_name"] ?? u.email?.split("@")[0],
      });
      setProfile(p);
    } catch (err) {
      console.warn("[AuthContext] ensureProfile error:", err);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  // ── Auth state listener ────────────────────────────────────────────────────
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    // Restore existing session
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setUser(s?.user ?? null);
      if (s?.access_token) {
        fetchProfile(s.access_token);
      }
      setLoading(false);
    });

    // Subscribe to auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, s) => {
        setSession(s);
        setUser(s?.user ?? null);

        if (event === "SIGNED_IN" && s?.user && s?.access_token) {
          await ensureProfile(s.user, s.access_token);
        } else if (event === "SIGNED_OUT") {
          setProfile(null);
        } else if (s?.access_token) {
          await fetchProfile(s.access_token);
        }
      },
    );

    return () => subscription.unsubscribe();
  }, [fetchProfile, ensureProfile]);

  // ── Auth actions ──────────────────────────────────────────────────────────

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) {
      alert("Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
      return;
    }
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin + window.location.pathname,
      },
    });
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
  }, []);

  // ── Profile actions ───────────────────────────────────────────────────────

  const saveProfile = useCallback(async (data: Partial<UserProfile>) => {
    const tok = sessionRef.current?.access_token;
    if (!tok) throw new Error("Not signed in");
    const updated = await apiFetch<UserProfile>("/api/profile", "PUT", tok, data);
    setProfile(updated);
  }, []);

  // ── SMS actions ───────────────────────────────────────────────────────────

  const sendTestSms = useCallback(async () => {
    const tok = sessionRef.current?.access_token;
    if (!tok) return;
    setSmsState({ status: "sending" });
    try {
      await apiFetch("/api/sms/test", "POST", tok);
      setSmsState({ status: "sent", at: new Date() });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setSmsState({ status: "error", message: msg });
    }
  }, []);

  const sendFatigueAlertSms = useCallback(async (mode: string) => {
    const tok = sessionRef.current?.access_token;
    if (!tok) return;
    setSmsState({ status: "sending" });
    try {
      await apiFetch("/api/sms/fatigue-alert", "POST", tok, { mode });
      setSmsState({ status: "sent", at: new Date() });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setSmsState({ status: "error", message: msg });
    }
  }, []);

  // ── Sleep reminder monitor ────────────────────────────────────────────────
  // Keeps track of whether a reminder was already sent in the current "window"
  const sleepReminderSentRef = useRef(false);

  useEffect(() => {
    const check = () => {
      const prof = profile;
      if (!prof?.smsAlertsEnabled || !prof?.targetBedtime) {
        sleepReminderSentRef.current = false;
        return;
      }

      const [h, m] = prof.targetBedtime.split(":").map(Number);
      const now    = new Date();
      const bed    = new Date();
      bed.setHours(h, m, 0, 0);
      if (bed < now) bed.setDate(bed.getDate() + 1); // next occurrence

      const diffMins = (bed.getTime() - now.getTime()) / 60_000;

      if (diffMins >= 25 && diffMins <= 35) {
        if (!sleepReminderSentRef.current) {
          sleepReminderSentRef.current = true;
          const tok = sessionRef.current?.access_token;
          if (tok) {
            apiFetch("/api/sms/sleep-reminder", "POST", tok).catch(console.warn);
          }
        }
      } else {
        // Reset so it can fire again tomorrow
        sleepReminderSentRef.current = false;
      }
    };

    const iv = setInterval(check, 60_000);
    check(); // run immediately on mount / profile change
    return () => clearInterval(iv);
  }, [profile]);

  return (
    <AuthContext.Provider value={{
      user, session, profile, loading, profileLoading,
      supabaseReady: supabaseConfigured,
      signInWithGoogle, signOut,
      saveProfile, sendTestSms, sendFatigueAlertSms,
      smsState,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
