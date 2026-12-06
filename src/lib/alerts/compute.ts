import "server-only";
import { db } from "@/lib/db";
import { analyseWells } from "@/lib/liability";

const DAY_MS = 24 * 60 * 60 * 1000;
export const LOOKAHEAD_DAYS = 30;
const MILESTONES = [5, 10] as const;

export type WeeklyAlerts = {
  reachingInactive: Record<(typeof MILESTONES)[number], number>;
  missingFromAer: number;
  uploadsInReview: number;
  pendingRows: number;
  newAerRelease: string | null;
};

export const hasAlerts = (a: WeeklyAlerts) =>
  a.reachingInactive[5] + a.reachingInactive[10] + a.missingFromAer + a.uploadsInReview > 0 || a.newAerRelease !== null;

// Everything here comes from the portal's own data; nothing is sent to the AI.
export async function computeWeeklyAlerts(tenantId: string, now = new Date()): Promise<WeeklyAlerts> {
  const [wells, uploadsInReview, pendingRows, release, aerLoaded] = await Promise.all([
    db.well.findMany({ where: { tenantId } }),
    db.upload.count({ where: { tenantId, status: "REVIEW" } }),
    db.uploadRow.count({ where: { tenantId, decision: "PENDING", upload: { status: "REVIEW" } } }),
    db.aerDatasetRelease.findFirst({ where: { dataset: "ST37" }, orderBy: { loadedAt: "desc" } }),
    db.aerWell.count({ take: 1 }),
  ]);

  const today = analyseWells(wells, now);
  const ahead = new Map(analyseWells(wells, new Date(now.getTime() + LOOKAHEAD_DAYS * DAY_MS)).map((r) => [r.id, r]));
  const reachingInactive = { 5: 0, 10: 0 } as WeeklyAlerts["reachingInactive"];
  for (const r of today) {
    if (r.status === "ACTIVE" || r.status === "RECLAIMED" || r.inactiveYears === null) continue;
    const later = ahead.get(r.id)?.inactiveYears ?? 0;
    for (const m of MILESTONES) if (r.inactiveYears < m && later >= m) reachingInactive[m]++;
  }

  // Only meaningful once the AER reference list has been loaded.
  let missingFromAer = 0;
  const matchedUwis = wells
    .filter((w) => w.uwi && (w.matchConfidence === "HIGH" || w.matchConfidence === "MEDIUM"))
    .map((w) => w.uwi as string);
  if (aerLoaded > 0 && matchedUwis.length > 0) {
    const found = await db.aerWell.count({ where: { uwi: { in: matchedUwis } } });
    missingFromAer = new Set(matchedUwis).size - found;
  }

  const newAerRelease =
    release && now.getTime() - release.loadedAt.getTime() < 7 * DAY_MS ? release.release : null;

  return { reachingInactive, missingFromAer, uploadsInReview, pendingRows, newAerRelease };
}
