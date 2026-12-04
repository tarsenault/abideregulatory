"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "./brand";

const NAV = [
  { n: "01", href: "/dashboard", label: "Dashboard" },
  { n: "02", href: "/inventory", label: "Well inventory" },
  { n: "03", href: "/closure", label: "Closure planning" },
  { n: "04", href: "/assistant", label: "Regulatory assistant" },
  { n: "05", href: "/settings", label: "Settings" },
] as const;

export function Sidebar({ tenantName }: { tenantName: string }) {
  const pathname = usePathname();

  return (
    <aside className="flex w-64 flex-col border-r border-ink/10 bg-paper-soft">
      <div className="border-b border-ink/10 px-6 pb-6 pt-7">
        <Brand size="md" />
        <div className="mt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-ink-45">
          Operator · {tenantName}
        </div>
      </div>

      <nav className="flex-1 px-3 py-6">
        {NAV.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`group mb-1 flex items-baseline gap-3 rounded px-3 py-2 text-sm transition-colors ${
                active
                  ? "bg-ink text-paper"
                  : "text-ink-soft hover:bg-ink/5"
              }`}
            >
              <span
                className={`font-mono text-[10px] tracking-[0.12em] ${
                  active ? "text-paper/70" : "text-ink-45 group-hover:text-ink-60"
                }`}
              >
                {item.n}
              </span>
              <span className={active ? "font-medium" : ""}>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-ink/10 px-6 py-5">
        <div className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-ink-45">
          Phase 1 · scaffold
        </div>
        <div className="mt-2 text-[11px] leading-snug text-ink-60">
          A product of{" "}
          <span className="font-serif italic text-ink">Hopatoo Innovation.</span>
        </div>
        <a
          href="mailto:hello@abideregulatory.com"
          className="mt-3 block font-mono text-[10px] uppercase tracking-[0.14em] text-ink-45 hover:text-ink"
        >
          hello@abideregulatory.com
        </a>
      </div>
    </aside>
  );
}
