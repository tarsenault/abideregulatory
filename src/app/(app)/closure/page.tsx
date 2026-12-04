import { getTenantContext } from "@/lib/tenant";

export default async function ClosurePage() {
  await getTenantContext();
  return (
    <div>
      <p className="eyebrow">(03) Closure planning</p>
      <h1 className="mt-4 font-serif text-4xl tracking-tighter2">Closure planning engine</h1>
      <p className="mt-3 max-w-xl text-sm text-ink-60">
        Build a five-year plan against your licensee quota. Every line names its source and
        methodology (one of: AER-official, AER-derived, operator assumption, or model).
      </p>

      <div className="mt-10 grid gap-5 md:grid-cols-3">
        {[
          { kind: "Match & bank", desc: "Match your 2026 quota, bank the excess for future years." },
          { kind: "Accelerate > 5y", desc: "Pull forward closures to drive down inactive aging." },
          { kind: "Minimum compliance", desc: "Spend the quota exactly; no banking." },
        ].map((s) => (
          <div key={s.kind} className="rounded border border-ink/10 bg-paper-soft p-5">
            <div className="eyebrow">Scenario</div>
            <div className="mt-3 font-serif text-xl tracking-tightish">{s.kind}</div>
            <div className="mt-3 text-sm text-ink-60">{s.desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
