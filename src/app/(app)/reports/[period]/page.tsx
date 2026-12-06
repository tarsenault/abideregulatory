import Link from "next/link";
import { notFound } from "next/navigation";
import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { fmtDollars, fmtYears } from "@/lib/liability";
import { Figure, MetaChip, PageHeader, Section, SourceTag } from "@/components/page-chrome";
import { NarrativeEditor, ReportControls, GenerateReportForm } from "@/components/reports/report-controls";
import type { ReportMetrics } from "@/lib/reports/metrics";
import { readEvents } from "@/lib/reports/generate";
import { currentPeriod, isPeriod, periodLabel } from "@/lib/reports/period";
import { canApproveReports, canEditReports, canReopenReports } from "@/lib/reports/roles";

const dateTime = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Edmonton" });
const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Active",
  INACTIVE: "Inactive",
  SUSPENDED: "Suspended",
  ABANDONED: "Abandoned",
  RECLAIMED: "Reclaimed",
  UNKNOWN: "Unknown",
};

function delta(current: number, previous: number | undefined, prevPeriod: string | undefined) {
  if (previous === undefined || !prevPeriod) return "First report — no prior month";
  const d = current - previous;
  const month = periodLabel(prevPeriod).split(" ")[0];
  if (d === 0) return `No change since ${month}`;
  return `${d > 0 ? "+" : "−"}${Math.abs(d).toLocaleString("en-CA")} since ${month}`;
}

export async function generateMetadata({ params }: { params: Promise<{ period: string }> }) {
  const { period } = await params;
  return { title: isPeriod(period) ? `${periodLabel(period)} compliance report` : "Compliance report" };
}

