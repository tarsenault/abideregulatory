"use client";

import { useActionState } from "react";
import { updateLicenseeCode, type LicenseeFormState } from "@/app/(app)/settings/actions";

export function LicenseeCodeForm({ code, canEdit }: { code: string | null; canEdit: boolean }) {
  const [state, action, pending] = useActionState<LicenseeFormState, FormData>(updateLicenseeCode, { status: "idle" });
  return (
    <form action={action} className="flex flex-col gap-3 border-t border-ink/10 pt-8">
      <label htmlFor="licensee-code" className="eyebrow">
        AER licensee (BA) code
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <input
          id="licensee-code"
          name="code"
          defaultValue={code ?? ""}
          maxLength={5}
          autoComplete="off"
          spellCheck={false}
          disabled={!canEdit || pending}
          placeholder="A1B2"
          className="w-32 rounded-md border border-ink/20 bg-paper px-3 py-2 font-mono text-sm uppercase text-ink focus:border-ink/50 focus:outline-none disabled:opacity-60"
        />
        {canEdit ? (
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center rounded-full bg-ink px-4 py-2 text-sm text-paper-soft transition-colors hover:bg-ink-soft disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? "Checking AER…" : "Save"}
          </button>
        ) : (
          <span className="text-sm text-ink-60">Only an owner or compliance user can change this.</span>
        )}
      </div>
      <p role="status" aria-live="polite" className={`text-sm ${state.status === "error" ? "text-flag" : "text-ink-60"}`}>
        {state.message ?? ""}
      </p>
    </form>
  );
}
