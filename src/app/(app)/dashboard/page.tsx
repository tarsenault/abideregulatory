import Link from "next/link";
import { getTenantContext, tenantDashboardKpis } from "@/lib/tenant";
import { db } from "@/lib/db";
import { loadRollup } from "@/lib/action-plan/rollup";
import { TopRisks } from "@/components/action-plan/top-risks";
import { albertaToday } from "@/lib/closure-spend/categories";
import {
  PageHeader,
  Section,
  Figure,
  Rule,
  MetaChip,
  SourceTag,
} from "@/components/page-chrome";

function fmtCents(cents: bigint | null) {
  if (cents === null || cents === undefined) return "—";
  const dollars = Number(cents) / 100;
  return `$${dollars.toLocaleString("en-CA", { maximumFractionDigits: 0 })}`;
}

export default async function DashboardPage() {
  const ctx = await getTenantContext();
  const kpis = await tenantDashboardKpis(ctx);

  const sumResult = await db.well.aggregate({
    where: { tenantId: ctx.tenantId },
    _sum: { operatorAssumptionCents: true },
  });
  const operatorAssumptionTotal = sumResult._sum.operatorAssumptionCents;
  const spendYear = Number(albertaToday().slice(0, 4));
  const [rollup, spend] = await Promise.all([
    loadRollup(ctx.tenantId),
    db.closureSpend.aggregate({
      where: { tenantId: ctx.tenantId, spendYear },
      _sum: { amountCents: true },
    }),
  ]);
  const spendDollars = Number(spend._sum?.amountCents ?? 0n) / 100;

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title={`${ctx.tenantSlug}.`}
        italicTail="A snapshot of your wells and closure obligations."
        lede="Every figure names its source. AER-official figures appear once a reconciliation run against the published Well Licence List completes."
        meta={
          <>
            <MetaChip>Tenant · {ctx.tenantSlug}</MetaChip>
            <MetaChip>Role · {ctx.role.toLowerCase()}</MetaChip>
            <MetaChip>Phase 1 scaffold</MetaChip>
          </>
        }
      />

      <Section eyebrow="Inventory & liability" title="Your well file today">
        <div className="grid gap-4 md:grid-cols-4">
          <Figure
            label="Wells on file"
            value={kpis.wellCount.toLocaleString()}
            caption="Across all statuses"
            source="operator-entered"
          />
          <Figure
            label="Inactive wells"
            value={kpis.inactiveCount.toLocaleString()}
            caption="Candidates for closure planning"
            source="operator-entered"
          />
          <Figure
            label="Operator-assumed liability"
            value={fmtCents(operatorAssumptionTotal)}
            caption="Sum of your own cost entries"
            source="operator-assumption"
          />
          <Figure
            label="AER-official liability"
            value="—"
            caption="Published after reconciliation"
            source="pending"
          />
        </div>
      </Section>

      <Section eyebrow="Compliance against AER records" title="What needs fixing first">
        <TopRisks rollup={rollup} spendYear={spendYear} spendDollars={spendDollars} />
      </Section>

      <Section eyebrow="Four-figure cost model" title="How each number earns its place">
        <div className="grid gap-5 border-t border-ink/10 pt-6 md:grid-cols-4">
          {[
            {
              n: "I",
              title: "AER-official",
              body: "Published Directive 011 figure for the licence. Only this one can be quoted to the regulator.",
              kind: "aer-official" as const,
            },
            {
              n: "II",
              title: "AER-derived",
              body: "Our calc on the same methodology against public inputs. Named as derived, never as official.",
              kind: "aer-derived" as const,
            },
            {
              n: "III",
              title: "Operator assumption",
              body: "Your own cost entry. Used in scenarios; never promoted to AER-anything.",
              kind: "operator-assumption" as const,
            },
            {
              n: "IV",
              title: "Model output",
              body: "Scenario planner result (match-and-bank, accelerate, minimum compliance).",
              kind: "model" as const,
            },
          ].map((f) => (
            <div key={f.n} className="pr-4">
              <div className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
                Figure {f.n}
              </div>
              <div className="mt-3 text-xl font-medium leading-[1.3]">{f.title}</div>
              <p className="mt-3 text-sm leading-relaxed text-ink-60">{f.body}</p>
              <div className="mt-4">
                <SourceTag kind={f.kind} />
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Rule />

      <Section>
        <div className="flex flex-wrap items-baseline justify-between gap-6">
          <div className="max-w-xl">
            <p className="eyebrow">Next</p>
            <p className="mt-4 font-light text-2xl leading-snug tracking-tightish">
              Open your well inventory, or start a closure plan against your{" "}
              <em className="text-ink-60">2026 licensee quota.</em>
            </p>
          </div>
          <div className="flex gap-3">
            <Link
              href="/inventory"
              className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm text-paper hover:bg-ink/90"
            >
              Well inventory →
            </Link>
            <Link
              href="/closure"
              className="inline-flex h-11 items-center rounded-full border border-ink/25 bg-paper px-5 text-sm text-ink hover:border-ink/40"
            >
              Closure planning
            </Link>
          </div>
        </div>
      </Section>
    </div>
  );
}
