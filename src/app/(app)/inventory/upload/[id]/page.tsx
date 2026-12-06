import Link from "next/link";
import { notFound } from "next/navigation";
import type { MatchConfidence, RowDecision } from "@prisma/client";
import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { PageHeader, MetaChip } from "@/components/page-chrome";
import { SubmitButton } from "@/components/submit-button";
import { displayUwi } from "@/lib/well-import/normalize";
import { acceptLevel, chooseCandidate, decideRow, discardUpload, importUpload } from "../actions";

const EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);
const LEVELS: { key: MatchConfidence; label: string; help: string }[] = [
  { key: "HIGH", label: "High", help: "UWI matches AER" },
  { key: "MEDIUM", label: "Medium", help: "Licence matches, or UWI matches with a different licence" },
  { key: "LOW", label: "Low", help: "Near match; check before accepting" },
  { key: "NO_MATCH", label: "No match", help: "Not found on AER" },
];
const LEVEL_CHIP: Record<MatchConfidence, string> = {
  HIGH: "bg-ink text-paper-soft",
  MEDIUM: "border border-ink/35 text-ink",
  LOW: "border border-flag/50 text-flag",
  NO_MATCH: "border border-ink/15 text-ink-45",
};
const DECISION_COPY: Record<RowDecision, string> = {
  PENDING: "Undecided",
  ACCEPTED: "Will import",
  SKIPPED: "Skipped",
  IMPORTED: "Imported",
};
const FILTERS = ["all", "HIGH", "MEDIUM", "LOW", "NO_MATCH", "errors"] as const;
type Filter = (typeof FILTERS)[number];

