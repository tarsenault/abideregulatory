"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  approveReportAction,
  generateReportAction,
  reopenReportAction,
  saveNarrativeAction,
} from "@/app/(app)/reports/actions";
import { NarrativeText } from "./narrative-text";

const primary = "rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper disabled:opacity-40";
const secondary = "rounded-full border border-ink/20 px-5 py-2.5 text-sm font-medium text-ink hover:border-ink/40 disabled:opacity-40";

function Message({ error, warning }: { error: string | null; warning?: string | null }) {
  if (error) return <p role="alert" className="text-sm text-red-700">{error}</p>;
  if (warning) return <p role="status" className="text-sm text-prairie-field">{warning}</p>;
  return null;
}

export function GenerateReportForm({ periods, defaultPeriod }: { periods: { value: string; label: string }[]; defaultPeriod: string }) {
  const router = useRouter();
  const [period, setPeriod] = useState(defaultPeriod);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await generateReportAction(period);
          if (!res.ok) return setError(res.error);
          router.push(`/reports/${period}`);
        });
      }}
    >
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="eyebrow">Reporting month</span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="rounded-md border border-ink/15 bg-paper-soft px-3 py-2.5 text-sm text-ink"
          >
            {periods.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={pending} className={primary}>
          {pending ? "Generating…" : "Generate report"}
        </button>
      </div>
      {pending ? <p className="text-sm text-ink-60">Calculating figures and drafting the summary. This can take up to a minute.</p> : null}
      <Message error={error} />
    </form>
  );
}

export function NarrativeEditor({
  period,
  narrative,
  editable,
}: {
  period: string;
  narrative: string | null;
  editable: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(narrative ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!editing) {
    return (
      <div className="flex flex-col gap-4">
        {narrative ? (
          <NarrativeText text={narrative} />
        ) : (
          <p className="text-sm text-ink-60">No summary yet.{editable ? " Write one before approving." : ""}</p>
        )}
        {editable ? (
          <div className="print:hidden">
            <button type="button" className={secondary} onClick={() => { setText(narrative ?? ""); setEditing(true); }}>
              {narrative ? "Edit summary" : "Write summary"}
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3 print:hidden"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await saveNarrativeAction(period, text);
          if (!res.ok) return setError(res.error);
          setEditing(false);
          router.refresh();
        });
      }}
    >
      <label htmlFor="narrative" className="eyebrow">Summary</label>
      <textarea
        id="narrative"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={18}
        maxLength={12000}
        className="w-full rounded-md border border-ink/15 bg-paper-soft p-4 font-mono text-[13px] leading-relaxed text-ink"
      />
      <p className="text-xs text-ink-45">Use &quot;## &quot; for headings and &quot;- &quot; for bullet points.</p>
      <div className="flex flex-wrap gap-3">
        <button type="submit" disabled={pending} className={primary}>{pending ? "Saving…" : "Save summary"}</button>
        <button type="button" disabled={pending} className={secondary} onClick={() => setEditing(false)}>Cancel</button>
      </div>
      <Message error={error} />
    </form>
  );
}

export function ReportControls({
  period,
  status,
  canEdit,
  canApprove,
  canReopen,
  hasNarrative,
  narrativeEdited,
}: {
  period: string;
  status: "DRAFT" | "APPROVED";
  canEdit: boolean;
  canApprove: boolean;
  canReopen: boolean;
  hasNarrative: boolean;
  narrativeEdited: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: true; warning?: string | null } | { ok: false; error: string }>) => {
    setError(null);
    setWarning(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) return setError(res.error);
      setWarning(res.warning ?? null);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-3 print:hidden">
      <div className="flex flex-wrap gap-3">
        {status === "DRAFT" && canApprove ? (
          <button
            type="button"
            disabled={pending || !hasNarrative}
            className={primary}
            onClick={() => {
              if (confirm("Approve this report? The figures and summary will be locked.")) run(() => approveReportAction(period));
            }}
          >
            Approve report
          </button>
        ) : null}
        {status === "DRAFT" && canEdit ? (
          <button
            type="button"
            disabled={pending}
            className={secondary}
            onClick={() => {
              const msg = narrativeEdited
                ? "Recalculate the figures and redraft the summary? Your edits to the summary will be replaced."
                : "Recalculate the figures and redraft the summary?";
              if (confirm(msg)) run(() => generateReportAction(period));
            }}
          >
            {pending ? "Working…" : "Regenerate"}
          </button>
        ) : null}
        {status === "APPROVED" && canReopen ? (
          <button
            type="button"
            disabled={pending}
            className={secondary}
            onClick={() => {
              if (confirm("Reopen this approved report? It goes back to draft and needs approving again.")) run(() => reopenReportAction(period));
            }}
          >
            Reopen
          </button>
        ) : null}
        <button type="button" className={secondary} onClick={() => window.print()}>
          Print or save as PDF
        </button>
      </div>
      {status === "DRAFT" && canApprove && !hasNarrative ? (
        <p className="text-sm text-ink-60">Add a summary before approving.</p>
      ) : null}
      <Message error={error} warning={warning} />
    </div>
  );
}
