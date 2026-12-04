import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";

function fmtCents(cents: bigint | null) {
  if (cents === null) return "—";
  const dollars = Number(cents) / 100;
  return `$${dollars.toLocaleString("en-CA", { maximumFractionDigits: 0 })}`;
}

function fmtDate(d: Date | null) {
  if (!d) return "—";
  return d.toISOString().slice(0, 10);
}

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-900 border-emerald-200",
  INACTIVE: "bg-amber-50 text-amber-900 border-amber-200",
  SUSPENDED: "bg-orange-50 text-orange-900 border-orange-200",
  ABANDONED: "bg-rose-50 text-rose-900 border-rose-200",
  RECLAIMED: "bg-sky-50 text-sky-900 border-sky-200",
  UNKNOWN: "bg-stone-100 text-stone-700 border-stone-200",
};

export default async function InventoryPage() {
  const ctx = await getTenantContext();

  const wells = await db.well.findMany({
    where: { tenantId: ctx.tenantId },
    orderBy: [{ status: "asc" }, { licenceNumber: "asc" }],
    take: 500,
  });

  const total = wells.length;
  const byStatus = wells.reduce<Record<string, number>>((acc, w) => {
    acc[w.status] = (acc[w.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div>
      <p className="eyebrow">(02) Well inventory</p>
      <h1 className="mt-4 font-serif text-4xl tracking-tighter2">Well inventory</h1>
      <p className="mt-3 max-w-xl text-sm text-ink-60">
        Your well list for <span className="font-mono text-xs">{ctx.tenantSlug}</span>.
        Figures shown are operator-entered. AER-published liability figures appear only
        once a reconciliation run against the AER Well Licence List completes.
      </p>

      <div className="mt-8 flex flex-wrap items-baseline gap-6 text-sm">
        <div>
          <span className="eyebrow">Total</span>
          <div className="mt-1 font-serif text-2xl">{total}</div>
        </div>
        {Object.entries(byStatus).map(([status, count]) => (
          <div key={status}>
            <span className="eyebrow">{status.toLowerCase()}</span>
            <div className="mt-1 font-serif text-2xl">{count}</div>
          </div>
        ))}
      </div>

      {total === 0 ? (
        <div className="mt-10 rounded border border-dashed border-ink/25 bg-paper-soft p-10 text-center">
          <div className="eyebrow">No wells yet</div>
          <p className="mt-3 text-sm text-ink-60">
            Upload a CSV of your well list to get started. Ingestion worker is Phase 2.
          </p>
        </div>
      ) : (
        <div className="mt-10 overflow-x-auto rounded border border-ink/10 bg-paper-soft">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-ink/10 text-left font-mono text-[11px] uppercase tracking-[0.1em] text-ink-60">
                <th className="px-4 py-3">Licence</th>
                <th className="px-4 py-3">UWI</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Inactive since</th>
                <th className="px-4 py-3">AER official</th>
                <th className="px-4 py-3">AER derived</th>
                <th className="px-4 py-3">Operator assumption</th>
                <th className="px-4 py-3">Match</th>
              </tr>
            </thead>
            <tbody>
              {wells.map((w) => (
                <tr key={w.id} className="border-b border-ink/5 last:border-0">
                  <td className="px-4 py-3 font-mono text-xs text-ink">{w.licenceNumber}</td>
                  <td className="px-4 py-3 font-mono text-xs text-ink-60">{w.uwi ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.1em] ${
                        STATUS_STYLES[w.status] ?? STATUS_STYLES.UNKNOWN
                      }`}
                    >
                      {w.status.toLowerCase()}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-ink-60">{fmtDate(w.inactiveSince)}</td>
                  <td className="px-4 py-3 text-ink">{fmtCents(w.aerOfficialLiabilityCents)}</td>
                  <td className="px-4 py-3 text-ink">{fmtCents(w.aerDerivedLiabilityCents)}</td>
                  <td className="px-4 py-3 text-ink">{fmtCents(w.operatorAssumptionCents)}</td>
                  <td className="px-4 py-3 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-60">
                    {w.matchConfidence.toLowerCase().replace("_", " ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-6 text-xs text-ink-60">
        Showing up to 500 wells. Pagination lands with the ingestion worker.
      </p>
    </div>
  );
}
