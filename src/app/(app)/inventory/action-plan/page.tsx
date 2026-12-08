import Link from "next/link";
import type { ActionStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getTenantContext } from "@/lib/tenant";
import { PageHeader, MetaChip } from "@/components/page-chrome";
import { ActionItemForm } from "@/components/action-plan/action-item-form";
import { ACTION_EDIT_ROLES, KIND_LABEL, STATUS_LABEL, priorityBand } from "@/lib/reconcile/copy";
import { reconciliationOverview } from "@/lib/reconcile/run";
import { displayUwi } from "@/lib/well-import/normalize";
import { DIRECTIVE_FOR_KIND, loadRollup } from "@/lib/action-plan/rollup";
import { ScheduleSummary } from "@/components/action-plan/schedule-summary";

const VIEWS = {
  open: { label: "Open", statuses: ["OPEN", "IN_PROGRESS"] },
  done: { label: "Done", statuses: ["DONE"] },
  dismissed: { label: "Dismissed", statuses: ["DISMISSED"] },
} satisfies Record<string, { label: string; statuses: ActionStatus[] }>;
type View = keyof typeof VIEWS;

const LIMIT = 300;
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export default async function ActionPlanPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const ctx = await getTenantContext();
  const { view: rawView } = await searchParams;
  const view: View = rawView && rawView in VIEWS ? (rawView as View) : "open";
  const where: Prisma.ActionItemWhereInput = { tenantId: ctx.tenantId, status: { in: VIEWS[view].statuses } };

  const [items, total, counts, members, overview, rollup] = await Promise.all([
    db.actionItem.findMany({ where, orderBy: [{ priority: "desc" }, { dueDate: "asc" }, { createdAt: "asc" }], take: LIMIT }),
    db.actionItem.count({ where }),
    db.actionItem.groupBy({ by: ["status"], where: { tenantId: ctx.tenantId }, _count: { _all: true } }),
    db.membership.findMany({ where: { tenantId: ctx.tenantId }, select: { user: { select: { email: true } } } }),
    reconciliationOverview(ctx.tenantId),
    loadRollup(ctx.tenantId),
  ]);
  const count = (s: ActionStatus[]) => counts.filter((c) => s.includes(c.status)).reduce((n, c) => n + c._count._all, 0);
  const emails = members.map((m) => m.user.email).sort();
  const canEdit = ACTION_EDIT_ROLES.has(ctx.role);
  const today = day(new Date());

  return (
    <div>
      <PageHeader
        eyebrow="Well inventory · Action plan"
        title="Deficiencies against AER records"
        italicTail="and who is fixing them."
        lede="Each item is a place where your well files and AER records disagree. Assign an owner and due date. Re-running reconciliation marks fixed items done and reopens anything still wrong."
        meta={
          <>
            <MetaChip>{overview.release ? `AER ST37 · ${overview.release}` : "No AER release loaded"}</MetaChip>
            <MetaChip>
              <Link href="/inventory" className="underline underline-offset-4 hover:text-ink">
                Back to inventory
              </Link>
            </MetaChip>
            <MetaChip>
              <a href="/api/action-plan-export" className="underline underline-offset-4 hover:text-ink">
                Download CSV
              </a>
            </MetaChip>
            <MetaChip>
              <a href="/api/action-plan-export?format=pdf" className="underline underline-offset-4 hover:text-ink">
                Download PDF
              </a>
            </MetaChip>
          </>
        }
      />

      {overview.lastRunAt ? <ScheduleSummary rollup={rollup} /> : null}

      <nav aria-label="Filter by status" className="mt-10 flex flex-wrap gap-2">
        {(Object.keys(VIEWS) as View[]).map((v) => (
          <Link
            key={v}
            href={v === "open" ? "/inventory/action-plan" : `/inventory/action-plan?view=${v}`}
            aria-current={v === view ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
              v === view ? "border-ink bg-ink text-paper-soft" : "border-ink/20 text-ink hover:border-ink/40"
            }`}
          >
            {VIEWS[v].label} · {count(VIEWS[v].statuses)}
          </Link>
        ))}
      </nav>

      {!overview.lastRunAt ? (
        <p className="mt-8 rounded-md border border-dashed border-ink/25 bg-paper-soft p-8 text-sm text-ink-60">
          Reconciliation hasn&apos;t run yet.{" "}
          <Link href="/inventory" className="text-ink underline underline-offset-4">
            Run it from the inventory page
          </Link>{" "}
          to build the action plan.
        </p>
      ) : items.length === 0 ? (
        <p className="mt-8 rounded-md border border-dashed border-ink/25 bg-paper-soft p-8 text-sm text-ink-60">
          Nothing {VIEWS[view].label.toLowerCase()} right now.
        </p>
      ) : (
        <ul className="mt-8 flex flex-col divide-y divide-ink/10 rounded-md border border-ink/10 bg-paper-soft">
          {items.map((i) => {
            const band = priorityBand(i.priority);
            const overdue = i.dueDate && (i.status === "OPEN" || i.status === "IN_PROGRESS") && day(i.dueDate) < today;
            return (
              <li key={i.id} className="flex flex-col gap-5 p-6 lg:flex-row lg:justify-between lg:gap-10">
                <div className="flex max-w-2xl flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] ${
                        band === "High" ? "border-flag/50 text-flag" : "border-ink/20 text-ink-60"
                      }`}
                    >
                      {band} priority
                    </span>
                    <span className="font-mono text-[11px] text-ink-60">{KIND_LABEL[i.kind]}</span>
                    <span className="font-mono text-[11px] text-ink-60" title={DIRECTIVE_FOR_KIND[i.kind].topic}>
                      {DIRECTIVE_FOR_KIND[i.kind].code}
                    </span>
                    {i.licenceNumber ? <span className="font-mono text-xs text-ink">{i.licenceNumber}</span> : null}
                    {i.aerUwi ? <span className="font-mono text-[11px] text-ink-60">{displayUwi(i.aerUwi)}</span> : null}
                    {overdue ? <span className="font-mono text-[11px] text-flag">Overdue</span> : null}
                    {i.clearedAt ? (
                      <span className="font-mono text-[11px] text-ink-45">Resolved on AER {day(i.clearedAt)}</span>
                    ) : null}
                  </div>
                  <h2 className="text-base font-medium text-ink">{i.title}</h2>
                  <p className="text-sm leading-relaxed text-ink-60">{i.detail}</p>
                  <p className="text-sm leading-relaxed text-ink">
                    <span className="font-medium">Next step: </span>
                    {i.recommendation}
                  </p>
                  <p className="font-mono text-[11px] text-ink-45">
                    Found {day(i.detectedAt)} · {STATUS_LABEL[i.status]}
                    {i.updatedByEmail ? ` · last updated by ${i.updatedByEmail}` : ""}
                  </p>
                </div>
                <div className="w-full lg:max-w-md">
                  <ActionItemForm
                    id={i.id}
                    canEdit={canEdit}
                    members={emails}
                    values={{ status: i.status, ownerEmail: i.ownerEmail ?? "", dueDate: day(i.dueDate), note: i.note ?? "" }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {total > items.length ? (
        <p className="mt-4 text-sm text-ink-60">
          Showing the {items.length} highest-priority of {total}. The CSV includes all of them.
        </p>
      ) : null}
    </div>
  );
}
