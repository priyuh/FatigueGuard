import {
  pgTable, text, boolean, timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const userProfilesTable = pgTable("user_profiles", {
  userId:             text("user_id").primaryKey(),
  email:              text("email"),
  displayName:        text("display_name"),
  phoneNumber:        text("phone_number"),
  smsAlertsEnabled:   boolean("sms_alerts_enabled").notNull().default(false),
  pushAlertsEnabled:  boolean("push_alerts_enabled").notNull().default(false),
  targetBedtime:      text("target_bedtime"),
  targetWakeTime:     text("target_wake_time"),
  quietHoursEnabled:  boolean("quiet_hours_enabled").notNull().default(false),
  quietHoursStart:    text("quiet_hours_start"),
  quietHoursEnd:      text("quiet_hours_end"),
  preferredMode:      text("preferred_mode").notNull().default("work"),
  lastSmsAt:          timestamp("last_sms_at", { withTimezone: true }),
  createdAt:          timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt:          timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertUserProfileSchema = createInsertSchema(userProfilesTable).omit({
  createdAt: true,
  updatedAt: true,
});

export const selectUserProfileSchema = createSelectSchema(userProfilesTable);

export type InsertUserProfile = z.infer<typeof insertUserProfileSchema>;
export type UserProfile       = typeof userProfilesTable.$inferSelect;
