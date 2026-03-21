import { Router, type IRouter } from "express";
import { desc, sql } from "drizzle-orm";
import { db, sessionEventsTable } from "@workspace/db";
import {
  SaveSessionEventBody,
  GetSessionEventParams,
  GetSessionEventsResponse,
  GetSessionEventResponse,
  GetSessionSummaryResponse,
  ClearSessionResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.post("/session/events", async (req, res): Promise<void> => {
  // Coerce timestamp string → Date before Zod validation
  const rawBody = { ...req.body };
  if (typeof rawBody.timestamp === 'string') {
    rawBody.timestamp = new Date(rawBody.timestamp);
  }

  const parsed = SaveSessionEventBody.safeParse(rawBody);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid session event body");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [event] = await db
    .insert(sessionEventsTable)
    .values({
      timestamp: new Date(parsed.data.timestamp),
      fatigueScore: parsed.data.fatigueScore,
      fatigueLevel: parsed.data.fatigueLevel,
      blinkRate: parsed.data.blinkRate,
      perclos: parsed.data.perclos,
      yawnCount: parsed.data.yawnCount,
      headNodCount: parsed.data.headNodCount,
      alertTriggered: parsed.data.alertTriggered ?? null,
      alertType: parsed.data.alertType ?? null,
      recommendation: parsed.data.recommendation ?? null,
      mode: parsed.data.mode ?? "work",
    })
    .returning();

  res.status(201).json(GetSessionEventResponse.parse(event));
});

router.get("/session/events", async (req, res): Promise<void> => {
  const events = await db
    .select()
    .from(sessionEventsTable)
    .orderBy(desc(sessionEventsTable.createdAt))
    .limit(200);

  res.json(GetSessionEventsResponse.parse(events));
});

router.get("/session/events/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetSessionEventParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const events = await db
    .select()
    .from(sessionEventsTable)
    .where(sql`${sessionEventsTable.id} = ${params.data.id}`)
    .limit(1);

  if (!events[0]) {
    res.status(404).json({ error: "Session event not found" });
    return;
  }

  res.json(GetSessionEventResponse.parse(events[0]));
});

router.get("/session/summary", async (_req, res): Promise<void> => {
  const result = await db
    .select({
      totalEvents: sql<number>`count(*)::int`,
      avgFatigueScore: sql<number>`avg(fatigue_score)`,
      maxFatigueScore: sql<number>`max(fatigue_score)`,
      totalAlerts: sql<number>`count(*) filter (where alert_triggered = true)::int`,
      highRiskPeriods: sql<number>`count(*) filter (where fatigue_level = 'High Risk')::int`,
    })
    .from(sessionEventsTable);

  const row = result[0];
  const totalEvents = row?.totalEvents ?? 0;

  let sessionDuration = 0;
  if (totalEvents > 0) {
    const timeRange = await db
      .select({
        minTime: sql<string>`min(created_at)`,
        maxTime: sql<string>`max(created_at)`,
      })
      .from(sessionEventsTable);

    if (timeRange[0]?.minTime && timeRange[0]?.maxTime) {
      const minMs = new Date(timeRange[0].minTime).getTime();
      const maxMs = new Date(timeRange[0].maxTime).getTime();
      sessionDuration = (maxMs - minMs) / 1000 / 60;
    }
  }

  const summary = GetSessionSummaryResponse.parse({
    totalEvents,
    avgFatigueScore: row?.avgFatigueScore ?? 0,
    maxFatigueScore: row?.maxFatigueScore ?? 0,
    totalAlerts: row?.totalAlerts ?? 0,
    sessionDuration,
    highRiskPeriods: row?.highRiskPeriods ?? 0,
  });

  res.json(summary);
});

router.delete("/session/clear", async (_req, res): Promise<void> => {
  await db.delete(sessionEventsTable);
  res.json(ClearSessionResponse.parse({ message: "Session cleared successfully" }));
});

export default router;
