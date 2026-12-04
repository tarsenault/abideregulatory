import Link from "next/link";
import { getTenantContext, tenantDashboardKpis } from "@/lib/tenant";
import { db } from "@/lib/db";

function fmtCents(cents: bigint | null) {
  if (cents === null) return "—";
  const dollars = Number(cents) / 100;
  return `$${dollars.toLocaleString("en-CA", { maximumFractionDigits: 0 })}`;
}

export default async function DashboardPage() {
  const ctx = await getTenantContext();
  const kpis = await tenantDashboardKpis(ctx);

  // Sum of operator-assumption liabilities. Labelled as operator-entered,
  // never as an AER figure.
  const sumResult = await db.well.aggregate({
    where: { tenantId: ctx.tenantId },
    _sum: { operatorAssumptionCents: true },
  });
  const operatorAssumptionTotal = sumResult._sum.operatorAssumptionCents;

  const tiles = [
    { label: "Wells on file", value: kpis.wellCount.toLocaleString(), caption: "across all statuses" },
    { label: "Inactive wells", value: kpis.inactiveCount.toLocaleString(), caption: "candidates for closure planning" },
    { label: "Operator-assumed liability", value: fmtCents(operatorAssumptionTotal), caption: "sum of your own cost entries" },
    { label: "Uploads", value: kpis.uploadCount.toLocaleString(), caption: "CSV reconciliations to date" },
  ];

  return (
    <div>
      <p className="eyebrow">Overview</p>
      <h1 className="mt-4 font-serif text-4xl tracking-tighter2">
        {ctx.tenantSlug} · Operator dashboard
      </h1>
      <p className="mt-3 max-w-xl text-sm text-ink-60">
        A snapshot of your well inventory. Every figure names its source. Figures
        marked AER-official appear only after a reconciliation run against the
        published Well Licence List.
      </p>

      <div className="mt-10 grid gap-5 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded border border-ink/10 bg-paper-soft p-5">
            <div className="eyebrow">{t.label}</div>
            <div className="mt-4 font-serif text-3xl tracking-tightish">{t.value}</div>
            <div className="mt-2 text-xs text-ink-60">{t.caption}</div>
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link
          href="/inventory"
          className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm text-paper hover:bg-ink/90"
        >
          View well inventory
        </Link>
        <Link
          href="/closure"
          className="inline-flex h-10 items-center rounded-full border border-ink/20 bg-paper px-5 text-sm text-ink hover:border-ink/40"
        >
          Closure planning
        </Link>
      </div>

      <div className="mt-12 rounded border border-ink/10 bg-paper-soft p-6">
        <div className="eyebrow">Phase 1 scaffold</div>
        <p className="mt-3 text-sm text-ink-60">
          Still to come: AER Well Licence List + Inactive Well Licence List ingestion,
          CSV reconciliation, scenario engine for Directive 088 quotas, and the
          grounded assistant with directive citations.
        </p>
      </div>
    </div>
  );
}
