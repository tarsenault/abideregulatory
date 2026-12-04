import { getTenantContext } from "@/lib/tenant";
import { requireSession } from "@/lib/auth";
import { PageHeader, Section, Rule, MetaChip } from "@/components/page-chrome";

export default async function SettingsPage() {
  const ctx = await getTenantContext();
  const session = await requireSession();

  const rows = [
    { label: "Tenant name", value: ctx.tenantSlug, mono: true },
    { label: "Tenant id", value: ctx.tenantId, mono: true },
    { label: "Your role", value: session.role.toLowerCase() },
    { label: "Signed in as", value: session.email },
    { label: "Display name", value: session.name ?? "—" },
    { label: "User id", value: session.userId, mono: true },
  ];

  return (
    <div>
      <PageHeader
        number="05"
        eyebrow="Settings"
        title="Your tenant"
        italicTail="and session."
        lede="Every data query in Abide filters on the tenant id below — resolved server-side from your session, never from a header or URL parameter."
        meta={
          <>
            <MetaChip>Tenant · {ctx.tenantSlug}</MetaChip>
            <MetaChip>Session · active</MetaChip>
          </>
        }
      />

      <Section eyebrow="Identity" title="How Abide knows who's asking">
        <dl className="grid grid-cols-1 gap-x-10 gap-y-7 border-t border-ink/10 pt-8 md:grid-cols-2">
          {rows.map((r) => (
            <div key={r.label} className="border-b border-ink/5 pb-5">
              <dt className="eyebrow">{r.label}</dt>
              <dd
                className={`mt-3 ${
                  r.mono ? "font-mono text-xs text-ink" : "text-base text-ink"
                }`}
              >
                {r.value}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Rule />

      <Section eyebrow="Isolation" title="Rules we hold ourselves to">
        <div className="grid gap-8 md:grid-cols-3">
          {[
            {
              title: "Tenant id is server-resolved",
              body: "It never comes from a client header, query param, or body. The session cookie is the only authority.",
            },
            {
              title: "Server-only auth modules",
              body: "src/lib/auth.ts and src/lib/tenant.ts are marked \"server-only\" — they cannot be imported into a client bundle.",
            },
            {
              title: "No cross-tenant reads",
              body: "Every Prisma query against a tenant-bearing model passes through getTenantContext() and filters on tenantId.",
            },
          ].map((r) => (
            <div key={r.title} className="rounded-sm border border-ink/10 bg-paper-soft p-6">
              <div className="font-serif text-lg tracking-tightish">{r.title}</div>
              <p className="mt-3 text-sm leading-relaxed text-ink-60">{r.body}</p>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
