import Link from "next/link";
import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { analyseWells, fmtYears } from "@/lib/liability";
import { ClosurePlanner, type PlannerWell } from "@/components/closure/closure-planner";
import { PageHeader, Section, Rule, MetaChip, SourceTag } from "@/components/page-chrome";

const SCENARIOS = [
  {
    n: "I",
    kind: "Match & bank",
    tagline: "Match this year's quota, bank the surplus.",
    body: "Spend to your 2026 licensee quota exactly. Any closures past the quota count as banked spend for future years.",
    best: "Mature producers with predictable cash flow and 5+ years of inactive inventory.",
  },
  {
    n: "II",
    kind: "Accelerate > 5y",
    tagline: "Pull forward closures to drive aging down.",
    body: "Front-load closures beyond the quota to reduce the inactive-aging portion of your file. Trades near-term spend for lower future quotas.",
    best: "Operators with aging long-tail inventory nearing D-013 compliance limits.",
  },
  {
    n: "III",
    kind: "Minimum compliance",
    tagline: "Spend the quota exactly, no more.",
    body: "Lowest-cash scenario. Match the quota line-for-line, no banking, no acceleration.",
    best: "Juniors managing capital tightly; carries the highest future quota risk.",
  },
];

export default async function ClosurePage() {
  const ctx = await getTenantContext();
  const wells = await db.well.findMany({ where: { tenantId: ctx.tenantId }, take: 500 });
  const candidates: PlannerWell[] = analyseWells(wells)
    .filter((w) => w.status !== "ACTIVE" && w.status !== "RECLAIMED" && w.planningCostDollars !== null)
    .sort((a, b) => b.priority - a.priority)
    .map((w) => ({
      id: w.id,
      licenceNumber: w.licenceNumber,
      uwi: w.uwi,
      status: w.status,
      inactiveLabel: fmtYears(w.inactiveYears),
      operatorDollars: w.operatorDollars,
      derivedDollars: w.derivedDollars,
      derivedIsDemo: w.derivedIsDemo,
      planningCostDollars: w.planningCostDollars,
      priority: w.priority,
      priorityBand: w.priorityBand,
      requirementLabel: w.requirement.label,
    }));

  return (
    <div>
      <PageHeader
        eyebrow="Closure planning"
        title="Build a five-year plan"
        italicTail="against your licensee quota."
        lede="Three scenarios, same inventory. Every planned line names its source — one of AER-official, AER-derived, operator assumption, or model."
        meta={
          <>
            <MetaChip>Tenant · {ctx.tenantSlug}</MetaChip>
            <MetaChip>Directive 088 · Licensee quota</MetaChip>
            <MetaChip>Horizon · 5 years</MetaChip>
            <MetaChip>
              <Link href="/closure/spend" className="underline underline-offset-4 hover:text-ink">
                Record actual closure spend
              </Link>
            </MetaChip>
          </>
        }
      />

      <Section eyebrow="Closure planner" title="Pick wells, check them against your budget, export the plan">
        {candidates.length ? (
          <ClosurePlanner wells={candidates} defaultBudget={500000} />
        ) : (
          <p className="text-sm text-ink-60">
            No inactive, suspended or abandoned wells with a cost figure yet. Add operator estimates or run
            reconciliation on the inventory page.
          </p>
        )}
      </Section>

      <Rule />

      <Section eyebrow="Scenarios" title="Pick the strategy that matches your capital plan">
        <div className="mt-2 grid gap-6 md:grid-cols-3">
          {SCENARIOS.map((s) => (
            <article
              key={s.kind}
              className="flex flex-col rounded-md border border-ink/10 bg-paper-soft p-7"
            >
              <div className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
                Scenario {s.n}
              </div>
              <h3 className="mt-4 text-[26px] font-light leading-[1.3] tracking-[-0.012em]">{s.kind}</h3>
              <p className="mt-3 font-light text-base text-ink-60">{s.tagline}</p>
              <p className="mt-5 text-sm leading-relaxed text-ink">{s.body}</p>
              <div className="mt-6 border-t border-ink/10 pt-4">
                <div className="eyebrow">Best for</div>
                <p className="mt-2 text-xs leading-relaxed text-ink-60">{s.best}</p>
              </div>
            </article>
          ))}
        </div>
      </Section>

      <Rule />

      <Section eyebrow="Mechanics" title="Every line on your plan carries its provenance">
        <div className="grid gap-10 md:grid-cols-2">
          <div>
            <p className="text-base leading-relaxed text-ink">
              The planner produces a line per well per year. Each line records the licence
              number, the planned year, the cost cents, and — critically — the{" "}
              <em className="">source of that cost figure</em>.
            </p>
            <p className="mt-5 text-sm leading-relaxed text-ink-60">
              An operator assumption can never be exported as an AER-official liability. A
              model figure can never be silently promoted to AER-derived. The names stay
              with the numbers from entry to board report.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <SourceTag kind="aer-official" />
              <SourceTag kind="aer-derived" />
              <SourceTag kind="operator-assumption" />
              <SourceTag kind="model" />
            </div>
          </div>

          <div className="rounded-md border border-ink/10 bg-paper-soft p-6">
            <div className="eyebrow">Example line</div>
            <div className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
              <span className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
                Licence
              </span>
              <span className="font-mono text-ink">0345678</span>
              <span className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
                Planned year
              </span>
              <span className="font-mono text-ink">2028</span>
              <span className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
                Planned cost
              </span>
              <span className="font-mono text-ink">$112,000</span>
              <span className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
                Source
              </span>
              <span>
                <SourceTag kind="operator-assumption" />
              </span>
            </div>
          </div>
        </div>
      </Section>

      <Rule />

      <Section>
        <div className="rounded-md border border-dashed border-ink/25 bg-paper-soft p-10">
          <div className="eyebrow">Phase 2</div>
          <p className="mt-4 max-w-2xl font-light text-xl leading-snug tracking-tightish text-ink">
            The scenario engine runs once the AER Well Licence List importer lands.{" "}
            <em className="text-ink-60">
              Until then, this screen describes the model your team will plan against.
            </em>
          </p>
        </div>
      </Section>
    </div>
  );
}
