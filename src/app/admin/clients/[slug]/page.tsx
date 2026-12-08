import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-chrome";
import { requireStaff } from "@/lib/admin/staff";
import { ACTION_LABELS, type AdminAction } from "@/lib/admin/audit";
import { AddMemberForm } from "@/components/admin/add-member-form";
import { AiAddonForm } from "@/components/admin/ai-addon-form";
import { MemberRow, type MemberView } from "@/components/admin/member-row";

const dateFmt = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "America/Edmonton" });
const timeFmt = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Edmonton" });

function describe(action: string, detail: unknown) {
  const d = (detail ?? {}) as Record<string, unknown>;
  if (typeof d.email === "string") {
    if (action === "member.role_changed") return `${d.email}: ${String(d.from).toLowerCase()} → ${String(d.to).toLowerCase()}`;
    return d.email;
  }
  if (action === "ai_addon.updated") {
    const to = d.to as { enabled?: boolean; limit?: number } | undefined;
    return to ? `${to.enabled ? "On" : "Off"} · ${Number(to.limit ?? 0).toLocaleString("en-CA")} tokens/month` : "";
  }
  if (action === "demo_wells.seeded") return `${d.count ?? 0} wells`;
  if (action === "client.created" && typeof d.name === "string") return d.name;
  return "";
}

export default async function ClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  await requireStaff();
  const [{ slug }, { notice }] = await Promise.all([params, searchParams]);

  const tenant = await db.tenant.findUnique({
    where: { slug },
    include: {
      users: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { email: true, workosId: true, _count: { select: { memberships: true } } } } },
      },
      _count: { select: { wells: true, uploads: true } },
    },
  });
  if (!tenant) notFound();

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [usage, events] = await Promise.all([
    db.aiQuery.aggregate({
      where: { tenantId: tenant.id, createdAt: { gte: monthStart } },
      _sum: { inputTokens: true, outputTokens: true },
    }),
    db.adminAuditEvent.findMany({ where: { tenantId: tenant.id }, orderBy: { createdAt: "desc" }, take: 25 }),
  ]);
  const usedThisMonth = (usage._sum.inputTokens ?? 0) + (usage._sum.outputTokens ?? 0);

  const members: MemberView[] = tenant.users.map((m) => ({
    membershipId: m.id,
    email: m.user.email,
    role: m.role,
    hasLogin: Boolean(m.user.workosId),
    addedOn: dateFmt.format(m.createdAt),
    otherClients: m.user._count.memberships - 1,
  }));

  return (
    <div className="flex flex-col gap-12">
      <Link href="/admin" className="font-mono text-[11px] tracking-[0.02em] text-ink-60 hover:text-ink">
        ← All clients
      </Link>
      <PageHeader
        eyebrow="Client"
        title={tenant.name}
        meta={
          <>
            <span>ID · <span className="text-ink-60">{tenant.slug}</span></span>
            <span>Licensee · <span className="text-ink-60">{tenant.aerLicenseeCode ?? "not set"}</span></span>
            <span>Wells · <span className="text-ink-60">{tenant._count.wells.toLocaleString("en-CA")}</span></span>
            <span>Uploads · <span className="text-ink-60">{tenant._count.uploads.toLocaleString("en-CA")}</span></span>
            <span>Added · <span className="text-ink-60">{dateFmt.format(tenant.createdAt)}</span></span>
          </>
        }
      />

      {notice ? (
        <p role="status" className="rounded-lg border border-moss/30 bg-moss-tint px-5 py-4 text-sm leading-relaxed text-ink">
          {notice}
        </p>
      ) : null}

      <div className="grid gap-12 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="members-heading" className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <p className="eyebrow">Team</p>
            <h2 id="members-heading" className="text-2xl font-light tracking-[-0.02em]">
              Members
            </h2>
          </div>
          {members.length === 0 ? (
            <p className="text-base text-ink-60">No one can sign in to this client yet. Invite someone below.</p>
          ) : (
            <ul className="flex flex-col border-t border-ink/10">
              {members.map((m) => (
                <MemberRow key={m.membershipId} member={m} />
              ))}
            </ul>
          )}
          <div className="flex flex-col gap-4 rounded-lg border border-ink/10 bg-paper-soft p-6">
            <h3 className="text-base font-medium text-ink">Invite someone</h3>
            <AddMemberForm tenantId={tenant.id} />
          </div>
        </section>

        <aside className="flex flex-col gap-10">
          <section aria-labelledby="addon-heading" className="flex flex-col gap-5 rounded-lg border border-ink/10 bg-paper-soft p-6">
            <div className="flex flex-col gap-2">
              <p className="eyebrow">AI add-on</p>
              <h2 id="addon-heading" className="text-xl font-light tracking-[-0.02em]">
                Ask Abide
              </h2>
            </div>
            <AiAddonForm tenantId={tenant.id} enabled={tenant.aiAddonEnabled} limit={tenant.aiMonthlyTokenLimit} usedThisMonth={usedThisMonth} />
          </section>

          <section aria-labelledby="activity-heading" className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <p className="eyebrow">Audit trail</p>
              <h2 id="activity-heading" className="text-xl font-light tracking-[-0.02em]">
                Staff activity
              </h2>
            </div>
            {events.length === 0 ? (
              <p className="text-sm leading-relaxed text-ink-60">Nothing yet. Changes made here are recorded with who made them.</p>
            ) : (
              <ol className="flex flex-col border-t border-ink/10">
                {events.map((e) => (
                  <li key={e.id} className="flex flex-col gap-1 border-b border-ink/10 py-3">
                    <span className="text-sm text-ink">
                      {ACTION_LABELS[e.action as AdminAction] ?? e.action}
                      {describe(e.action, e.detail) ? <span className="text-ink-60"> · {describe(e.action, e.detail)}</span> : null}
                    </span>
                    <span className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
                      {timeFmt.format(e.createdAt)} · {e.actorEmail}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
