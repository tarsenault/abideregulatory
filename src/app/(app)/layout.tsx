import { requireSession } from "@/lib/auth";
import { Sidebar } from "@/components/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton" }).format(new Date());

  return (
    <div className="flex min-h-screen bg-paper">
      <Sidebar tenantName={session.tenantSlug} />
      <main className="flex-1 overflow-y-auto">
        <header className="flex items-center justify-between border-b border-ink/10 bg-paper px-12 py-5">
          <div className="flex items-center gap-6 font-mono text-[11px] tracking-[0.02em] text-ink-45">
            <span>
              As of <span className="text-ink-60">{today}</span>
            </span>
            <span className="h-3 w-px bg-ink/20" />
            <span>
              Signed in · <span className="text-ink-60">{session.email}</span>
            </span>
            <span className="h-3 w-px bg-ink/20" />
            <span>
              Role · <span className="text-ink-60">{session.role.toLowerCase()}</span>
            </span>
          </div>
          <form action="/api/auth/logout" method="post">
            <button className="font-mono text-[11px] tracking-[0.02em] text-ink-60 hover:text-ink">
              Sign out →
            </button>
          </form>
        </header>
        <div className="mx-auto max-w-6xl px-12 py-14">{children}</div>
      </main>
    </div>
  );
}