export default async function ReportPage({ params }: { params: Promise<{ period: string }> }) {
  const { period } = await params;
  if (!isPeriod(period) || period > currentPeriod()) notFound();
  const ctx = await getTenantContext();
  const report = await db.complianceReport.findUnique({
    where: { tenantId_period: { tenantId: ctx.tenantId, period } },
  });
  const label = periodLabel(period);
  const canEdit = canEditReports(ctx.role);

  if (!report) {
    return (
      <div>
        <PageHeader eyebrow="Compliance report" title={label} italicTail="not generated yet." />
        <Section>
          {canEdit ? (
            <GenerateReportForm periods={[{ value: period, label }]} defaultPeriod={period} />
          ) : (
            <p className="text-sm text-ink-60">Ask a compliance lead to generate this report.</p>
          )}
          <p className="mt-6 text-sm">
            <Link href="/reports" className="text-ink-60 underline-offset-4 hover:underline">← All reports</Link>
          </p>
        </Section>
      </div>
    );
  }

  const m = report.metrics as unknown as ReportMetrics;
  const prev = m.previous ?? undefined;
  const events = readEvents(report.events);
  const isDraft = report.status === "DRAFT";

  return (
    <div>
      <p className="mb-6 text-sm print:hidden">
        <Link href="/reports" className="text-ink-60 underline-offset-4 hover:underline">← All reports</Link>
      </p>
      <PageHeader
        eyebrow="Monthly compliance report"
        title={label}
        italicTail={isDraft ? "draft for review." : "approved."}
        meta={
          <>
            <MetaChip>Figures as of {dateTime.format(new Date(m.snapshotAt))}</MetaChip>
            <MetaChip>AER data · {m.aer.st37Release ?? "not loaded"}</MetaChip>
            {report.approvedAt ? <MetaChip>Approved {dateTime.format(report.approvedAt)} by {report.approvedBy}</MetaChip> : null}
          </>
        }
      />

      <div
        role="note"
        className={`mt-8 rounded-md border px-5 py-4 text-sm leading-relaxed ${
          isDraft ? "border-prairie-field/40 bg-paper-soft text-ink-soft" : "border-ink/10 bg-paper-soft text-ink-60"
        }`}
      >
        {isDraft
          ? "Draft — review before sharing. Figures are calculated by the portal. The summary was drafted by AI and can contain mistakes; check it against the figures below. "
          : null}
        This report is guidance to support your compliance work, not a regulatory determination. Confirm requirements
        against the current AER directives before submitting anything to the AER.
      </div>

      <div className="mt-8">
        <ReportControls
          period={period}
          status={report.status}
          canEdit={canEdit}
          canApprove={canApproveReports(ctx.role)}
          canReopen={canReopenReports(ctx.role)}
          hasNarrative={Boolean(report.narrative?.trim())}
          narrativeEdited={report.narrativeSource === "edited"}
        />
      </div>

      <Section eyebrow={report.narrativeSource === "ai" ? "Summary · drafted by AI" : "Summary"} title="This month at a glance">
        {report.narrativeError && isDraft ? (
          <p className="mb-4 text-sm text-prairie-field print:hidden">{report.narrativeError}</p>
        ) : null}
        <div className="max-w-3xl rounded-md border border-ink/10 bg-paper-soft p-6">
          <NarrativeEditor period={period} narrative={report.narrative} editable={isDraft && canEdit} />
        </div>
      </Section>

      <Section eyebrow="Inventory" title="Key figures">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Figure value={m.wells.total.toLocaleString("en-CA")} label="Wells" caption={delta(m.wells.total, prev?.wellsTotal, prev?.period)} />
          <Figure
            value={(m.wells.byStatus.INACTIVE ?? 0).toLocaleString("en-CA")}
            label="Inactive"
            caption={delta(m.wells.byStatus.INACTIVE ?? 0, prev?.inactive, prev?.period)}
          />
          <Figure
            value={m.wells.inactiveOver5y.toLocaleString("en-CA")}
            label="Inactive 5+ years"
            caption={delta(m.wells.inactiveOver5y, prev?.inactiveOver5y, prev?.period)}
          />
          <Figure
            value={m.wells.highPriority.toLocaleString("en-CA")}
            label="High priority"
            caption={delta(m.wells.highPriority, prev?.highPriority, prev?.period)}
          />
        </div>
        <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-2 font-mono text-[12px] text-ink-60">
          {Object.entries(m.wells.byStatus).map(([status, n]) => (
            <div key={status} className="flex gap-2">
              <dt>{STATUS_LABEL[status] ?? status}</dt>
              <dd className="text-ink">{n.toLocaleString("en-CA")}</dd>
            </div>
          ))}
          <div className="flex gap-2"><dt>Matched to AER</dt><dd className="text-ink">{m.wells.matched.toLocaleString("en-CA")}</dd></div>
          <div className="flex gap-2"><dt>Unmatched</dt><dd className="text-ink">{m.wells.unmatched.toLocaleString("en-CA")}</dd></div>
          {m.wells.matchNotRun ? (
            <div className="flex gap-2"><dt>Not yet matched</dt><dd className="text-ink">{m.wells.matchNotRun.toLocaleString("en-CA")}</dd></div>
          ) : null}
        </dl>
      </Section>

      <Section eyebrow="Liability" title="Closure liability">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Figure
            value={m.liability.aerOfficialCount ? fmtDollars(m.liability.aerOfficialTotal)! : "—"}
            label="AER official"
            caption={`${m.liability.aerOfficialCount.toLocaleString("en-CA")} wells with a published figure`}
            source="aer-official"
          />
          <Figure
            value={m.liability.derivedCount ? fmtDollars(m.liability.derivedTotal)! : "—"}
            label="AER-derived"
            caption={m.liability.usesDemoFigures ? "Includes illustrative demo values" : `${m.liability.derivedCount.toLocaleString("en-CA")} wells`}
            source="aer-derived"
          />
          <Figure
            value={m.liability.operatorCount ? fmtDollars(m.liability.operatorTotal)! : "—"}
            label="Operator estimate"
            caption={
              m.liability.underEstimatedCount
                ? `${m.liability.underEstimatedCount.toLocaleString("en-CA")} wells below AER-derived (${fmtDollars(m.liability.gapTotal, { signed: true })} overall)`
                : `${m.liability.operatorCount.toLocaleString("en-CA")} wells`
            }
            source="operator-assumption"
          />
        </div>
      </Section>

      <Section eyebrow="Priorities" title="Wells needing attention">
        {m.attention.length === 0 ? (
          <p className="text-sm text-ink-60">No inactive, suspended or unknown-status wells.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-ink/10 bg-paper-soft">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-ink/10 font-mono text-[11px] uppercase tracking-[0.04em] text-ink-45">
                <tr>
                  <th scope="col" className="px-4 py-3 font-normal">Well</th>
                  <th scope="col" className="px-4 py-3 font-normal">Status</th>
                  <th scope="col" className="px-4 py-3 font-normal">Inactive</th>
                  <th scope="col" className="px-4 py-3 font-normal">Priority</th>
                  <th scope="col" className="px-4 py-3 font-normal">Required</th>
                  <th scope="col" className="px-4 py-3 text-right font-normal">Planning cost</th>
                </tr>
              </thead>
              <tbody>
                {m.attention.map((w) => (
                  <tr key={w.wellId} className="border-b border-ink/5 last:border-0">
                    <td className="px-4 py-3 font-mono text-[12px]">{w.uwi ?? `Licence ${w.licenceNumber}`}</td>
                    <td className="px-4 py-3">{STATUS_LABEL[w.status] ?? w.status}</td>
                    <td className="px-4 py-3 text-ink-60">{fmtYears(w.inactiveYears) ?? "—"}</td>
                    <td className="px-4 py-3">{w.priorityBand} · {w.priority}</td>
                    <td className="px-4 py-3 text-ink-60">{w.requirement}</td>
                    <td className="px-4 py-3 text-right font-mono text-[12px]">{fmtDollars(w.planningCostDollars) ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section eyebrow="Closure" title={`${m.closure.year} closure plan`}>
        {m.closure.plan ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Figure value={m.closure.plan.wells.toLocaleString("en-CA")} label={`Wells planned in ${m.closure.year}`} caption={`From "${m.closure.plan.name}"`} source="model" />
            <Figure value={fmtDollars(m.closure.plan.costDollars)!} label={`Planned spend in ${m.closure.year}`} caption={`Closure quota reporting due ${m.closure.quota.reportBy}`} source="model" />
          </div>
        ) : (
          <p className="text-sm text-ink-60">
            No closure plan yet. Build one in <Link href="/closure" className="underline underline-offset-4">Closure planning</Link>. Quota
            reporting is due {m.closure.quota.reportBy}.
          </p>
        )}
      </Section>

      <Section eyebrow="Data" title="Uploads and AER data">
        <dl className="grid grid-cols-1 gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
          <Row label={`Uploads received in ${label}`} value={`${m.uploads.receivedInPeriod} (${m.uploads.rowsInPeriod.toLocaleString("en-CA")} rows)`} />
          <Row label={`Wells imported in ${label}`} value={m.uploads.wellsImportedInPeriod.toLocaleString("en-CA")} />
          <Row label="Uploads waiting for review" value={m.uploads.inReview.toLocaleString("en-CA")} />
          <Row label="Rows waiting for a decision" value={`${m.uploads.pendingRows.toLocaleString("en-CA")} (${m.uploads.noMatchPendingRows.toLocaleString("en-CA")} with no AER match)`} />
          <Row label="AER well list" value={m.aer.st37Release ? `${m.aer.st37Release}, loaded ${dateTime.format(new Date(m.aer.loadedAt!))}` : "Not loaded"} />
        </dl>
        <div className="mt-6 flex flex-wrap gap-2">
          <SourceTag kind="aer-official" />
          <SourceTag kind="operator-entered" />
        </div>
      </Section>

      <Section eyebrow="Audit" title="History">
        <ol className="flex flex-col gap-2 text-sm">
          {[...events].reverse().map((e, i) => (
            <li key={i} className="flex flex-col gap-0.5 border-b border-ink/5 pb-2 last:border-0 sm:flex-row sm:gap-4">
              <span className="shrink-0 font-mono text-[12px] text-ink-45">{dateTime.format(new Date(e.at))}</span>
              <span>
                {e.action} · <span className="text-ink-60">{e.by === "scheduled" ? "Scheduled" : e.by}</span>
                {e.note ? <span className="block text-ink-45">{e.note}</span> : null}
              </span>
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-ink/5 pb-2">
      <dt className="text-ink-60">{label}</dt>
      <dd className="text-right text-ink">{value}</dd>
    </div>
  );
}
