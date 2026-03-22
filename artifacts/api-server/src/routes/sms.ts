import { Router } from "express";
import { db } from "@workspace/db";
import { userProfilesTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import {
  sendSms, buildMessage, canSendSms, type SmsUseCase,
} from "../lib/twilio-client";
import { logger } from "../lib/logger";

const router = Router();

// ── Helpers ────────────────────────────────────────────────────────────────

function isInQuietHours(start: string, end: string): boolean {
  const now     = new Date();
  const hhmm    = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + (m ?? 0);
  };
  const cur   = now.getHours() * 60 + now.getMinutes();
  const s     = hhmm(start);
  const e     = hhmm(end);
  // Handle overnight ranges (e.g. 22:00–07:00)
  return s <= e ? (cur >= s && cur < e) : (cur >= s || cur < e);
}

/** Mark last_sms_at in the DB for persistence across restarts */
async function markSmsInDb(userId: string): Promise<void> {
  await db
    .update(userProfilesTable)
    .set({ lastSmsAt: new Date() })
    .where(eq(userProfilesTable.userId, userId));
}

// ── Routes ─────────────────────────────────────────────────────────────────

/** POST /api/sms/test — send a test SMS to the user's saved phone number */
router.post("/sms/test", requireAuth, async (req, res) => {
  const userId = req.userId!;

  const [profile] = await db
    .select()
    .from(userProfilesTable)
    .where(eq(userProfilesTable.userId, userId))
    .limit(1);

  if (!profile) {
    res.status(404).json({ error: "Profile not found — save your phone number first" });
    return;
  }
  if (!profile.phoneNumber) {
    res.status(400).json({ error: "No phone number saved in your profile" });
    return;
  }

  const result = await sendSms(
    profile.phoneNumber,
    buildMessage("test"),
    userId,
  );

  if (result.sent) {
    await markSmsInDb(userId);
    res.json({ sent: true, sid: result.sid });
  } else {
    res.status(503).json({ sent: false, error: result.error });
  }
});

/** POST /api/sms/fatigue-alert — send a high-fatigue alert SMS */
router.post("/sms/fatigue-alert", requireAuth, async (req, res) => {
  const userId = req.userId!;
  const mode   = (req.body?.mode as string | undefined) ?? "work";

  const [profile] = await db
    .select()
    .from(userProfilesTable)
    .where(eq(userProfilesTable.userId, userId))
    .limit(1);

  if (!profile) {
    res.status(404).json({ error: "Profile not found" });
    return;
  }
  if (!profile.smsAlertsEnabled) {
    res.status(200).json({ sent: false, reason: "SMS alerts disabled by user" });
    return;
  }
  if (!profile.phoneNumber) {
    res.status(200).json({ sent: false, reason: "No phone number configured" });
    return;
  }
  if (!canSendSms(userId)) {
    res.status(200).json({ sent: false, reason: "Cooldown active — SMS not sent" });
    return;
  }
  if (profile.quietHoursEnabled && profile.quietHoursStart && profile.quietHoursEnd) {
    if (isInQuietHours(profile.quietHoursStart, profile.quietHoursEnd)) {
      res.status(200).json({ sent: false, reason: "Quiet hours active" });
      return;
    }
  }

  const useCase: SmsUseCase = mode === "driving" ? "driving_critical" : "high_fatigue_alert";
  const result = await sendSms(profile.phoneNumber, buildMessage(useCase, mode), userId);

  if (result.sent) {
    await markSmsInDb(userId);
    res.json({ sent: true, sid: result.sid });
  } else {
    res.status(503).json({ sent: false, error: result.error });
  }
});

/** POST /api/sms/sleep-reminder — send a bedtime reminder if it's time */
router.post("/sms/sleep-reminder", requireAuth, async (req, res) => {
  const userId = req.userId!;

  const [profile] = await db
    .select()
    .from(userProfilesTable)
    .where(eq(userProfilesTable.userId, userId))
    .limit(1);

  if (!profile?.smsAlertsEnabled || !profile?.phoneNumber || !profile?.targetBedtime) {
    res.status(200).json({ sent: false, reason: "SMS alerts or bedtime not configured" });
    return;
  }
  if (!canSendSms(userId)) {
    res.status(200).json({ sent: false, reason: "Cooldown active" });
    return;
  }

  const result = await sendSms(
    profile.phoneNumber,
    buildMessage("sleep_reminder"),
    userId,
  );

  if (result.sent) {
    await markSmsInDb(userId);
    res.json({ sent: true, sid: result.sid });
  } else {
    res.status(503).json({ sent: false, error: result.error });
  }
});

/** GET /api/sms/status — return current SMS config summary */
router.get("/sms/status", requireAuth, async (req, res) => {
  const [profile] = await db
    .select({
      smsAlertsEnabled: userProfilesTable.smsAlertsEnabled,
      hasPhone:         userProfilesTable.phoneNumber,
      lastSmsAt:        userProfilesTable.lastSmsAt,
    })
    .from(userProfilesTable)
    .where(eq(userProfilesTable.userId, req.userId!))
    .limit(1);

  const twilioConfigured = !!(
    process.env["TWILIO_ACCOUNT_SID"] &&
    process.env["TWILIO_AUTH_TOKEN"] &&
    process.env["TWILIO_PHONE_NUMBER"]
  );

  res.json({
    twilioConfigured,
    smsAlertsEnabled: profile?.smsAlertsEnabled ?? false,
    hasPhone:         !!profile?.hasPhone,
    lastSmsAt:        profile?.lastSmsAt ?? null,
  });
});

export default router;
