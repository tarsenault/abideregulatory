import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { PageHeader, Rule, MetaChip } from "@/components/page-chrome";

function fmtCents(cents: bigint | null) {
  if (cents === null) return "—";
  const dollars = Number(cents) / 100;
  return `$${dollars.toLocaleString("en-CA", { maximumFractionDigits: 0 })}`;
}

function fmtDate(d: Date | null) {
  if (!d) return "—";
  return d.toISOString().slice(0, 10);
}

const STATUS_CHIP: Record<string, string> = {
  ACTIVE: "border-prairie-field/60 text-prairie-field",
  INACTIVE: "border-ink/35 text-ink",
  SUSPENDED: "border-ink/25 text-ink-60",
  ABANDONED: "border-ink/15 text-ink-45",
  RECLAIMED: "border-ink/20 text-ink-60",
  UNKNOWN: "border-ink/15 text-ink-45",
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
      <PageHeader
        number="02"
        eyebrow="Well inventory"
        title="Your well file"
        italicTail="— reconciled against the AER's public records."
        lede="Figures here are operator-entered. AER-official and AER-derived liability columns populate once a reconciliation run against the Well Licence List completes."
        meta={
          <>
            <MetaChip>Tenant · {ctx.tenantSlug}</MetaChip>
            <MetaChip>Showing · up to 500 rows</MetaChip>
            <MetaChip>Source · operator CSV</MetaChip>
          </>
        }
      />

      <section className="mt-10 grid grid-cols-2 gap-x-10 gap-y-6 border-b border-ink/10 pb-8 md:grid-cols-6">
        <div>
          <div className="eyebrow">Total</div>
          <div className="mt-2 font-serif text-3xl tracking-tightish">{total}</div>
        </div>
        {Object.entries(byStatus).map(([status, count]) => (
          <div key={status}>
            <div className="eyebrow">{status.toLowerCase()}</div>
            <div className="mt-2 font-serif text-3xl tracking-tightish">{count}</div>
          </div>
        ))}
      </section>

      {total === 0 ? (
        <div className="mt-10 rounded-sm border border-dashed border-ink/25 bg-paper-soft p-12 text-center">
          <div className="eyebrow">No wells yet</div>
          <p className="mx-auto mt-4 max-w-md font-serif text-xl leading-snug tracking-tightish text-ink">
            Upload a CSV of your well list to begin.{" "}
            <em className="font-light italic text-ink-60">
              Ingestion worker lands in Phase 2.
            </em>
          </p>
        </div>
      ) : (
        <>
          <div className="mt-10 overflow-x-auto rounded-sm border border-ink/10 bg-paper-soft">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-ink/10 bg-paper-deep text-left font-mono text-[10px] uppercase tracking-[0.14em] text-ink-60">
                  <th className="px-5 py-4">Licence</th>
                  <th className="px-5 py-4">UWI</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Inactive since</th>
                  <th className="px-5 py-4">AER official</th>
                  <th className="px-5 py-4">AER derived</th>
                  <th className="px-5 py-4">Operator assumption</th>
                  <th className="px-5 py-4">Match</th>
                </tr>
              </thead>
              <tbody>
                {wells.map((w) => (
                  <tr
                    key={w.id}
                    className="border-b border-ink/5 last:border-0 hover:bg-paper-deep/60"
                  >
                    <td className="px-5 py-4 font-mono text-xs text-ink">
                      {w.licenceNumber}
                    </td>
                    <td className="px-5 py-4 font-mono text-[11px] text-ink-60">
                      {w.uwi ?? "—"}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${
                          STATUS_CHIP[w.status] ?? STATUS_CHIP.UNKNOWN
                        }`}
                      >
                        {w.status.toLowerCase()}
                      </span>
                    </td>
                    <td className="px-5 py-4 font-mono text-[11px] text-ink-60">
                      {fmtDate(w.inactiveSince)}
                    </td>
                    <td className="px-5 py-4 text-ink-45">
                      {fmtCents(w.aerOfficialLiabilityCents)}
                    </td>
                    <td className="px-5 py-4 text-ink-45">
                      {fmtCents(w.aerDerivedLiabilityCents)}
                    </td>
                    <td className="px-5 py-4 text-ink">
                      {fmtCents(w.operatorAssumptionCents)}
                    </td>
                    <td className="px-5 py-4 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-45">
                      {w.matchConfidence.toLowerCase().replace("_", " ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-5 font-mono text-[11px] uppercase tracking-[0.12em] text-ink-45">
            Showing up to 500 wells · Pagination lands with the ingestion worker
          </p>
        </>
      )}

      <Rule />

      <section className="grid gap-10 md:grid-cols-2">
        <div>
          <p className="eyebrow">What's next</p>
          <p className="mt-4 font-serif text-xl leading-snug tracking-tightish">
            Drop the AER Well Licence List and your operator CSV into the same table and
            we reconcile — row by row,{" "}
            <em className="font-light italic text-ink-60">with the confidence shown.</em>
          </p>
        </div>
        <div>
          <p className="eyebrow">Match tiers</p>
          <ul className="mt-4 space-y-2 text-sm text-ink-60">
            <li>
              <span className="font-mono text-ink">HIGH</span> · licence + UWI match
              exactly
            </li>
            <li>
              <span className="font-mono text-ink">MEDIUM</span> · licence matches, UWI
              normalized
            </li>
            <li>
              <span className="font-mono text-ink">LOW</span> · partial match, review
              required
            </li>
            <li>
              <span className="font-mono text-ink">NO_MATCH</span> · no AER record found
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
