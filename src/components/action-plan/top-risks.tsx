import Link from "next/link";
import { fmtDollars } from "@/lib/liability";
import { KIND_LABEL, priorityBand } from "@/lib/reconcile/copy";
import { DIRECTIVE_FOR_KIND, type loadRollup } from "@/lib/action-plan/rollup";

type Rollup = Awaited<ReturnType<typeof loadRollup>>;

export function TopRisks({ rollup, spendYear, spendDollars }: { rollup: Rollup; spendYear: number; spendDollars: number }) {
  const top = rollup.rows.slice(0, 5);
  const overdue = rollup.buckets.find((b) => b.key === "overdue")?.count ?? 0;
  const tiles = [
    { label: "High priority", value: rollup.bands.High, flag: rollup.bands.High > 0 },
    { label: "Medium priority", value: rollup.bands.Medium, flag: false },
    { label: "Low priority", value: rollup.bands.Low, flag: false },
    { label: "Overdue", value: overdue, flag: overdue > 0 },
  ];
  return (
    <div className="flex flex-col gap-8">
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-ink/10 bg-ink/10 md:grid-cols-5">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col gap-1 bg-paper-soft p-5">
            <dt className={`font-mono text-[11px] ${t.flag ? "text-flag" : "text-ink-60"}`}>{t.label}</dt>
            <dd className="text-2xl font-medium tabular-nums text-ink">{t.value}</dd>
          </div>
        ))}
        <div className="col-span-2 flex flex-col gap-1 bg-paper-soft p-5 md:col-span-1">
          <dt className="font-mono text-[11px] text-ink-60">Closure spend {spendYear}</dt>
          <dd className="text-2xl font-medium tabular-nums text-ink">{fmtDollars(spendDollars)}</dd>
          <dd className="text-xs text-ink-60">
            <Link href="/closure/spend" className="underline underline-offset-4 hover:text-ink">
              Recorded spend
            </Link>{" "}
            · Directive 088
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h3 className="text-base font-medium text-ink">Top 5 risks</h3>
          <Link href="/inventory/action-plan" className="text-sm text-ink underline underline-offset-4">
            Full action plan →
          </Link>
        </div>
        {top.length === 0 ? (
          <p className="rounded-md border border-dashed border-ink/25 bg-paper-soft p-6 text-sm text-ink-60">
            No open deficiencies. Run reconciliation from the inventory page after each AER release.
          </p>
        ) : (
          <ol className="flex flex-col divide-y divide-ink/10 rounded-md border border-ink/10 bg-paper-soft">
            {top.map((r, n) => (
              <li key={r.id} className="flex flex-col gap-2 p-5 md:flex-row md:items-center md:justify-between md:gap-8">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-60">
                    <span className="sr-only">Rank {n + 1}.</span>
                    <span className={priorityBand(r.priority) === "High" ? "text-flag" : undefined}>
                      {priorityBand(r.priority)} priority
                    </span>
                    <span>{KIND_LABEL[r.kind]}</span>
                    <span title={DIRECTIVE_FOR_KIND[r.kind].topic}>{DIRECTIVE_FOR_KIND[r.kind].code}</span>
                    {r.licenceNumber ? <span className="text-ink">{r.licenceNumber}</span> : null}
                    {r.bucket === "overdue" ? <span className="text-flag">Overdue</span> : null}
                  </div>
                  <p className="text-pretty text-sm text-ink">{r.title}</p>
                </div>
                <div className="flex shrink-0 gap-6 text-sm tabular-nums md:text-right">
                  <span className="text-ink-60">
                    {r.dueDate ? `Due ${r.dueDate.toISOString().slice(0, 10)}` : "No due date"}
                  </span>
                  <span className="text-ink">{r.exposureDollars === null ? "No cost figure" : fmtDollars(r.exposureDollars)}</span>
                </div>
              </li>
            ))}
          </ol>
        )}
        <p className="text-xs leading-relaxed text-ink-45">
          Ranked by priority, then planning cost (the larger of AER-derived and your estimate). Directive references are
          a starting point; have a qualified professional confirm them before filing with the AER.
        </p>
      </div>
    </div>
  );
}
