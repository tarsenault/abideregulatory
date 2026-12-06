import "server-only";
import { db } from "@/lib/db";
import { analyseWells, summarise, CLOSURE_QUOTA_FACTS } from "@/lib/liability";
import { periodRange, shiftPeriod } from "./period";

export type AttentionWell = {
  wellId: string;
  licenceNumber: string;
  uwi: string | null;
  status: string;
  inactiveYears: number | null;
  priority: number;
  priorityBand: string;
  requirement: string;
  planningCostDollars: number | null;
};

export type ReportMetrics = {
  version: 1;
  period: string;
  snapshotAt: string;
  wells: {
    total: number;
    byStatus: Record<string, number>;
    inactiveOver5y: number;
    inactiveOver10y: number;
    highPriority: number;
    matched: number;
    unmatched: number;
    matchNotRun: number;
  };
  attention: AttentionWell[];
  liability: {
    aerOfficialTotal: number;
    aerOfficialCount: number;
    derivedTotal: number;
    derivedCount: number;
    operatorTotal: number;
    operatorCount: number;
    gapTotal: number;
    underEstimatedCount: number;
    usesDemoFigures: boolean;
  };
  closure: {
    year: number;
    planCount: number;
    plan: { name: string; kind: string; wells: number; costDollars: number } | null;
    quota: typeof CLOSURE_QUOTA_FACTS;
  };
  uploads: {
    receivedInPeriod: number;
    rowsInPeriod: number;
    inReview: number;
    pendingRows: number;
    noMatchPendingRows: number;
    wellsImportedInPeriod: number;
  };
  aer: { st37Release: string | null; loadedAt: string | null };
  previous: {
    period: string;
    wellsTotal: number;
    inactive: number;
    highPriority: number;
    inactiveOver5y: number;
    derivedTotal: number;
    operatorTotal: number;
  } | null;
};

const ATTENTION_LIMIT = 10;
const round1 = (n: number | null) => (n === null ? null : Math.round(n * 10) / 10);

// Every figure in a report is calculated here from the portal's own data. The
// AI never computes numbers; it only writes the summary around these.
export async function computeReportMetrics(tenantId: string, period: string): Promise<ReportMetrics> {
  const { start, end } = periodRange(period);
  const year = Number(period.slice(0, 4));

  const [wells, plans, uploadsInPeriod, inReview, pendingRows, noMatchPendingRows, importedAgg, release, prev] =
    await Promise.all([
      db.well.findMany({ where: { tenantId } }),
      db.closurePlan.findMany({ where: { tenantId }, orderBy: { updatedAt: "desc" }, select: { id: true, name: true, kind: true } }),
      db.upload.aggregate({ where: { tenantId, uploadedAt: { gte: start, lt: end } }, _count: true, _sum: { rowCount: true } }),
      db.upload.count({ where: { tenantId, status: "REVIEW" } }),
      db.uploadRow.count({ where: { tenantId, decision: "PENDING", upload: { status: "REVIEW" } } }),
      db.uploadRow.count({ where: { tenantId, decision: "PENDING", match: "NO_MATCH", upload: { status: "REVIEW" } } }),
      db.upload.aggregate({ where: { tenantId, committedAt: { gte: start, lt: end } }, _sum: { importedCount: true } }),
      db.aerDatasetRelease.findFirst({ where: { dataset: "ST37" }, orderBy: { loadedAt: "desc" } }),
      db.complianceReport.findUnique({
        where: { tenantId_period: { tenantId, period: shiftPeriod(period, -1) } },
        select: { period: true, metrics: true },
      }),
    ]);

  const rows = analyseWells(wells);
  const sum = summarise(rows);
  const byStatus: Record<string, number> = {};
  for (const r of rows) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;
  const notClosed = rows.filter((r) => r.status !== "ACTIVE" && r.status !== "RECLAIMED");

  const plan = plans[0] ?? null;
  const lines = plan
    ? await db.closurePlanLine.aggregate({
        where: { tenantId, closurePlanId: plan.id, plannedYear: year },
        _count: true,
        _sum: { plannedCostCents: true },
      })
    : null;

  const official = rows.filter((r) => r.aerOfficialDollars !== null);
  const prevMetrics = prev?.metrics as ReportMetrics | undefined;

  return {
    version: 1,
    period,
    snapshotAt: new Date().toISOString(),
    wells: {
      total: rows.length,
      byStatus,
      inactiveOver5y: notClosed.filter((r) => (r.inactiveYears ?? 0) >= 5).length,
      inactiveOver10y: notClosed.filter((r) => (r.inactiveYears ?? 0) >= 10).length,
      highPriority: notClosed.filter((r) => r.priorityBand === "High").length,
      matched: rows.filter((r) => r.match === "HIGH" || r.match === "MEDIUM").length,
      unmatched: rows.filter((r) => r.match === "LOW" || r.match === "NO_MATCH").length,
      matchNotRun: rows.filter((r) => r.match === "NOT_RUN").length,
    },
    attention: [...notClosed]
      .sort((a, b) => b.priority - a.priority)
      .slice(0, ATTENTION_LIMIT)
      .map((r) => ({
        wellId: r.id,
        licenceNumber: r.licenceNumber,
        uwi: r.uwi,
        status: r.status,
        inactiveYears: round1(r.inactiveYears),
        priority: r.priority,
        priorityBand: r.priorityBand,
        requirement: r.requirement.label,
        planningCostDollars: r.planningCostDollars,
      })),
    liability: {
      aerOfficialTotal: official.reduce((a, r) => a + (r.aerOfficialDollars ?? 0), 0),
      aerOfficialCount: official.length,
      derivedTotal: sum.derivedTotal,
      derivedCount: sum.derivedCount,
      operatorTotal: sum.operatorTotal,
      operatorCount: sum.operatorCount,
      gapTotal: sum.gapTotal,
      underEstimatedCount: sum.underCount,
      usesDemoFigures: sum.anyDemo,
    },
    closure: {
      year,
      planCount: plans.length,
      plan: plan
        ? {
            name: plan.name,
            kind: plan.kind,
            wells: lines?._count ?? 0,
            costDollars: Number(lines?._sum.plannedCostCents ?? 0n) / 100,
          }
        : null,
      quota: CLOSURE_QUOTA_FACTS,
    },
    uploads: {
      receivedInPeriod: uploadsInPeriod._count,
      rowsInPeriod: uploadsInPeriod._sum.rowCount ?? 0,
      inReview,
      pendingRows,
      noMatchPendingRows,
      wellsImportedInPeriod: importedAgg._sum.importedCount ?? 0,
    },
    aer: { st37Release: release?.release ?? null, loadedAt: release?.loadedAt.toISOString() ?? null },
    previous: prevMetrics
      ? {
          period: prevMetrics.period,
          wellsTotal: prevMetrics.wells.total,
          inactive: prevMetrics.wells.byStatus.INACTIVE ?? 0,
          highPriority: prevMetrics.wells.highPriority,
          inactiveOver5y: prevMetrics.wells.inactiveOver5y,
          derivedTotal: prevMetrics.liability.derivedTotal,
          operatorTotal: prevMetrics.liability.operatorTotal,
        }
      : null,
  };
}
