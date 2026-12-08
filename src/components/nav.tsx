"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Brand } from "./brand";
import { ClientSwitcher, type SwitcherClient } from "./client-switcher";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/inventory", label: "Well inventory" },
  { href: "/closure", label: "Closure planning" },
  { href: "/reports", label: "Compliance reports" },
  { href: "/assistant", label: "Regulatory assistant" },
  { href: "/settings", label: "Settings" },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

type NavProps = {
  tenantName: string;
  isStaff?: boolean;
  clients?: SwitcherClient[];
  activeTenantId: string;
};

export function MobileNav({ tenantName, isStaff = false, clients = [], activeTenantId }: NavProps) {
  const pathname = usePathname();

  return (
    <div className="border-b border-ink/10 bg-paper-soft lg:hidden print:!hidden">
      <div className="flex items-center justify-between gap-4 px-5 pb-3 pt-4">
        <Brand size="sm" />
        <p className="truncate font-mono text-[11px] tracking-[0.02em] text-ink-60">
          Operator · <span className="text-ink">{tenantName}</span>
        </p>
      </div>
      {clients.length > 1 ? (
        <div className="px-5 pb-3">
          <ClientSwitcher clients={clients} activeTenantId={activeTenantId} />
        </div>
      ) : null}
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
          {isStaff ? (
            <li>
              <Link href="/admin" className="block whitespace-nowrap rounded-full border border-ink/20 px-4 py-2 text-sm leading-[1.3] text-ink-soft hover:bg-ink/5">
                Staff console
              </Link>
            </li>
          ) : null}
        </ul>
      </nav>
    </div>
  );
}

export function Sidebar({ tenantName, isStaff = false, clients = [], activeTenantId }: NavProps) {
  const pathname = usePathname();

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-ink/10 bg-paper-soft lg:flex print:!hidden">
      <div className="border-b border-ink/10 px-6 pb-6 pt-7">
        <Brand size="md" />
        <p className="mt-4 font-mono text-[11px] tracking-[0.02em] text-ink-60">
          Operator · <span className="text-ink">{tenantName}</span>
        </p>
        {clients.length > 1 ? (
          <div className="mt-4">
            <ClientSwitcher clients={clients} activeTenantId={activeTenantId} />
          </div>
        ) : null}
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
        {isStaff ? (
          <Link href="/admin" className="font-mono text-[11px] tracking-[0.02em] text-ink hover:underline">
            Staff console →
          </Link>
        ) : null}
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
