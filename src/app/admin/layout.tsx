import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { requireStaff } from "@/lib/admin/staff";

export const metadata: Metadata = {
  title: "Staff console · Abide",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="border-b border-ink/10 bg-paper-soft">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 md:px-8 lg:px-12">
          <div className="flex items-center gap-5">
            <Link href="/admin" aria-label="Staff console home">
              <Brand size="sm" />
            </Link>
            <span className="rounded-full bg-ink px-3 py-1 font-mono text-[11px] tracking-[0.02em] text-paper-soft">Staff console</span>
          </div>
          <nav aria-label="Staff console" className="flex flex-wrap items-center gap-5 font-mono text-[11px] tracking-[0.02em] text-ink-60">
            <Link href="/admin" className="hover:text-ink">
              Clients
            </Link>
            <Link href="/admin/clients/new" className="hover:text-ink">
              Add a client
            </Link>
            <span aria-hidden="true" className="hidden h-3 w-px bg-ink/20 md:block" />
            <span className="hidden md:inline">
              Signed in · <span className="text-ink">{staff.email}</span>
            </span>
            <form action="/api/auth/logout" method="post">
              <button className="hover:text-ink">Sign out →</button>
            </form>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-10 md:px-8 lg:px-12 lg:py-14">{children}</main>
    </div>
  );
}
