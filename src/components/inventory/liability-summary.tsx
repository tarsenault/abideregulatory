import { fmtDollars, fmtPct, type summarise } from "@/lib/liability";

type Summary = ReturnType<typeof summarise>;

function DemoTag() {
  return (
    <span className="inline-flex items-center rounded-full border border-ink/25 px-2 py-0.5 font-mono text-[10px] tracking-[0.04em] text-ink-60">
      Demo
    </span>
  );
}

export function LiabilitySummary({ s, wellCount }: { s: Summary; wellCount: number }) {
  const gapUnder = s.gapTotal > 0;
  return (
    <section aria-labelledby="liability-summary" className="mt-10">
      <h2 id="liability-summary" className="eyebrow">
        Liability summary
      </h2>
      <div className="mt-5 grid gap-px overflow-hidden rounded-md border border-ink/10 bg-ink/10 md:grid-cols-2 xl:grid-cols-4">
        <div className="flex flex-col gap-3 bg-paper-soft p-6">
          <div className="font-mono text-[11px] tracking-[0.02em] text-ink-60">Operator-estimated</div>
          <div className="text-[2.4rem] font-light leading-none tracking-[-0.03em]">
            {fmtDollars(s.operatorTotal)}
          </div>
          <p className="text-xs leading-relaxed text-ink-60">
            Your own cost entries across {s.operatorCount} of {wellCount} wells.
          </p>
        </div>
        <div className="flex flex-col gap-3 bg-paper-soft p-6">
          <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.02em] text-ink-60">
            AER-derived {s.anyDemo ? <DemoTag /> : null}
          </div>
          <div className="text-[2.4rem] font-light leading-none tracking-[-0.03em]">
            {s.derivedCount ? fmtDollars(s.derivedTotal) : "—"}
          </div>
          <p className="text-xs leading-relaxed text-ink-60">
            {s.derivedCount
              ? `Same methodology as the AER, on public inputs, across ${s.derivedCount} matched wells.`
              : "Appears once reconciliation matches your wells to AER records."}
          </p>
        </div>
        <div className={`flex flex-col gap-3 p-6 ${gapUnder ? "bg-flag-tint" : "bg-paper-soft"}`}>
          <div className={`font-mono text-[11px] tracking-[0.02em] ${gapUnder ? "text-flag" : "text-ink-60"}`}>
            Gap · AER-derived minus yours
          </div>
          <div
            className={`text-[2.4rem] font-light leading-none tracking-[-0.03em] ${gapUnder ? "text-flag" : ""}`}
          >
            {s.comparedCount ? fmtDollars(s.gapTotal, { signed: true }) : "—"}
          </div>
          <p className={`text-xs leading-relaxed ${gapUnder ? "text-flag" : "text-ink-60"}`}>
            {s.comparedCount
              ? `${fmtPct(s.gapPct, { signed: true })} on the ${s.comparedCount} wells that have both figures.${
                  gapUnder ? " Your estimates run low." : ""
                }`
              : "Needs both your estimate and an AER-derived figure."}
          </p>
        </div>
        <div className="flex flex-col gap-3 bg-paper-soft p-6">
          <div className="font-mono text-[11px] tracking-[0.02em] text-ink-60">Under-estimated wells</div>
          <div className="text-[2.4rem] font-light leading-none tracking-[-0.03em]">
            {s.comparedCount ? `${s.underCount} of ${s.comparedCount}` : "—"}
          </div>
          <p className="text-xs leading-relaxed text-ink-60">
            {s.underCount
              ? `${fmtDollars(s.underTotal)} below the AER-derived figures. Sort by gap to work through them.`
              : "Wells where your estimate is below the AER-derived figure."}
          </p>
        </div>
      </div>
    </section>
  );
}

export { DemoTag };
