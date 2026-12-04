import { requireSession } from "@/lib/auth";
import { Sidebar } from "@/components/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  return (
    <div className="flex min-h-screen bg-paper">
      <Sidebar tenantName={session.tenantSlug} />
      <main className="flex-1 overflow-y-auto">
        <header className="flex items-center justify-between border-b border-ink/10 bg-paper-soft px-10 py-5">
          <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-60">
            Signed in as {session.email} · {session.role}
          </div>
          <form action="/api/auth/logout" method="post">
            <button className="text-sm text-ink-60 hover:text-ink">Sign out</button>
          </form>
        </header>
        <div className="px-10 py-10">{children}</div>
      </main>
    </div>
  );
}
