"use client";

import { useActionState } from "react";
import { updateAiAddon, type FormState } from "@/app/admin/actions";
import { FormMessage, inputClass, secondaryButton } from "./fields";

export function AiAddonForm({ tenantId, enabled, limit, usedThisMonth }: { tenantId: string; enabled: boolean; limit: number; usedThisMonth: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateAiAddon, { status: "idle" });

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="tenantId" value={tenantId} />
      <fieldset disabled={pending} className="flex flex-col gap-5">
        <legend className="sr-only">Ask Abide add-on</legend>
        <label className="flex cursor-pointer items-start gap-4">
          <input type="checkbox" name="enabled" defaultChecked={enabled} className="mt-1 size-4 shrink-0 accent-ink" />
          <span className="flex flex-col gap-1">
            <span className="text-base font-medium text-ink">Ask Abide is on</span>
            <span className="text-sm leading-relaxed text-ink-60">
              {usedThisMonth.toLocaleString("en-CA")} tokens used this month.
            </span>
          </span>
        </label>
        <div className="flex flex-col gap-2">
          <label htmlFor="ai-limit" className="text-sm font-medium text-ink">
            Monthly token limit
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <input
              id="ai-limit"
              name="limit"
              type="number"
              min={0}
              step={100000}
              required
              defaultValue={limit}
              className={`${inputClass} w-48 font-mono`}
            />
            <button type="submit" className={secondaryButton}>
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </fieldset>
      <FormMessage status={state.status} message={state.message} />
    </form>
  );
}
