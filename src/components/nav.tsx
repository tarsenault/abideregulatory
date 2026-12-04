import Link from "next/link";
import { Brand } from "./brand";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inventory", label: "Inventory" },
  { href: "/closure", label: "Closure plan" },
  { href: "/assistant", label: "Assistant" },
  { href: "/settings", label: "Settings" },
] as const;

export function Sidebar({ tenantName }: { tenantName: string }) {
  return (
    <aside className="flex w-60 flex-col border-r border-ink/10 bg-paper-soft">
      <div className="border-b border-ink/10 px-6 py-6">
        <Brand size="md" />
        <div className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-60">
          {tenantName}
        </div>
      </div>
      <nav className="flex-1 px-3 py-6">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="block rounded px-3 py-2 text-sm text-ink-soft hover:bg-ink/5"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="border-t border-ink/10 px-6 py-5 font-mono text-[10px] uppercase tracking-[0.14em] text-ink-45">
        Demo tenant · Phase 1
      </div>
    </aside>
  );
}
