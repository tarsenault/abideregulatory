"use client";

import { useActionState } from "react";
import { runReconciliation, type ReconRunState } from "@/app/(app)/inventory/actions";

export function RunReconciliationButton({ hasRun }: { hasRun: boolean }) {
  const [state, action, pending] = useActionState<ReconRunState>(runReconciliation, { status: "idle" });
  return (
    <form action={action} className="flex flex-col items-start gap-2 md:items-end">
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="inline-flex items-center rounded-full bg-ink px-4 py-2 text-sm text-paper-soft transition-colors hover:bg-ink-soft disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Reconciling against AER…" : hasRun ? "Run reconciliation again" : "Run reconciliation"}
      </button>
      <p role="status" aria-live="polite" className={`max-w-sm text-sm md:text-right ${state.status === "error" ? "text-flag" : "text-ink-60"}`}>
        {state.message ?? ""}
      </p>
    </form>
  );
}
