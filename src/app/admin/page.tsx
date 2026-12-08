import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-chrome";
import { requireStaff } from "@/lib/admin/staff";

const dateFmt = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "America/Edmonton" });

export default async function AdminClientsPage() {
  await requireStaff();
  const [tenants, pending] = await Promise.all([
    db.tenant.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        slug: true,
        aerLicenseeCode: true,
        aiAddonEnabled: true,
        createdAt: true,
        _count: { select: { users: true, wells: true } },
      },
    }),
    db.membership.groupBy({ by: ["tenantId"], where: { user: { workosId: null } }, _count: { _all: true } }),
  ]);
  const pendingByTenant = new Map(pending.map((p) => [p.tenantId, p._count._all]));

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        eyebrow="Staff console"
        title="Clients"
        lede="Every operator on Abide. Add a client, invite their team, and switch the Ask Abide add-on on or off."
        meta={<span>{tenants.length.toLocaleString("en-CA")} clients</span>}
      />

      <div className="flex justify-end">
        <Link
          href="/admin/clients/new"
          className="inline-flex items-center rounded-full bg-ink px-5 py-2.5 text-sm text-paper-soft transition-colors hover:bg-ink-soft"
        >
          Add a client
        </Link>
      </div>

      {tenants.length === 0 ? (
        <p className="rounded-lg border border-ink/10 bg-paper-soft p-8 text-base text-ink-60">No clients yet. Add the first one to send an invite.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-ink/10 bg-paper-soft">
          <table className="w-full min-w-[720px] text-left text-sm">
            <caption className="sr-only">Clients</caption>
            <thead className="border-b border-ink/10 font-mono text-[11px] tracking-[0.02em] text-ink-45">
              <tr>
                <th scope="col" className="px-5 py-3 font-normal">Client</th>
                <th scope="col" className="px-5 py-3 font-normal">Licensee</th>
                <th scope="col" className="px-5 py-3 text-right font-normal">Members</th>
                <th scope="col" className="px-5 py-3 text-right font-normal">Wells</th>
                <th scope="col" className="px-5 py-3 font-normal">Ask Abide</th>
                <th scope="col" className="px-5 py-3 font-normal">Added</th>
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => {
                const waiting = pendingByTenant.get(t.id) ?? 0;
                return (
                  <tr key={t.id} className="border-b border-ink/10 last:border-0 hover:bg-paper">
                    <td className="px-5 py-4">
                      <Link href={`/admin/clients/${t.slug}`} className="flex flex-col gap-0.5 hover:underline">
                        <span className="text-base text-ink">{t.name}</span>
                        <span className="font-mono text-[11px] tracking-[0.02em] text-ink-45">{t.slug}</span>
                      </Link>
                    </td>
                    <td className="px-5 py-4 font-mono text-ink-60">{t.aerLicenseeCode ?? "—"}</td>
                    <td className="px-5 py-4 text-right tabular-nums text-ink">
                      {t._count.users}
                      {waiting > 0 ? <span className="ml-2 font-mono text-[11px] text-flag">{waiting} pending</span> : null}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums text-ink">{t._count.wells.toLocaleString("en-CA")}</td>
                    <td className="px-5 py-4">
                      <span className={`font-mono text-[11px] tracking-[0.02em] ${t.aiAddonEnabled ? "text-moss" : "text-ink-45"}`}>
                        {t.aiAddonEnabled ? "On" : "Off"}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-ink-60">{dateFmt.format(t.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
