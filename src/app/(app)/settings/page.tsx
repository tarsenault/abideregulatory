import { getTenantContext } from "@/lib/tenant";
import { requireSession } from "@/lib/auth";
import { PageHeader, Section, Rule, MetaChip } from "@/components/page-chrome";
import { AiPrivacyForm } from "@/components/settings/ai-privacy-form";
import { LicenseeCodeForm } from "@/components/settings/licensee-code-form";
import { db } from "@/lib/db";
import { getAiPrivacy, PRIVACY_EDIT_ROLES } from "@/lib/ai/privacy";

export default async function SettingsPage() {
  const ctx = await getTenantContext();
  const session = await requireSession();
  const [privacy, tenant] = await Promise.all([
    getAiPrivacy(ctx.tenantId),
    db.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { aerLicenseeCode: true } }),
  ]);
  const updated = privacy.updatedAt
    ? `Last changed ${new Intl.DateTimeFormat("en-CA", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Edmonton",
      }).format(privacy.updatedAt)}${privacy.updatedBy ? ` by ${privacy.updatedBy}` : ""}`
    : null;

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

      <div id="licensee" className="scroll-mt-24">
        <Section eyebrow="AER licensee" title="The code AER lists your wells under">
          <p className="-mt-2 mb-8 max-w-2xl text-pretty text-sm leading-relaxed text-ink-60">
            Reconciliation uses it to find wells AER lists under your code that are missing from your files, and wells
            in your files that AER lists under another licensee. It&apos;s on your AER well licences and in OneStop.
          </p>
          <LicenseeCodeForm code={tenant.aerLicenseeCode} canEdit={ctx.role === "OWNER" || ctx.role === "COMPLIANCE"} />
        </Section>
      </div>

      <Rule />

      <Section eyebrow="AI privacy" title="What the assistant can see">
        <p className="-mt-2 mb-8 max-w-2xl text-pretty text-sm leading-relaxed text-ink-60">
          These apply to every question your organization asks the assistant. Your Abide reports and
          pages are unaffected. Each change is recorded with who made it.
        </p>
        <AiPrivacyForm
          values={{
            shareFinancials: privacy.shareFinancials,
            shareUploads: privacy.shareUploads,
            maskIdentifiers: privacy.maskIdentifiers,
            zeroRetention: privacy.zeroRetention,
          }}
          canEdit={PRIVACY_EDIT_ROLES.has(ctx.role)}
          updated={updated}
        />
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
            <div key={r.title} className="rounded-md border border-ink/10 bg-paper-soft p-6">
              <div className="text-lg font-medium leading-[1.3]">{r.title}</div>
              <p className="mt-3 text-sm leading-relaxed text-ink-60">{r.body}</p>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
