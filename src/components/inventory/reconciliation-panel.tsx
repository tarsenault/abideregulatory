import { applyReconFix, markReconReviewed, runReconciliation } from "@/app/(app)/inventory/actions";
import { SubmitButton } from "@/components/submit-button";
import { REASON_COPY, type WellAnalysis } from "@/lib/liability";

function fmtRunAt(iso: string) {
  return new Date(iso).toLocaleString("en-CA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Edmonton",
  });
}

export function ReconciliationPanel({
  rows,
  lastRunAt,
  canEdit,
}: {
  rows: WellAnalysis[];
  lastRunAt: string | null;
  canEdit: boolean;
}) {
  const matched = rows.filter((r) => r.match === "HIGH" || r.match === "MEDIUM").length;
  const unmatched = rows.filter((r) => r.match === "NO_MATCH");
  const open = unmatched.filter((r) => !r.reviewedAt);
  const reviewed = unmatched.length - open.length;

  return (
    <section aria-labelledby="recon-heading" className="mt-10 rounded-md border border-ink/10 bg-paper-soft">
      <div className="flex flex-col gap-5 border-b border-ink/10 p-6 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-2">
          <h2 id="recon-heading" className="eyebrow">
            Reconciliation against the AER Well Licence List
          </h2>
          {lastRunAt ? (
            <p className="text-base text-ink">
              Last run {fmtRunAt(lastRunAt)} · {matched} of {rows.length} matched
              {open.length ? ` · ${open.length} need attention` : ""}
              {reviewed ? ` · ${reviewed} reviewed` : ""}
            </p>
          ) : (
            <p className="text-base text-ink">
              Not run yet. Run it to match your wells to AER records and fill in the AER-derived figures.
            </p>
          )}
          <p className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
            Demo run · figures are illustrative until the live AER importer is connected
          </p>
        </div>
        {canEdit ? (
          <form action={runReconciliation}>
            <SubmitButton pendingLabel="Reconciling…">
              {lastRunAt ? "Run reconciliation again" : "Run reconciliation"}
            </SubmitButton>
          </form>
        ) : (
          <p className="text-sm text-ink-60">Ask an owner, operator or compliance user to run it.</p>
        )}
      </div>

      {lastRunAt && unmatched.length > 0 ? (
        <ul className="divide-y divide-ink/10">
          {unmatched.map((r) => {
            const copy = r.reconReason ? REASON_COPY[r.reconReason] : null;
            return (
              <li key={r.id} className="flex flex-col gap-4 p-6 lg:flex-row lg:items-start lg:justify-between">
                <div className="flex max-w-3xl flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-xs text-ink">{r.licenceNumber}</span>
                    <span className="font-mono text-[11px] text-ink-60">{r.uwi ?? "No UWI"}</span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 font-mono text-[11px] tracking-[0.02em] ${
                        r.reviewedAt ? "border-ink/15 text-ink-45" : "border-flag/50 text-flag"
                      }`}
                    >
                      {r.reviewedAt ? "Reviewed" : "Needs attention"}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-ink">{copy?.title ?? "No AER record found"}</p>
                  <p className="text-sm leading-relaxed text-ink-60">
                    {copy
                      ? copy.detail({ licenceNumber: r.licenceNumber, suggestion: r.suggestion })
                      : "Check the licence number and UWI against your records."}
                  </p>
                </div>
                {canEdit && !r.reviewedAt ? (
                  <div className="flex flex-wrap gap-2">
                    {copy?.fixLabel && r.suggestion ? (
                      <form action={applyReconFix.bind(null, r.id)}>
                        <SubmitButton pendingLabel="Fixing…">{copy.fixLabel(r.suggestion)}</SubmitButton>
                      </form>
                    ) : null}
                    <form action={markReconReviewed.bind(null, r.id)}>
                      <SubmitButton pendingLabel="Saving…" variant="secondary">
                        Mark reviewed
                      </SubmitButton>
                    </form>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
