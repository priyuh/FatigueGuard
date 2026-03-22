import { Router } from "express";
import { db } from "@workspace/db";
import { userProfilesTable, type InsertUserProfile } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth";
import { logger } from "../lib/logger";

const router = Router();

/** GET /api/profile — return the authenticated user's profile */
router.get("/profile", requireAuth, async (req, res) => {
  try {
    const [profile] = await db
      .select()
      .from(userProfilesTable)
      .where(eq(userProfilesTable.userId, req.userId!))
      .limit(1);

    if (!profile) {
      res.status(404).json({ error: "Profile not found" });
      return;
    }

    res.json(profile);
  } catch (err) {
    logger.error({ err }, "GET /profile failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

/** PUT /api/profile — create or update the authenticated user's profile */
router.put("/profile", requireAuth, async (req, res) => {
  const userId = req.userId!;

  const allowed: (keyof InsertUserProfile)[] = [
    "email", "displayName", "phoneNumber",
    "smsAlertsEnabled", "pushAlertsEnabled",
    "targetBedtime", "targetWakeTime",
    "quietHoursEnabled", "quietHoursStart", "quietHoursEnd",
    "preferredMode",
  ];

  const updates: Partial<InsertUserProfile> = { userId };
  for (const key of allowed) {
    if (key in req.body) {
      (updates as Record<string, unknown>)[key] = req.body[key];
    }
  }

  try {
    // Upsert — create if not exists, update if exists
    const [profile] = await db
      .insert(userProfilesTable)
      .values({ ...updates, userId, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: userProfilesTable.userId,
        set: {
          ...updates,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json(profile);
  } catch (err) {
    logger.error({ err }, "PUT /profile failed");
    res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