export default async function ReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ show?: string }>;
}) {
  const ctx = await getTenantContext();
  const { id } = await params;
  const { show } = await searchParams;
  const filter: Filter = FILTERS.includes(show as Filter) ? (show as Filter) : "all";

  const upload = await db.upload.findFirst({ where: { id, tenantId: ctx.tenantId } });
  if (!upload) notFound();
  const rows = await db.uploadRow.findMany({
    where: { uploadId: upload.id, tenantId: ctx.tenantId },
    orderBy: { rowNumber: "asc" },
  });
  const aerUwis = [...new Set(rows.flatMap((r) => (r.aerUwi ? [r.aerUwi, ...r.candidates] : r.candidates)))];
  const aer = new Map(
    (
      await db.aerWell.findMany({
        where: { uwi: { in: aerUwis } },
        select: { uwi: true, licenceNumber: true, licenseeName: true, licenseeCode: true, status: true, wellName: true },
      })
    ).map((a) => [a.uwi, a]),
  );

  const editable = upload.status === "REVIEW" && EDIT_ROLES.has(ctx.role);
  const count = (m: MatchConfidence) => rows.filter((r) => r.match === m && !r.errors.length).length;
  const errorCount = rows.filter((r) => r.errors.length).length;
  const accepted = rows.filter((r) => r.decision === "ACCEPTED").length;
  const pending = rows.filter((r) => r.decision === "PENDING").length;
  const shown = rows.filter((r) =>
    filter === "all" ? true : filter === "errors" ? r.errors.length > 0 : r.match === filter && !r.errors.length,
  );

  return (
    <div>
      <PageHeader
        eyebrow="Well inventory · Upload review"
        title={upload.filename}
        italicTail={upload.status === "REVIEW" ? "— check the matches, then import." : upload.status === "IMPORTED" ? "— imported." : "— discarded."}
        meta={
          <>
            <MetaChip>
              <Link href="/inventory/upload" className="underline underline-offset-4 hover:text-ink">
                All uploads
              </Link>
            </MetaChip>
            <MetaChip>{rows.length} rows</MetaChip>
            <MetaChip>Matched against · {upload.aerRelease ?? "no AER data"}</MetaChip>
            {upload.status === "IMPORTED" ? (
              <MetaChip>
                {upload.importedCount} imported ·{" "}
                <Link href="/inventory" className="underline underline-offset-4 hover:text-ink">
                  open inventory
                </Link>
              </MetaChip>
            ) : null}
          </>
        }
      />

      <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-5">
        {LEVELS.map((l) => (
          <Link
            key={l.key}
            href={`?show=${l.key}`}
            aria-current={filter === l.key ? "true" : undefined}
            className={`flex flex-col gap-2 rounded-md border bg-paper-soft px-4 py-4 hover:border-ink/40 ${filter === l.key ? "border-ink" : "border-ink/10"}`}
          >
            <span className="eyebrow">{l.label}</span>
            <span className="text-[2rem] font-light leading-none tracking-[-0.03em]">{count(l.key)}</span>
            <span className="text-xs leading-snug text-ink-60">{l.help}</span>
          </Link>
        ))}
        <Link
          href="?show=errors"
          aria-current={filter === "errors" ? "true" : undefined}
          className={`flex flex-col gap-2 rounded-md border px-4 py-4 hover:border-flag ${errorCount ? "bg-flag-tint" : "bg-paper-soft"} ${filter === "errors" ? "border-flag" : "border-ink/10"}`}
        >
          <span className="eyebrow">Needs fixing</span>
          <span className={`text-[2rem] font-light leading-none tracking-[-0.03em] ${errorCount ? "text-flag" : ""}`}>{errorCount}</span>
          <span className="text-xs leading-snug text-ink-60">Fix in the file and upload again</span>
        </Link>
      </div>

      {editable ? (
        <div className="mt-6 flex flex-col gap-4 rounded-md border border-ink/10 bg-paper-soft p-5 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-sm leading-relaxed text-ink-60">
            <span className="text-ink">{accepted}</span> will import · {pending} undecided (skipped on import). High matches are
            accepted for you; accepting a suggestion uses the AER&apos;s licence and UWI.
          </p>
          <div className="flex flex-wrap gap-2">
            <form action={acceptLevel.bind(null, upload.id, "MEDIUM")}>
              <SubmitButton variant="secondary" pendingLabel="Accepting…">Accept all high + medium</SubmitButton>
            </form>
            <form action={discardUpload.bind(null, upload.id)}>
              <SubmitButton variant="secondary" pendingLabel="Discarding…">Discard upload</SubmitButton>
            </form>
            <form action={importUpload.bind(null, upload.id)}>
              <SubmitButton pendingLabel="Importing…">{`Import ${accepted} wells`}</SubmitButton>
            </form>
          </div>
        </div>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-45">
        <span>Showing {shown.length} of {rows.length}</span>
        {filter !== "all" ? (
          <Link href="?" className="underline underline-offset-4 hover:text-ink">show all</Link>
        ) : null}
      </div>

      <div className="mt-3 overflow-x-auto rounded-md border border-ink/10 bg-paper-soft">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Uploaded rows and their AER matches</caption>
          <thead className="border-b border-ink/10 font-mono text-[11px] uppercase tracking-[0.04em] text-ink-45">
            <tr>
              <th scope="col" className="px-4 py-3 font-normal">Row</th>
              <th scope="col" className="px-4 py-3 font-normal">Your licence / UWI</th>
              <th scope="col" className="px-4 py-3 font-normal">Match</th>
              <th scope="col" className="px-4 py-3 font-normal">AER record</th>
              <th scope="col" className="px-4 py-3 font-normal">Decision</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10 align-top">
            {shown.map((r) => {
              const a = r.aerUwi ? aer.get(r.aerUwi) : undefined;
              const alts = r.candidates.flatMap((c) => (aer.get(c) ? [aer.get(c)!] : []));
              const hasErrors = r.errors.length > 0;
              return (
                <tr key={r.id} className={hasErrors ? "bg-flag-tint/50" : ""}>
                  <td className="px-4 py-3 font-mono text-ink-45">{r.rowNumber}</td>
                  <td className="px-4 py-3">
                    <div className="font-mono">{r.licenceNumber ?? "—"}</div>
                    <div className="font-mono text-xs text-ink-60">{r.uwi ? displayUwi(r.uwi) : "no UWI"}</div>
                  </td>
                  <td className="max-w-sm px-4 py-3">
                    {hasErrors ? (
                      <ul className="flex flex-col gap-1 text-flag">
                        {r.errors.map((e) => <li key={e}>{e}</li>)}
                      </ul>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <span className={`inline-flex w-fit rounded-full px-2.5 py-0.5 font-mono text-[11px] ${LEVEL_CHIP[r.match]}`}>
                          {LEVELS.find((l) => l.key === r.match)!.label}
                        </span>
                        <span className="leading-relaxed text-ink-60">{r.matchReason}</span>
                      </div>
                    )}
                    {r.warnings.length ? (
                      <ul className="mt-2 flex flex-col gap-1 text-xs leading-relaxed text-ink-60">
                        {r.warnings.map((w) => <li key={w}>Note: {w}</li>)}
                      </ul>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    {a ? (
                      <div className="flex flex-col gap-0.5">
                        <span className="font-mono">{a.licenceNumber}</span>
                        <span className="font-mono text-xs text-ink-60">{displayUwi(a.uwi)}</span>
                        <span className="text-xs text-ink-60">
                          {[a.licenseeName, a.status].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                    ) : (
                      <span className="text-ink-45">—</span>
                    )}
                    {editable && alts.length ? (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs underline underline-offset-4">
                          {alts.length} other AER wellbore{alts.length > 1 ? "s" : ""}
                        </summary>
                        <ul className="mt-2 flex flex-col gap-2">
                          {alts.map((c) => (
                            <li key={c.uwi}>
                              <form action={chooseCandidate.bind(null, upload.id, r.id, c.uwi)} className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs">{c.licenceNumber} · {displayUwi(c.uwi)}</span>
                                <button type="submit" className="rounded-full border border-ink/20 px-2.5 py-0.5 text-xs hover:border-ink/40">
                                  Use this
                                </button>
                              </form>
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-2">
                      <span className={r.decision === "ACCEPTED" || r.decision === "IMPORTED" ? "text-ink" : "text-ink-45"}>
                        {DECISION_COPY[r.decision]}
                      </span>
                      {editable && !hasErrors ? (
                        <div className="flex gap-2">
                          {r.decision !== "ACCEPTED" ? (
                            <form action={decideRow.bind(null, upload.id, r.id, "ACCEPTED")}>
                              <button type="submit" className="rounded-full border border-ink/20 px-2.5 py-0.5 text-xs hover:border-ink/40">
                                {r.match === "NO_MATCH" ? "Import unmatched" : "Accept"}
                              </button>
                            </form>
                          ) : null}
                          {r.decision !== "SKIPPED" ? (
                            <form action={decideRow.bind(null, upload.id, r.id, "SKIPPED")}>
                              <button type="submit" className="rounded-full border border-ink/20 px-2.5 py-0.5 text-xs hover:border-ink/40">
                                Skip
                              </button>
                            </form>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
