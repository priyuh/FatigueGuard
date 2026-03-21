import { pgTable, serial, text, real, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const sessionEventsTable = pgTable("session_events", {
  id: serial("id").primaryKey(),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull(),
  fatigueScore: real("fatigue_score").notNull(),
  fatigueLevel: text("fatigue_level").notNull(),
  blinkRate: real("blink_rate").notNull(),
  perclos: real("perclos").notNull(),
  yawnCount: integer("yawn_count").notNull().default(0),
  headNodCount: integer("head_nod_count").notNull().default(0),
  alertTriggered: boolean("alert_triggered"),
  alertType: text("alert_type"),
  recommendation: text("recommendation"),
  mode: text("mode").notNull().default("work"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSessionEventSchema = createInsertSchema(sessionEventsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertSessionEvent = z.infer<typeof insertSessionEventSchema>;
export type SessionEvent = typeof sessionEventsTable.$inferSelect;
