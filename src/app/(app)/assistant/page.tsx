import { getTenantContext } from "@/lib/tenant";
import { PageHeader, Section, Rule, MetaChip } from "@/components/page-chrome";
import { ComplianceChat } from "@/components/assistant/compliance-chat";
import { getAiEntitlement } from "@/lib/ai/entitlement";
import { listDirectives } from "@/lib/ai/directives";
import { getAiPrivacy } from "@/lib/ai/privacy";

export default async function AssistantPage() {
  const ctx = await getTenantContext();
  const [entitlement, directives, privacy] = await Promise.all([
    getAiEntitlement(ctx.tenantId),
    listDirectives(),
    getAiPrivacy(ctx.tenantId),
  ]);
  const shared = [
    privacy.maskIdentifiers ? "IDs hidden" : "IDs shared",
    privacy.shareFinancials ? "costs shared" : "costs not shared",
    privacy.shareUploads ? "uploads shared" : "uploads not shared",
    privacy.zeroRetention ? "zero retention" : "no training",
  ].join(", ");
  const usedPct = entitlement.monthlyLimit
    ? Math.min(100, Math.round((entitlement.usedThisMonth / entitlement.monthlyLimit) * 100))
    : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Regulatory assistant"
        title="Answers you can cite"
        italicTail="to the board."
        lede="Every answer names the directive, the section, the effective date, and the date we last verified it against the AER source. Or it refuses to answer."
        meta={
          <>
            <MetaChip>Tenant · {ctx.tenantSlug}</MetaChip>
            <MetaChip>Grounded in AER directives</MetaChip>
            <MetaChip>Your queries stay private</MetaChip>
          </>
        }
      />

      <Section>
        {!entitlement.enabled ? (
          <div className="rounded-md border border-ink/10 bg-paper-soft p-8 md:p-10">
            <div className="eyebrow">AI add-on</div>
            <p className="mt-4 max-w-2xl text-pretty text-xl font-light leading-snug">
              Ask questions about your wells and the AER directives in plain language, with every
              requirement cited to its directive and section.
            </p>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-60">
              The assistant isn&apos;t enabled for your organization yet.
            </p>
            <a
              href="mailto:hello@abideregulatory.com?subject=Enable%20the%20AI%20add-on"
              className="mt-6 inline-flex rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper"
            >
              Ask us to turn it on
            </a>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] tracking-[0.02em] text-ink-45">
              <span>
                Directives loaded ·{" "}
                <span className="text-ink">
                  {directives.length ? directives.map((d) => d.code).join(", ") : "none yet"}
                </span>
              </span>
              <span>
                This month · <span className="text-ink">{usedPct}% of allowance used</span>
              </span>
              <span>
                Privacy · <span className="text-ink">{shared}</span> ·{" "}
                <a href="/settings" className="text-ink underline underline-offset-2 hover:no-underline">
                  Settings
                </a>
              </span>
            </div>
            {entitlement.remaining <= 0 ? (
              <p role="status" className="rounded-md border border-ink/15 px-4 py-3 text-sm text-ink-60">
                This month&apos;s assistant allowance is used up. It resets on the 1st.
              </p>
            ) : (
              <ComplianceChat />
            )}
            <p className="text-xs leading-relaxed text-ink-45">
              Guidance only, not a regulatory determination. Confirm requirements against the AER source before acting.
            </p>
          </div>
        )}
      </Section>

      <Rule />

      <Section eyebrow="Guardrails" title="Three rules we never break">
        <div className="grid gap-8 border-t border-ink/10 pt-6 md:grid-cols-3">
          {[
            {
              n: "I",
              title: "Cite or refuse",
              body: "Every answer names its directive, section, and verified date. If none exists, the assistant refuses the question rather than guessing.",
            },
            {
              n: "II",
              title: "No shared context",
              body: "Your queries and documents never enter a shared AI context. Your tenant's data stays inside your tenant.",
            },
            {
              n: "III",
              title: "Never invent",
              body: "If a figure isn't in the AER's published file, it isn't AER-official. The assistant will say so plainly.",
            },
          ].map((r) => (
            <div key={r.n}>
              <div className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
                Rule {r.n}
              </div>
              <div className="mt-3 text-xl font-medium leading-[1.3]">{r.title}</div>
              <p className="mt-3 text-sm leading-relaxed text-ink-60">{r.body}</p>
            </div>
          ))}
        </div>
      </Section>

    </div>
  );
}
