// Shared brand components for the authenticated app. The visual language
// tracks abideregulatory.com: light Geist headings, Geist Mono eyebrows with a
// moss dot, white cards on cool paper, hairline rules.

import { ReactNode } from "react";

export function PageHeader({
  eyebrow,
  title,
  italicTail,
  lede,
  meta,
}: {
  eyebrow: string;
  title: string;
  italicTail?: string;
  lede?: string;
  meta?: ReactNode;
}) {
  return (
    <header className="border-b border-ink/10 pb-10">
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="mt-5 max-w-3xl text-balance text-[38px] font-light leading-[1.04] tracking-[-0.03em] md:text-[44px] lg:text-[64px]">
        {title}
        {italicTail ? (
          <>
            {" "}
            <em className="text-ink-60">{italicTail}</em>
          </>
        ) : null}
      </h1>
      {lede ? (
        <p className="mt-6 max-w-xl text-pretty text-base leading-relaxed text-ink-60">{lede}</p>
      ) : null}
      {meta ? (
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 font-mono text-[11px] tracking-[0.02em] text-ink-45">
          {meta}
        </div>
      ) : null}
    </header>
  );
}

export function Section({
  eyebrow,
  title,
  children,
  className = "",
}: {
  eyebrow?: string;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`mt-14 ${className}`}>
      {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
      {title ? (
        <h2 className="mt-3 text-balance text-[28px] font-light leading-[1.15] tracking-[-0.015em] lg:text-[34px]">{title}</h2>
      ) : null}
      <div className={eyebrow || title ? "mt-6" : ""}>{children}</div>
    </section>
  );
}

// A branded figure: large serif value + optional mono source citation and caption.
export function Figure({
  value,
  label,
  caption,
  source,
}: {
  value: string;
  label: string;
  caption?: string;
  source?: SourceKind;
}) {
  return (
    <div className="rounded-md border border-ink/10 bg-paper-soft px-5 pb-5 pt-4">
      <div className="eyebrow">{label}</div>
      <div className="mt-4 text-[2.1rem] font-light leading-none tracking-[-0.03em]">
        {value}
      </div>
      {caption ? <div className="mt-3 text-xs text-ink-60">{caption}</div> : null}
      {source ? (
        <div className="mt-3">
          <SourceTag kind={source} />
        </div>
      ) : null}
    </div>
  );
}

// Source provenance tag — one of the four figures in the cost model.
// The landing talks about these by name; use the same vocabulary in-app.
export type SourceKind =
  | "aer-official"
  | "aer-derived"
  | "operator-assumption"
  | "model"
  | "operator-entered"
  | "pending";

const SOURCE_COPY: Record<SourceKind, { short: string; tone: string }> = {
  "aer-official": { short: "AER · official", tone: "border-ink/35 text-ink" },
  "aer-derived": { short: "AER · derived", tone: "border-ink/25 text-ink" },
  "operator-assumption": {
    short: "Operator assumption",
    tone: "border-prairie-field/50 text-prairie-field",
  },
  model: { short: "Model", tone: "border-ink/20 text-ink-60" },
  "operator-entered": {
    short: "Operator-entered",
    tone: "border-prairie-field/50 text-prairie-field",
  },
  pending: { short: "Pending reconciliation", tone: "border-ink/20 text-ink-45" },
};

export function SourceTag({ kind }: { kind: SourceKind }) {
  const { short, tone } = SOURCE_COPY[kind];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] tracking-[0.02em] ${tone}`}
    >
      {short}
    </span>
  );
}

// Thin editorial rule used to break pages into sections, matching the
// marketing landing's hairline breaks.
export function Rule({ className = "" }: { className?: string }) {
  return <hr className={`my-12 border-ink/10 ${className}`} />;
}

// Mono small-caps meta pill ("as of Dec 1 2026", "Directive 088 §4", etc.).
export function MetaChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 border-l border-ink/15 pl-3 first:border-l-0 first:pl-0">
      {children}
    </span>
  );
}
