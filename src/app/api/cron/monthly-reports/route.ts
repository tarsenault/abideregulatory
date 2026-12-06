import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { generateReport } from "@/lib/reports/generate";
import { notifyReviewers } from "@/lib/reports/notify";
import { previousPeriod } from "@/lib/reports/period";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Runs on the 1st of each month: drafts last month's report for every
// organization with wells, unless one already exists, then emails reviewers.
export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });

  const period = previousPeriod();
  const tenants = await db.tenant.findMany({
    where: { wells: { some: {} }, complianceReports: { none: { period } } },
    select: { id: true },
  });

  const results = { period, generated: 0, emailed: 0, failed: 0 };
  for (const t of tenants) {
    try {
      const res = await generateReport({ tenantId: t.id, period, actorLabel: "scheduled", actorUserId: "scheduled" });
      if (!res.ok) continue;
      results.generated++;
      const mail = await notifyReviewers(t.id, period);
      results.emailed += mail.sent;
    } catch (error) {
      results.failed++;
      console.error("scheduled report failed", t.id, error);
    }
  }
  return Response.json(results);
}
