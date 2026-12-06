import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { computeReportMetrics } from "./metrics";
import { draftNarrative } from "./narrative";

export type ReportEvent = { at: string; by: string; action: string; note?: string };

export function readEvents(value: unknown): ReportEvent[] {
  return Array.isArray(value) ? (value as ReportEvent[]) : [];
}

export async function appendEvent(events: unknown, by: string, action: string, note?: string) {
  return [...readEvents(events), { at: new Date().toISOString(), by, action, ...(note ? { note } : {}) }];
}

const asJson = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;

export async function generateReport({
  tenantId,
  period,
  actorLabel,
  actorUserId,
}: {
  tenantId: string;
  period: string;
  actorLabel: string;
  actorUserId: string;
}) {
  const existing = await db.complianceReport.findUnique({ where: { tenantId_period: { tenantId, period } } });
  if (existing?.status === "APPROVED") {
    return { ok: false as const, error: "This report is approved. An owner must reopen it before it can be regenerated." };
  }

  const metrics = await computeReportMetrics(tenantId, period);
  const narrative = await draftNarrative(tenantId, metrics, actorUserId);
  const events = await appendEvent(
    existing?.events,
    actorLabel,
    existing ? "Regenerated figures" : "Generated draft",
    narrative.ok ? "AI drafted the summary" : narrative.reason,
  );

  const narrativeFields = narrative.ok
    ? { narrative: narrative.text, narrativeSource: "ai", narrativeModel: narrative.model, narrativeError: null }
    : { narrativeError: narrative.reason };

  const report = await db.complianceReport.upsert({
    where: { tenantId_period: { tenantId, period } },
    create: {
      tenantId,
      period,
      metrics: asJson(metrics),
      generatedBy: actorLabel,
      events: asJson(events),
      ...narrativeFields,
    },
    update: {
      metrics: asJson(metrics),
      generatedAt: new Date(),
      generatedBy: actorLabel,
      events: asJson(events),
      ...narrativeFields,
    },
  });
  return { ok: true as const, report, narrative };
}
