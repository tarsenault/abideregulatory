"use client";

import { useActionState } from "react";
import { updateActionItem, type ActionFormState } from "@/app/(app)/inventory/action-plan/actions";

const STATUSES = [
  ["OPEN", "Open"],
  ["IN_PROGRESS", "In progress"],
  ["DONE", "Done"],
  ["DISMISSED", "Dismissed"],
] as const;

const field = "rounded-md border border-ink/20 bg-paper px-3 py-2 text-sm text-ink focus:border-ink/50 focus:outline-none disabled:opacity-60";

export function ActionItemForm({
  id,
  values,
  members,
  canEdit,
}: {
  id: string;
  values: { status: string; ownerEmail: string; dueDate: string; note: string };
  members: string[];
  canEdit: boolean;
}) {
  const [state, action, pending] = useActionState<ActionFormState, FormData>(updateActionItem.bind(null, id), { status: "idle" });
  const owners = values.ownerEmail && !members.includes(values.ownerEmail) ? [values.ownerEmail, ...members] : members;
  return (
    <form action={action} className="flex flex-col gap-3">
      <fieldset disabled={!canEdit || pending} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <legend className="sr-only">Assign and track</legend>
        <label className="flex flex-col gap-1 text-xs text-ink-60">
          Owner
          <select name="ownerEmail" defaultValue={values.ownerEmail} className={field}>
            <option value="">Unassigned</option>
            {owners.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-60">
          Due
          <input type="date" name="dueDate" defaultValue={values.dueDate} className={field} />
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-60">
          Status
          <select name="status" defaultValue={values.status} className={field}>
            {STATUSES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-60 sm:col-span-3">
          Note
          <textarea name="note" defaultValue={values.note} rows={2} maxLength={1000} className={field} />
        </label>
      </fieldset>
      {canEdit ? (
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center rounded-full border border-ink/20 bg-paper-soft px-4 py-1.5 text-sm text-ink transition-colors hover:border-ink/40 disabled:cursor-wait disabled:opacity-60"
          >
            {pending ? "Saving…" : "Save"}
          </button>
          <p role="status" aria-live="polite" className={`text-sm ${state.status === "error" ? "text-flag" : "text-ink-60"}`}>
            {state.message ?? ""}
          </p>
        </div>
      ) : null}
    </form>
  );
}
