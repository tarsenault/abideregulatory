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

export const ENTRY_LIST_LIMIT = 5000;

const emptyCategories = () =>
  Object.fromEntries(SPEND_CATEGORIES.map((c) => [c.value, 0n])) as Record<SpendCategoryValue, bigint>;

export async function loadYearSpend(tenantId: string, year: number) {
  const where = { tenantId, spendYear: year };

  // Totals come from a database aggregate so they stay exact however many
  // entries exist; only the itemised list is capped.
  const [groups, entries] = await Promise.all([
    db.closureSpend.groupBy({
      by: ["wellId", "category"],
      where,
      _sum: { amountCents: true },
      _count: { _all: true },
    }),
    db.closureSpend.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      include: { well: { select: { licenceNumber: true, uwi: true } } },
      take: ENTRY_LIST_LIMIT,
    }),
  ]);

  const wellIds = [...new Set(groups.map((g) => g.wellId))];
  const wellInfo = wellIds.length
    ? await db.well.findMany({
        where: { tenantId, id: { in: wellIds } },
        select: { id: true, licenceNumber: true, uwi: true },
      })
    : [];
  const infoById = new Map(wellInfo.map((w) => [w.id, w]));

  const byWell = new Map<string, WellSpendRow>();
  const totals = emptyCategories();
  let grand = 0n;
  let entryCount = 0;
  for (const g of groups) {
    const sum = g._sum.amountCents ?? 0n;
    let row = byWell.get(g.wellId);
    if (!row) {
      const info = infoById.get(g.wellId);
      row = {
        wellId: g.wellId,
        licenceNumber: info?.licenceNumber ?? "Unknown",
        uwi: info?.uwi ?? null,
        byCategory: emptyCategories(),
        total: 0n,
        entries: 0,
      };
      byWell.set(g.wellId, row);
    }
    row.byCategory[g.category] += sum;
    row.total += sum;
    row.entries += g._count._all;
    totals[g.category] += sum;
    grand += sum;
    entryCount += g._count._all;
  }

  const wells = [...byWell.values()].sort((a, b) => a.licenceNumber.localeCompare(b.licenceNumber));
  return { entries, entryCount, wells, totals, grand };
}

// Directive 088 spend for a calendar year is reported in OneStop by March 31 of the following year.
export const reportDueLabel = (year: number) => `March 31, ${year + 1}`;
