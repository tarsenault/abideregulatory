import Link from "next/link";
import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { PageHeader, Rule, MetaChip } from "@/components/page-chrome";
import { LiabilitySummary, DemoTag } from "@/components/inventory/liability-summary";
import { ReconciliationPanel } from "@/components/inventory/reconciliation-panel";
import { reconciliationOverview } from "@/lib/reconcile/run";
import {
  analyseWells,
  summarise,
  fmtDollars,
  fmtPct,
  fmtYears,
  CLOSURE_QUOTA_FACTS,
  type WellAnalysis,
} from "@/lib/liability";

function Empty() {
  return <span className="font-sans text-ink-45">—</span>;
}

const STATUS_CHIP: Record<string, string> = {
  ACTIVE: "border-prairie-field/60 text-prairie-field",
  INACTIVE: "border-ink/35 text-ink",
  SUSPENDED: "border-ink/25 text-ink-60",
  ABANDONED: "border-ink/15 text-ink-45",
  RECLAIMED: "border-ink/20 text-ink-60",
  UNKNOWN: "border-ink/15 text-ink-45",
};

const BAND_CHIP: Record<string, string> = {
  High: "bg-ink text-paper-soft",
  Medium: "border border-ink/35 text-ink",
  Low: "border border-ink/15 text-ink-45",
};

const MATCH_COPY: Record<string, string> = {
  HIGH: "high",
  MEDIUM: "medium",
  LOW: "low",
  NO_MATCH: "no match",
  NOT_RUN: "not run",
};

const SORTS = {
  priority: { label: "Priority", key: (r: WellAnalysis) => r.priority },
  gap: { label: "Gap $", key: (r: WellAnalysis) => r.gapDollars },
  gapPct: { label: "Gap %", key: (r: WellAnalysis) => r.gapPct },
  inactive: { label: "Inactive for", key: (r: WellAnalysis) => r.inactiveYears },
} as const;
type SortKey = keyof typeof SORTS;

function sortRows(rows: WellAnalysis[], sort: SortKey) {
  const key = SORTS[sort].key;
  return [...rows].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka === null && kb === null) return a.licenceNumber.localeCompare(b.licenceNumber);
    if (ka === null) return 1;
    if (kb === null) return -1;
    return kb - ka || a.licenceNumber.localeCompare(b.licenceNumber);
  });
}

function SortHeader({ sortKey, active }: { sortKey: SortKey; active: SortKey }) {
  const on = sortKey === active;
  return (
    <th className="px-5 py-4" aria-sort={on ? "descending" : "none"} scope="col">
      <Link
        href={`/inventory?sort=${sortKey}`}
        scroll={false}
        className={`inline-flex items-center gap-1 underline-offset-4 hover:underline ${on ? "text-ink" : ""}`}
      >
        {SORTS[sortKey].label}
        <span aria-hidden="true">{on ? "↓" : "↕"}</span>
      </Link>
    </th>
  );
}

const EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string }>;
}) {
  const ctx = await getTenantContext();
  const { sort: rawSort } = await searchParams;
  const sort: SortKey = rawSort && rawSort in SORTS ? (rawSort as SortKey) : "priority";

  const wells = await db.well.findMany({
    where: { tenantId: ctx.tenantId },
    orderBy: [{ licenceNumber: "asc" }],
    take: 500,
  });
  const docGroups = await db.wellDocument.groupBy({
    by: ["wellId"],
    where: { tenantId: ctx.tenantId },
    _count: { _all: true },
  });
  const docCounts = new Map(docGroups.map((g) => [g.wellId, g._count._all]));

  const analysed = analyseWells(wells);
  const recon = await reconciliationOverview(ctx.tenantId);
  const summary = summarise(analysed);
  const rows = sortRows(analysed, sort);
  const total = wells.length;
  const byStatus = wells.reduce<Record<string, number>>((acc, w) => {
    acc[w.status] = (acc[w.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <PageHeader
        eyebrow="Well inventory"
        title="Your well file"
        italicTail="— where your numbers differ from the regulator's."
        lede="Each well shows your cost assumption next to the AER-derived figure, the gap between them, and what the AER expects you to do next. Sort by gap to see where your estimates run low."
        meta={
          <>
            <MetaChip>Tenant · {ctx.tenantSlug}</MetaChip>
            <MetaChip>
              {total} wells ·{" "}
              {Object.entries(byStatus)
                .map(([s, n]) => `${n} ${s.toLowerCase()}`)
                .join(", ")}
            </MetaChip>
            <MetaChip>Source · operator upload</MetaChip>
            <MetaChip>
              <Link href="/inventory/upload" className="underline underline-offset-4 hover:text-ink">
                Upload wells
              </Link>
            </MetaChip>
          </>
        }
      />

      {total === 0 ? (
        <div className="mt-10 rounded-md border border-dashed border-ink/25 bg-paper-soft p-12 text-center">
          <div className="eyebrow">No wells yet</div>
          <p className="mx-auto mt-4 max-w-md font-light text-xl leading-snug tracking-tightish text-ink">
            Upload your well list to begin.{" "}
            <em className="text-ink-60">Each row is matched to the AER before it&apos;s added.</em>
          </p>
        </div>
      ) : (
        <>
          <LiabilitySummary s={summary} wellCount={total} />

          <ReconciliationPanel {...recon} canEdit={EDIT_ROLES.has(ctx.role)} />

          <section aria-labelledby="wells-heading" className="mt-12">
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <h2 id="wells-heading" className="eyebrow">
                Wells · sorted by {SORTS[sort].label.toLowerCase()}
              </h2>
              <p className="flex items-center gap-2 text-xs text-ink-60">
                <span className="inline-block h-3 w-3 rounded-sm bg-flag-tint ring-1 ring-flag/40" aria-hidden="true" />
                Shaded rows: your estimate is below the AER-derived figure
              </p>
            </div>

            <div className="mt-4 overflow-x-auto rounded-md border border-ink/10 bg-paper-soft">
              <table className="min-w-full text-sm">
                <caption className="sr-only">
                  Wells with operator estimate, AER-derived liability, gap, closure priority and AER requirement
                </caption>
                <thead>
                  <tr className="border-b border-ink/10 bg-paper-deep text-left font-mono text-[11px] tracking-[0.02em] text-ink-60">
                    <th className="px-5 py-4" scope="col">Licence · UWI</th>
                    <th className="px-5 py-4" scope="col">Status</th>
                    <SortHeader sortKey="inactive" active={sort} />
                    <th className="px-5 py-4 text-right" scope="col">Operator estimate</th>
                    <th className="px-5 py-4 text-right" scope="col">AER derived</th>
                    <SortHeader sortKey="gap" active={sort} />
                    <SortHeader sortKey="gapPct" active={sort} />
                    <SortHeader sortKey="priority" active={sort} />
                    <th className="px-5 py-4" scope="col">What the AER requires</th>
                    <th className="px-5 py-4" scope="col">Match</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.id}
                      className={`border-b border-ink/5 align-top last:border-0 ${
                        r.underEstimated ? "bg-flag-tint/70" : "hover:bg-paper-deep/60"
                      }`}
                    >
                      <td className="px-5 py-4">
                        <div className="font-mono text-xs text-ink">{r.licenceNumber}</div>
                        <div className="mt-1 font-mono text-[11px] text-ink-60">{r.uwi ?? "—"}</div>
                        <a
                          href={`/api/wells/${r.id}/audit-pack`}
                          className="mt-2 inline-flex font-mono text-[11px] text-ink-60 underline underline-offset-4 hover:text-ink"
                          aria-label={`Download audit pack for licence ${r.licenceNumber}`}
                        >
                          Audit pack (PDF)
                        </a>
                        <Link
                          href={`/inventory/${r.id}/documents`}
                          className="mt-1 flex font-mono text-[11px] text-ink-60 underline underline-offset-4 hover:text-ink"
                          aria-label={`Documents for licence ${r.licenceNumber}`}
                        >
                          Documents{docCounts.get(r.id) ? ` (${docCounts.get(r.id)})` : ""}
                        </Link>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] tracking-[0.02em] ${
                            STATUS_CHIP[r.status] ?? STATUS_CHIP.UNKNOWN
                          }`}
                        >
                          {r.status.toLowerCase()}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-ink">
                        {fmtYears(r.inactiveYears) ?? <Empty />}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right tabular-nums text-ink">
                        {fmtDollars(r.operatorDollars) ?? <Empty />}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right tabular-nums text-ink">
                        {r.derivedDollars !== null ? (
                          <span className="inline-flex items-center gap-2">
                            {fmtDollars(r.derivedDollars)}
                            {r.derivedIsDemo ? <DemoTag /> : null}
                          </span>
                        ) : (
                          <Empty />
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap px-5 py-4 text-right tabular-nums ${
                          r.underEstimated ? "font-medium text-flag" : "text-ink-60"
                        }`}
                      >
                        {fmtDollars(r.gapDollars, { signed: true }) ?? <Empty />}
                      </td>
                      <td
                        className={`whitespace-nowrap px-5 py-4 text-right tabular-nums ${
                          r.underEstimated ? "font-medium text-flag" : "text-ink-60"
                        }`}
                      >
                        {r.gapPct !== null ? (
                          <span className="inline-flex items-center gap-2">
                            {fmtPct(r.gapPct, { signed: true })}
                            {r.underEstimated ? (
                              <span className="rounded-full border border-flag/50 px-2 py-0.5 font-mono text-[10px] tracking-[0.04em]">
                                Too low
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <Empty />
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-2 rounded-full px-2.5 py-0.5 font-mono text-[11px] tracking-[0.02em] ${BAND_CHIP[r.priorityBand]}`}
                        >
                          {r.priority} · {r.priorityBand.toLowerCase()}
                        </span>
                      </td>
                      <td className="min-w-72 max-w-md px-5 py-4">
                        <div className="text-sm text-ink">{r.requirement.label}</div>
                        <div className="mt-1 text-xs leading-relaxed text-ink-60">{r.requirement.detail}</div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-mono text-[11px] tracking-[0.02em] text-ink-45">
                        <span className={r.match === "NO_MATCH" && !r.reviewedAt ? "text-flag" : ""}>
                          {MATCH_COPY[r.match]}
                        </span>
                        {r.match === "NO_MATCH" && r.reviewedAt ? " · reviewed" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="mt-5 font-mono text-[11px] tracking-[0.02em] text-ink-45">
              Showing up to 500 wells · Gap = AER-derived minus your estimate · Demo figures are illustrative
            </p>
          </section>
        </>
      )}

      <Rule />

      <section className="grid gap-10 md:grid-cols-2">
        <div>
          <p className="eyebrow">How priority is scored</p>
          <p className="mt-4 text-sm leading-relaxed text-ink-60">
            0 to 100. Time inactive carries the most weight (up to 45, maxing out at 15 years), then
            liability size relative to your largest well (up to 30). Inactive wells that are not
            suspended add 25 because they are outstanding under Directive 013; suspended wells add 10.
            Liability uses the larger of your estimate and the AER-derived figure. 70+ is high, 40 to 69
            medium.
          </p>
          <Link
            href="/closure"
            className="mt-5 inline-flex rounded-full bg-ink px-4 py-2 text-sm text-paper-soft hover:bg-ink-soft"
          >
            Plan closures from this list
          </Link>
        </div>
        <div>
          <p className="eyebrow">AER requirements referenced</p>
          <ul className="mt-4 flex flex-col gap-2 text-sm leading-relaxed text-ink-60">
            <li>
              <span className="font-mono text-ink">D-013</span> · inactive wells must be suspended to the
              requirements of their risk category (low, medium, high).
            </li>
            <li>
              <span className="font-mono text-ink">D-088</span> · {CLOSURE_QUOTA_FACTS.year} industry closure
              quota of {CLOSURE_QUOTA_FACTS.industryQuota}, shared by licensees in proportion to inactive
              liability. Report closure spend in OneStop by {CLOSURE_QUOTA_FACTS.reportBy}. Suspension costs
              don&apos;t count.
            </li>
            <li className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
              Checked against AER guidance, {CLOSURE_QUOTA_FACTS.checked}. Confirm against the current directive
              before filing.
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
