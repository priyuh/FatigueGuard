import { logger } from "./logger";

// ── Types ──────────────────────────────────────────────────────────────────
export type SmsUseCase =
  | "high_fatigue_alert"
  | "sleep_reminder"
  | "driving_critical"
  | "test";

interface SmsResult {
  sent: boolean;
  sid?: string;
  error?: string;
}

// ── Cooldown (prevent spamming) ────────────────────────────────────────────
const SMS_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes between alerts per user
const _lastSentAt = new Map<string, number>(); // userId → timestamp

export function canSendSms(userId: string): boolean {
  const last = _lastSentAt.get(userId) ?? 0;
  return Date.now() - last >= SMS_COOLDOWN_MS;
}

function markSent(userId: string): void {
  _lastSentAt.set(userId, Date.now());
}

// ── Message templates ──────────────────────────────────────────────────────
export function buildMessage(useCase: SmsUseCase, mode?: string): string {
  switch (useCase) {
    case "high_fatigue_alert":
      if (mode === "driving") {
        return "FatigueGuard: High fatigue risk detected while driving. Pull over safely when possible and rest.";
      }
      return "FatigueGuard: Your fatigue level is elevated. Please take a short break, sit upright, and rest your eyes.";
    case "sleep_reminder":
      return "FatigueGuard: Your target bedtime is approaching. Start winding down — dim screens, relax, prepare for sleep.";
    case "driving_critical":
      return "FatigueGuard: CRITICAL — High fatigue detected. If driving, pull over safely immediately. Do not continue driving while fatigued.";
    case "test":
      return "FatigueGuard test message: SMS alerts are configured correctly. Stay alert and take regular breaks!";
  }
}

// ── Send SMS ───────────────────────────────────────────────────────────────
export async function sendSms(
  toNumber: string,
  body: string,
  userId?: string,
): Promise<SmsResult> {
  const accountSid = process.env["TWILIO_ACCOUNT_SID"];
  const authToken  = process.env["TWILIO_AUTH_TOKEN"];
  const fromNumber = process.env["TWILIO_PHONE_NUMBER"];

  if (!accountSid || !authToken || !fromNumber) {
    logger.warn("Twilio credentials not configured — SMS send skipped");
    return { sent: false, error: "Twilio not configured" };
  }

  // Dynamic import so the server still starts without credentials
  try {
    const twilio = await import("twilio");
    const client = twilio.default(accountSid, authToken);
    const message = await client.messages.create({
      body,
      from: fromNumber,
      to:   toNumber,
    });
    if (userId) markSent(userId);
    logger.info({ sid: message.sid, to: toNumber, userId }, "SMS sent");
    return { sent: true, sid: message.sid };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    logger.error({ err: errMsg, to: toNumber }, "SMS send failed");
    return { sent: false, error: errMsg };
  }
}
