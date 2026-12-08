import Link from "next/link";
import type { DeficiencyKind } from "@prisma/client";
import { RunReconciliationButton } from "@/components/inventory/run-reconciliation-button";
import { KIND_LABEL, KIND_ORDER } from "@/lib/reconcile/copy";

function fmtRunAt(iso: string) {
  return new Date(iso).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Edmonton" });
}

export function ReconciliationPanel({
  lastRunAt,
  release,
  licenseeCode,
  openByKind,
  openTotal,
  canEdit,
}: {
  lastRunAt: string | null;
  release: string | null;
  licenseeCode: string | null;
  openByKind: Partial<Record<string, number>>;
  openTotal: number;
  canEdit: boolean;
}) {
  const kinds = KIND_ORDER.filter((k) => (openByKind[k] ?? 0) > 0);
  return (
    <section aria-labelledby="recon-heading" className="mt-10 rounded-md border border-ink/10 bg-paper-soft">
      <div className="flex flex-col gap-5 border-b border-ink/10 p-6 md:flex-row md:items-start md:justify-between">
        <div className="flex flex-col gap-2">
          <h2 id="recon-heading" className="eyebrow">
            Reconciliation against AER records
          </h2>
          <p className="text-base text-ink">
            {lastRunAt
              ? `Last run ${fmtRunAt(lastRunAt)} · ${openTotal} open deficienc${openTotal === 1 ? "y" : "ies"}`
              : "Not run yet. Run it to check your well files against AER licence, licensee, status and closure records."}
          </p>
          <p className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
            {release ? `Source · AER ST37 well list, ${release}` : "No AER release loaded yet"}
            {licenseeCode ? ` · Licensee code ${licenseeCode}` : ""}
          </p>
        </div>
        {canEdit ? (
          <RunReconciliationButton hasRun={Boolean(lastRunAt)} />
        ) : (
          <p className="text-sm text-ink-60">Ask an owner, operator or compliance user to run it.</p>
        )}
      </div>

      {!licenseeCode ? (
        <p className="border-b border-ink/10 px-6 py-4 text-sm leading-relaxed text-ink-60">
          Add your AER licensee code in{" "}
          <Link href="/settings#licensee" className="text-ink underline underline-offset-4">
            Settings
          </Link>{" "}
          to also find wells AER lists under your code that are missing from your files, and wells AER lists under
          someone else.
        </p>
      ) : null}

      {lastRunAt ? (
        <div className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
          {kinds.length ? (
            <ul className="flex flex-wrap gap-2">
              {kinds.map((k) => (
                <li key={k} className="rounded-full border border-flag/40 px-3 py-1 font-mono text-[11px] text-flag">
                  {KIND_LABEL[k as DeficiencyKind]} · {openByKind[k]}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-60">No open deficiencies. Your well files agree with AER records.</p>
          )}
          <Link
            href="/inventory/action-plan"
            className="inline-flex items-center self-start rounded-full border border-ink/20 px-4 py-2 text-sm text-ink transition-colors hover:border-ink/40 md:self-auto"
          >
            Open action plan
          </Link>
        </div>
      ) : null}
    </section>
  );
}
