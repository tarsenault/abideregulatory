import { listClientMemberships, requireSession } from "@/lib/auth";
import { MobileNav, Sidebar } from "@/components/nav";
import { getStaff } from "@/lib/admin/staff";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const [staff, memberships] = await Promise.all([getStaff(), listClientMemberships(session.userId)]);
  const isStaff = Boolean(staff);
  const clients = memberships.map((m) => ({ id: m.tenantId, name: m.name }));
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton" }).format(new Date());

  return (
    <div className="flex min-h-screen flex-col bg-paper lg:flex-row">
      <Sidebar tenantName={session.tenantSlug} isStaff={isStaff} clients={clients} activeTenantId={session.tenantId} />
      <MobileNav tenantName={session.tenantSlug} isStaff={isStaff} clients={clients} activeTenantId={session.tenantId} />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <header className="flex items-center justify-between gap-4 print:hidden border-b border-ink/10 bg-paper px-5 py-4 md:px-8 lg:px-12 lg:py-5">
          <div className="flex min-w-0 items-center gap-6 font-mono text-[11px] tracking-[0.02em] text-ink-45">
            <span className="whitespace-nowrap">
              As of <span className="text-ink-60">{today}</span>
            </span>
            <span aria-hidden="true" className="hidden h-3 w-px bg-ink/20 md:block" />
            <span className="hidden truncate md:inline">
              Signed in · <span className="text-ink-60">{session.email}</span>
            </span>
            <span aria-hidden="true" className="hidden h-3 w-px bg-ink/20 md:block" />
            <span className="hidden whitespace-nowrap md:inline">
              Role · <span className="text-ink-60">{session.role.toLowerCase()}</span>
            </span>
          </div>
          <form action="/api/auth/logout" method="post" className="shrink-0">
            <button className="whitespace-nowrap py-1 font-mono text-[11px] tracking-[0.02em] text-ink-60 hover:text-ink">
              Sign out →
            </button>
          </form>
        </header>
        <div className="mx-auto max-w-6xl px-5 py-10 md:px-8 lg:px-12 lg:py-14">{children}</div>
      </main>
    </div>
  );
}
