"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useMemo, useState, type KeyboardEvent } from "react";
import type { ComplianceAgentUIMessage } from "@/lib/ai/agent";

const SUGGESTIONS = [
  "Which inactive wells have been inactive 10+ years?",
  "What's my total liability, and where is my estimate low?",
  "Draft a closure program for $400,000.",
  "What does Directive 013 require for a suspended well?",
];

const TOOL_LABEL: Record<string, string> = {
  actionPlan: "Read the action plan",
  portfolioSummary: "Read portfolio totals",
  findWells: "Searched your wells",
  wellDetail: "Looked up a well",
  planClosure: "Drafted a closure program",
  uploadMatchIssues: "Checked upload matches",
  searchDirectives: "Searched AER directives",
};

type Part = ComplianceAgentUIMessage["parts"][number];
type Legend = Map<string, string>;

const CODE_SPLIT = /(\b[WR]-[0-9A-Z]{6}\b)/g;

// The model only ever sees codes like W-7K2Q9A. Tool outputs carry a legend of
// code -> real identifier that never goes back to the model; use it to show
// the user their real UWIs and licence numbers.
function collectLegend(messages: ComplianceAgentUIMessage[]): Legend {
  const legend: Legend = new Map();
  for (const m of messages) {
    for (const part of m.parts) {
      if (!part.type.startsWith("tool-")) continue;
      const out = (part as { state?: string; output?: unknown }).output;
      if (!out || typeof out !== "object" || !("legend" in out)) continue;
      const entries = (out as { legend?: Record<string, string> }).legend;
      if (entries) for (const [code, label] of Object.entries(entries)) legend.set(code, label);
    }
  }
  return legend;
}

function Unmasked({ text, legend }: { text: string; legend: Legend }) {
  if (legend.size === 0) return <>{text}</>;
  return (
    <>
      {text.split(CODE_SPLIT).map((seg, i) => {
        const label = legend.get(seg);
        return label ? (
          <span key={i} className="font-mono text-[0.9em]" title={`Shared with the assistant as ${seg}`}>
            {label}
          </span>
        ) : (
          seg
        );
      })}
    </>
  );
}

function Citations({ part }: { part: Extract<Part, { type: "tool-searchDirectives" }> }) {
  if (part.state !== "output-available" || !part.output.available) return null;
  const seen = new Set<string>();
  const cites = part.output.passages.filter((p) => {
    const key = `${p.directive}|${p.section}|${p.page}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (cites.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Sources">
      {cites.map((c) => {
        const label = `${c.directive} ${c.section}${c.page ? ` · p. ${c.page}` : ""}`;
        const title = `${c.title}${c.lastVerified ? ` · verified ${c.lastVerified}` : ""}`;
        return (
          <li key={`${c.directive}-${c.section}-${c.page}`}>
            {c.sourceUrl ? (
              <a
                href={c.sourceUrl}
                target="_blank"
                rel="noreferrer"
                title={title}
                className="inline-flex items-center rounded-full border border-ink/25 px-2.5 py-0.5 font-mono text-[11px] tracking-[0.02em] text-ink hover:bg-ink/5"
              >
                {label}
              </a>
            ) : (
              <span
                title={title}
                className="inline-flex items-center rounded-full border border-ink/25 px-2.5 py-0.5 font-mono text-[11px] tracking-[0.02em] text-ink"
              >
                {label}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function AssistantParts({ parts, legend }: { parts: Part[]; legend: Legend }) {
  const tools = parts.filter((p) => p.type.startsWith("tool-"));
  const used = [...new Set(tools.map((p) => TOOL_LABEL[p.type.slice(5)] ?? "Used a tool"))];
  return (
    <div className="flex flex-col gap-4">
      {used.length > 0 ? (
        <p className="font-mono text-[11px] tracking-[0.02em] text-ink-45">{used.join(" · ")}</p>
      ) : null}
      {parts.map((part, i) => {
        if (part.type === "text") {
          return (
            <p key={i} className="whitespace-pre-wrap text-pretty text-base leading-relaxed text-ink">
              <Unmasked text={part.text} legend={legend} />
            </p>
          );
        }
        if (part.type === "tool-searchDirectives") return <Citations key={i} part={part} />;
        return null;
      })}
    </div>
  );
}

export function ComplianceChat() {
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error, stop } = useChat<ComplianceAgentUIMessage>({
    transport: new DefaultChatTransport({ api: "/api/assistant" }),
  });
  const busy = status === "submitted" || status === "streaming";
  const legend = useMemo(() => collectLegend(messages), [messages]);

  const ask = (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    sendMessage({ text: q });
    setInput("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    ask(input);
  };

  return (
    <div className="flex flex-col gap-6">
      {messages.length === 0 ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {SUGGESTIONS.map((s) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => ask(s)}
                className="w-full rounded-md border border-ink/10 bg-paper-soft px-5 py-4 text-left text-[15px] leading-snug text-ink-soft transition-colors hover:border-ink/25 hover:text-ink"
              >
                {s}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <ol className="flex flex-col gap-6" aria-live="polite">
          {messages.map((m) => (
            <li
              key={m.id}
              className={
                m.role === "user"
                  ? "self-end max-w-[85%] rounded-md bg-ink px-5 py-3 text-paper"
                  : "rounded-md border border-ink/10 bg-paper-soft px-5 py-5 md:px-7"
              }
            >
              <span className="sr-only">{m.role === "user" ? "You asked" : "Assistant"}</span>
              {m.role === "user" ? (
                <p className="whitespace-pre-wrap text-base leading-relaxed">
                  {m.parts.map((p) => (p.type === "text" ? p.text : "")).join("")}
                </p>
              ) : (
                <AssistantParts parts={m.parts} legend={legend} />
              )}
            </li>
          ))}
          {status === "submitted" ? (
            <li className="font-mono text-[11px] tracking-[0.02em] text-ink-45">Working on it…</li>
          ) : null}
        </ol>
      )}

      {error ? (
        <p role="alert" className="rounded-md border border-prairie-field/50 px-4 py-3 text-sm text-prairie-field">
          {error.message || "Something went wrong. Try again."}
        </p>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="flex flex-col gap-3 rounded-md border border-ink/15 bg-paper-soft p-3 md:flex-row md:items-end"
      >
        <label htmlFor="assistant-input" className="sr-only">
          Ask about your wells or AER requirements
        </label>
        <textarea
          id="assistant-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          rows={2}
          maxLength={4000}
          placeholder="Ask about your wells or AER requirements"
          className="min-h-12 flex-1 resize-none bg-transparent px-2 py-2 text-base leading-relaxed text-ink placeholder:text-ink-45 focus:outline-none"
        />
        {busy ? (
          <button
            type="button"
            onClick={() => stop()}
            className="rounded-full border border-ink/25 px-5 py-2.5 text-sm font-medium text-ink hover:bg-ink/5"
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper disabled:opacity-40"
          >
            Ask
          </button>
        )}
      </form>
    </div>
  );
}
