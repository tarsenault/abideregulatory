import { getTenantContext } from "@/lib/tenant";

export default async function AssistantPage() {
  await getTenantContext();
  return (
    <div>
      <p className="eyebrow">(04) Regulatory assistant</p>
      <h1 className="mt-4 font-serif text-4xl tracking-tighter2">Regulatory AI assistant</h1>
      <p className="mt-3 max-w-xl text-sm text-ink-60">
        Every answer cites the directive, section, effective date and last-verified date — or
        it refuses to answer. Your questions never enter a shared AI context.
      </p>

      <div className="mt-10 rounded border border-ink/10 bg-paper-soft p-6">
        <div className="eyebrow">Example</div>
        <p className="mt-3 font-serif text-lg">&ldquo;What changed in Bulletin 2026-18?&rdquo;</p>
        <p className="mt-3 text-sm text-ink-60">
          Section 4 of Directive 088 now uses the term &ldquo;licensee quota&rdquo; in place
          of &ldquo;mandatory closure spend.&rdquo;
        </p>
        <div className="mt-4 font-mono text-[11px] uppercase tracking-[0.1em] text-ink-45">
          D-088 §4 · Effective Apr 2026 · Verified 2026-12-01
        </div>
      </div>
    </div>
  );
}
