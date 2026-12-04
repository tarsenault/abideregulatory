import { getTenantContext } from "@/lib/tenant";
import { PageHeader, Section, Rule, MetaChip } from "@/components/page-chrome";

export default async function AssistantPage() {
  const ctx = await getTenantContext();

  return (
    <div>
      <PageHeader
        number="04"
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

      <Section eyebrow="Example" title="A grounded answer looks like this">
        <div className="overflow-hidden rounded-sm bg-ink text-paper">
          <div className="px-7 py-6">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-paper/60">
              Question
            </div>
            <p className="mt-4 max-w-2xl font-serif text-2xl leading-snug tracking-tightish">
              &ldquo;What changed in{" "}
              <em className="font-light italic text-paper/70">Bulletin 2026-18</em>?&rdquo;
            </p>
          </div>
          <div className="border-t border-paper/10 px-7 py-6">
            <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-paper/60">
              Answer
            </div>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-paper">
              Section 4 of Directive 088 now uses the term{" "}
              <em className="font-serif italic">&ldquo;licensee quota&rdquo;</em> in
              place of &ldquo;mandatory closure spend.&rdquo; The underlying
              calculation is unchanged; language is updated to match D-013 vocabulary.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] uppercase tracking-[0.14em] text-paper/60">
              <span>
                Source · <span className="text-paper">D-088 §4</span>
              </span>
              <span className="h-3 w-px bg-paper/25" />
              <span>Effective · Apr 2026</span>
              <span className="h-3 w-px bg-paper/25" />
              <span>Last verified · 2026-12-01</span>
            </div>
          </div>
        </div>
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
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-45">
                Rule {r.n}
              </div>
              <div className="mt-3 font-serif text-xl tracking-tightish">{r.title}</div>
              <p className="mt-3 text-sm leading-relaxed text-ink-60">{r.body}</p>
            </div>
          ))}
        </div>
      </Section>

      <Rule />

      <Section>
        <div className="rounded-sm border border-dashed border-ink/25 bg-paper-soft p-10">
          <div className="eyebrow">Phase 2</div>
          <p className="mt-4 max-w-2xl font-serif text-xl leading-snug tracking-tightish">
            The assistant turns on once the AER directive corpus is ingested and
            embedded.{" "}
            <em className="font-light italic text-ink-60">
              The citation shape above is the contract — not a mock.
            </em>
          </p>
        </div>
      </Section>
    </div>
  );
}
