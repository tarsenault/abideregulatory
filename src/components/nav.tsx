"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "./brand";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inventory", label: "Well inventory" },
  { href: "/closure", label: "Closure planning" },
  { href: "/assistant", label: "Regulatory assistant" },
  { href: "/settings", label: "Settings" },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MobileNav({ tenantName }: { tenantName: string }) {
  const pathname = usePathname();

  return (
    <div className="border-b border-ink/10 bg-paper-soft lg:hidden">
      <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-4">
        <Brand size="sm" />
        <p className="truncate font-mono text-[11px] tracking-[0.02em] text-ink-60">
          Operator · <span className="text-ink">{tenantName}</span>
        </p>
      </div>
      <nav aria-label="Portal" className="overflow-x-auto [scrollbar-width:none]">
        <ul className="flex w-max gap-1 px-3 pb-3">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`block whitespace-nowrap rounded-full px-4 py-2 text-sm leading-[1.3] transition-colors ${
                    active ? "bg-ink font-medium text-paper" : "text-ink-soft hover:bg-ink/5"
                  }`}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

export function Sidebar({ tenantName }: { tenantName: string }) {
  const pathname = usePathname();

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-ink/10 bg-paper-soft lg:flex">
      <div className="border-b border-ink/10 px-6 pb-6 pt-7">
        <Brand size="md" />
        <p className="mt-4 font-mono text-[11px] tracking-[0.02em] text-ink-60">
          Operator · <span className="text-ink">{tenantName}</span>
        </p>
      </div>

      <nav aria-label="Portal" className="flex flex-1 flex-col gap-1 px-3 py-6">
        {NAV.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-4 py-2.5 text-[15px] leading-[1.3] transition-colors ${
                active ? "bg-ink font-medium text-paper" : "text-ink-soft hover:bg-ink/5"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="flex flex-col gap-2 border-t border-ink/10 px-6 py-5">
        <p className="text-xs leading-relaxed text-ink-60">
          A product of <span className="text-ink">Hopatoo Innovation.</span>
        </p>
        <a
          href="mailto:hello@abideregulatory.com"
          className="font-mono text-[11px] tracking-[0.02em] text-ink-60 hover:text-ink"
        >
          hello@abideregulatory.com
        </a>
      </div>
    </aside>
  );
}
