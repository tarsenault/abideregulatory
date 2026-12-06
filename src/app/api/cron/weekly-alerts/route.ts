import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { computeWeeklyAlerts, hasAlerts } from "@/lib/alerts/compute";
import { sendWeeklyAlerts } from "@/lib/alerts/notify";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Runs every Monday: emails owners and compliance leads only when something needs attention.
export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const now = new Date();
  const weekKey = now.toISOString().slice(0, 10);
  const tenants = await db.tenant.findMany({ where: { wells: { some: {} } }, select: { id: true } });

  const results = { week: weekKey, checked: 0, withAlerts: 0, emailed: 0, failed: 0 };
  for (const t of tenants) {
    try {
      const alerts = await computeWeeklyAlerts(t.id, now);
      results.checked++;
      if (!hasAlerts(alerts)) continue;
      results.withAlerts++;
      const mail = await sendWeeklyAlerts(t.id, alerts, weekKey);
      results.emailed += mail.sent;
    } catch (error) {
      results.failed++;
      console.error("weekly alerts failed", t.id, error);
    }
  }
  return Response.json(results);
}
