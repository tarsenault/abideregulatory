import { getTenantContext } from "@/lib/tenant";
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

  return (
    <div>
      <PageHeader
        number="03"
        eyebrow="Closure planning"
        title="Build a five-year plan"
        italicTail="against your licensee quota."
        lede="Three scenarios, same inventory. Every planned line names its source — one of AER-official, AER-derived, operator assumption, or model."
        meta={
          <>
            <MetaChip>Tenant · {ctx.tenantSlug}</MetaChip>
            <MetaChip>Directive 088 · Licensee quota</MetaChip>
            <MetaChip>Horizon · 5 years</MetaChip>
          </>
        }
      />

      <Section eyebrow="Scenarios" title="Pick the strategy that matches your capital plan">
        <div className="mt-2 grid gap-6 md:grid-cols-3">
          {SCENARIOS.map((s) => (
            <article
              key={s.kind}
              className="flex flex-col rounded-sm border border-ink/10 bg-paper-soft p-7"
            >
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-45">
                Scenario {s.n}
              </div>
              <h3 className="mt-4 font-serif text-2xl tracking-tightish">{s.kind}</h3>
              <p className="mt-3 font-serif text-base italic text-ink-60">{s.tagline}</p>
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
              <em className="font-serif italic">source of that cost figure</em>.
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

          <div className="rounded-sm border border-ink/10 bg-paper-soft p-6">
            <div className="eyebrow">Example line</div>
            <div className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-45">
                Licence
              </span>
              <span className="font-mono text-ink">0345678</span>
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-45">
                Planned year
              </span>
              <span className="font-mono text-ink">2028</span>
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-45">
                Planned cost
              </span>
              <span className="font-mono text-ink">$112,000</span>
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-45">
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
        <div className="rounded-sm border border-dashed border-ink/25 bg-paper-soft p-10">
          <div className="eyebrow">Phase 2</div>
          <p className="mt-4 max-w-2xl font-serif text-xl leading-snug tracking-tightish text-ink">
            The scenario engine runs once the AER Well Licence List importer lands.{" "}
            <em className="font-light italic text-ink-60">
              Until then, this screen describes the model your team will plan against.
            </em>
          </p>
        </div>
      </Section>
    </div>
  );
}
