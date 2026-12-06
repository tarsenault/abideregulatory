import "server-only";
import { db } from "@/lib/db";
import { SPEND_CATEGORIES, type SpendCategoryValue } from "./categories";

export type WellSpendRow = {
  wellId: string;
  licenceNumber: string;
  uwi: string | null;
  byCategory: Record<SpendCategoryValue, bigint>;
  total: bigint;
  entries: number;
};

const emptyCategories = () =>
  Object.fromEntries(SPEND_CATEGORIES.map((c) => [c.value, 0n])) as Record<SpendCategoryValue, bigint>;

export async function loadYearSpend(tenantId: string, year: number) {
  const entries = await db.closureSpend.findMany({
    where: { tenantId, spendYear: year },
    orderBy: [{ createdAt: "desc" }],
    include: { well: { select: { licenceNumber: true, uwi: true } } },
    take: 5000,
  });

  const byWell = new Map<string, WellSpendRow>();
  const totals = emptyCategories();
  let grand = 0n;
  for (const e of entries) {
    let row = byWell.get(e.wellId);
    if (!row) {
      row = {
        wellId: e.wellId,
        licenceNumber: e.well.licenceNumber,
        uwi: e.well.uwi,
        byCategory: emptyCategories(),
        total: 0n,
        entries: 0,
      };
      byWell.set(e.wellId, row);
    }
    row.byCategory[e.category] += e.amountCents;
    row.total += e.amountCents;
    row.entries += 1;
    totals[e.category] += e.amountCents;
    grand += e.amountCents;
  }

  const wells = [...byWell.values()].sort((a, b) => a.licenceNumber.localeCompare(b.licenceNumber));
  return { entries, wells, totals, grand };
}

// Directive 088 spend for a calendar year is reported in OneStop by March 31 of the following year.
export const reportDueLabel = (year: number) => `March 31, ${year + 1}`;
