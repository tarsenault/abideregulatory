import { fmtDollars } from "@/lib/liability";
import type { loadRollup } from "@/lib/action-plan/rollup";

type Rollup = Awaited<ReturnType<typeof loadRollup>>;

export function ScheduleSummary({ rollup }: { rollup: Rollup }) {
  return (
    <section aria-labelledby="schedule-heading" className="mt-10 flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="schedule-heading" className="eyebrow">
          30 / 60 / 90-day schedule
        </h2>
        <p className="font-mono text-[11px] text-ink-45">
          Open items by due date · planning cost from your well file{rollup.anyDemo ? " (includes demo figures)" : ""}
        </p>
      </div>
      <ol className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-ink/10 bg-ink/10 sm:grid-cols-2 lg:grid-cols-5">
        {rollup.buckets.map((b) => (
          <li key={b.key} className="flex flex-col gap-1 bg-paper-soft p-5">
            <span className={`font-mono text-[11px] ${b.key === "overdue" && b.count ? "text-flag" : "text-ink-60"}`}>
              {b.label}
            </span>
            <span className="text-2xl font-medium tabular-nums text-ink">{b.count}</span>
            <span className="text-xs text-ink-60">
              {b.count ? `${fmtDollars(b.exposureDollars)} at stake` : "Nothing due"}
              {b.unassigned ? ` · ${b.unassigned} unassigned` : ""}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
