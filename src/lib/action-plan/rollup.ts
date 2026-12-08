import "server-only";
import type { DeficiencyKind } from "@prisma/client";
import { db } from "@/lib/db";
import { analyseWells } from "@/lib/liability";
import { albertaToday } from "@/lib/closure-spend/categories";

// The directive a deficiency most often falls under. It is a starting point
// for review, not a determination; the plan text says so wherever it appears.
export const DIRECTIVE_FOR_KIND: Record<DeficiencyKind, { code: string; topic: string }> = {
  STATUS_MISMATCH: { code: "D-013", topic: "Suspension and inactive well requirements" },
  CLOSURE_NOT_REFLECTED: { code: "D-020", topic: "Well abandonment and reporting" },
  NOT_ON_AER: { code: "D-088", topic: "Licensee inventory and liability management" },
  IDENTIFIER_MISMATCH: { code: "D-088", topic: "Licensee inventory and liability management" },
  LICENSEE_MISMATCH: { code: "D-088", topic: "Licence transfers and licensee eligibility" },
  MISSING_FROM_FILES: { code: "D-088", topic: "Licensee inventory and liability management" },
};

export const BUCKETS = [
  { key: "overdue", label: "Overdue" },
  { key: "d30", label: "Next 30 days" },
  { key: "d60", label: "31 to 60 days" },
  { key: "d90", label: "61 to 90 days" },
  { key: "later", label: "Later or no due date" },
] as const;
export type BucketKey = (typeof BUCKETS)[number]["key"];

const DAY = 86_400_000;

export function bucketFor(due: Date | null, today: string): BucketKey {
  if (!due) return "later";
  const days = Math.round((Date.parse(due.toISOString().slice(0, 10)) - Date.parse(today)) / DAY);
  if (days < 0) return "overdue";
  if (days <= 30) return "d30";
  if (days <= 60) return "d60";
  if (days <= 90) return "d90";
  return "later";
}

export type RollupItem = {
  id: string;
  kind: DeficiencyKind;
  title: string;
  licenceNumber: string | null;
  aerUwi: string | null;
  priority: number;
  dueDate: Date | null;
  ownerEmail: string | null;
  status: string;
  bucket: BucketKey;
  exposureDollars: number | null;
  exposureIsDemo: boolean;
};

// Open and in-progress items, ranked by priority then by the well's planning
// cost (the larger of AER-derived and operator estimate).
export async function loadRollup(tenantId: string, now = new Date()) {
  const today = albertaToday(now);
  const items = await db.actionItem.findMany({
    where: { tenantId, status: { in: ["OPEN", "IN_PROGRESS"] } },
    select: {
      id: true,
      kind: true,
      title: true,
      licenceNumber: true,
      aerUwi: true,
      priority: true,
      dueDate: true,
      ownerEmail: true,
      status: true,
      wellId: true,
    },
  });
  const wellIds = [...new Set(items.map((i) => i.wellId).filter((x): x is string => !!x))];
  const wells = wellIds.length
    ? analyseWells(
        await db.well.findMany({
          where: { tenantId, id: { in: wellIds } },
          select: {
            id: true,
            licenceNumber: true,
            uwi: true,
            status: true,
            inactiveSince: true,
            aerOfficialLiabilityCents: true,
            aerDerivedLiabilityCents: true,
            operatorAssumptionCents: true,
            matchConfidence: true,
            aerMatchedAt: true,
            rawPayload: true,
          },
        }),
        now,
      )
    : [];
  const byWell = new Map(wells.map((w) => [w.id, w]));

  const rows: RollupItem[] = items
    .map((i) => {
      const w = i.wellId ? byWell.get(i.wellId) : undefined;
      return {
        id: i.id,
        kind: i.kind,
        title: i.title,
        licenceNumber: i.licenceNumber,
        aerUwi: i.aerUwi,
        priority: i.priority,
        dueDate: i.dueDate,
        ownerEmail: i.ownerEmail,
        status: i.status,
        bucket: bucketFor(i.dueDate, today),
        exposureDollars: w?.planningCostDollars ?? null,
        exposureIsDemo: w?.derivedIsDemo ?? false,
      };
    })
    .sort((a, b) => b.priority - a.priority || (b.exposureDollars ?? 0) - (a.exposureDollars ?? 0));

  const buckets = BUCKETS.map((b) => {
    const inBucket = rows.filter((r) => r.bucket === b.key);
    return {
      ...b,
      count: inBucket.length,
      exposureDollars: inBucket.reduce((n, r) => n + (r.exposureDollars ?? 0), 0),
      unassigned: inBucket.filter((r) => !r.ownerEmail).length,
    };
  });
  const bands = {
    High: rows.filter((r) => r.priority >= 70).length,
    Medium: rows.filter((r) => r.priority >= 45 && r.priority < 70).length,
    Low: rows.filter((r) => r.priority < 45).length,
  };
  return {
    today,
    rows,
    buckets,
    bands,
    totalExposure: rows.reduce((n, r) => n + (r.exposureDollars ?? 0), 0),
    anyDemo: rows.some((r) => r.exposureIsDemo),
  };
}
