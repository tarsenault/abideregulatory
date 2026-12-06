import Link from "next/link";
import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { PageHeader, Section } from "@/components/page-chrome";
import { GenerateReportForm } from "@/components/reports/report-controls";
import { currentPeriod, periodLabel, previousPeriod, shiftPeriod } from "@/lib/reports/period";
import { canEditReports } from "@/lib/reports/roles";

export const metadata = { title: "Compliance reports" };

const dateFmt = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "America/Edmonton" });

export default async function ReportsPage() {
  const ctx = await getTenantContext();
  const reports = await db.complianceReport.findMany({
    where: { tenantId: ctx.tenantId },
    orderBy: { period: "desc" },
    take: 36,
    select: { period: true, status: true, generatedAt: true, generatedBy: true, approvedAt: true, approvedBy: true },
  });

  const now = currentPeriod();
  const periods = Array.from({ length: 12 }, (_, i) => shiftPeriod(now, -i)).map((value) => ({
    value,
    label: value === now ? `${periodLabel(value)} (month to date)` : periodLabel(value),
  }));

  return (
    <div>
      <PageHeader
        eyebrow="Compliance reports"
        title="Monthly compliance report"
        italicTail="reviewed before it's shared."
        lede="The portal calculates every figure from your inventory, closure plan and AER data. The AI drafts the written summary under your privacy settings. A compliance lead reviews, edits and approves it."
      />

      {canEditReports(ctx.role) ? (
        <Section eyebrow="New report" title="Generate a report">
          <GenerateReportForm periods={periods} defaultPeriod={previousPeriod()} />
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-60">
            Drafts are also created automatically on the first of each month for the month before, and owners and
            compliance leads get an email with a link.
          </p>
        </Section>
      ) : null}

      <Section eyebrow="History" title="Reports">
        {reports.length === 0 ? (
          <p className="text-sm text-ink-60">No reports yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-ink/10 bg-paper-soft">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-ink/10 font-mono text-[11px] uppercase tracking-[0.04em] text-ink-45">
                <tr>
                  <th scope="col" className="px-4 py-3 font-normal">Month</th>
                  <th scope="col" className="px-4 py-3 font-normal">Status</th>
                  <th scope="col" className="px-4 py-3 font-normal">Generated</th>
                  <th scope="col" className="px-4 py-3 font-normal">Approved</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.period} className="border-b border-ink/5 last:border-0">
                    <td className="px-4 py-3">
                      <Link href={`/reports/${r.period}`} className="text-ink underline-offset-4 hover:underline">
                        {periodLabel(r.period)}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-ink-60">
                      {dateFmt.format(r.generatedAt)} · {r.generatedBy === "scheduled" ? "Scheduled" : r.generatedBy}
                    </td>
                    <td className="px-4 py-3 text-ink-60">
                      {r.approvedAt ? `${dateFmt.format(r.approvedAt)} · ${r.approvedBy}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

export function StatusPill({ status }: { status: "DRAFT" | "APPROVED" }) {
  return status === "APPROVED" ? (
    <span className="inline-flex rounded-full border border-ink/35 px-2.5 py-0.5 font-mono text-[11px] text-ink">Approved</span>
  ) : (
    <span className="inline-flex rounded-full border border-prairie-field/50 px-2.5 py-0.5 font-mono text-[11px] text-prairie-field">
      Draft · needs review
    </span>
  );
}
