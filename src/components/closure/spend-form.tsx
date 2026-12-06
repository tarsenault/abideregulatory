"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { SubmitButton } from "@/components/submit-button";
import { SPEND_CATEGORIES } from "@/lib/closure-spend/categories";
import type { SpendFormState } from "@/app/(app)/closure/spend/actions";

type AddAction = (prev: SpendFormState, form: FormData) => Promise<SpendFormState>;
export type SpendWellOption = { id: string; label: string };

const field =
  "w-full rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm text-ink focus:border-ink/40 focus:outline-none";

export function SpendForm({
  action,
  wells,
  years,
  year,
}: {
  action: AddAction;
  wells: SpendWellOption[];
  years: number[];
  year: number;
}) {
  const [state, formAction] = useActionState(action, { error: null, ok: null });
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={formAction} className="flex flex-col gap-4 rounded-md border border-ink/10 bg-paper-soft p-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="spend-well" className="eyebrow">
          Well
        </label>
        <select id="spend-well" name="wellId" required defaultValue="" className={field}>
          <option value="" disabled>
            Choose…
          </option>
          {wells.map((w) => (
            <option key={w.id} value={w.id}>
              {w.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="spend-category" className="eyebrow">
            Closure work
          </label>
          <select id="spend-category" name="category" required defaultValue="" className={field}>
            <option value="" disabled>
              Choose…
            </option>
            {SPEND_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="spend-year" className="eyebrow">
            Spend year
          </label>
          <select id="spend-year" name="spendYear" required defaultValue={String(year)} className={field}>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="spend-amount" className="eyebrow">
            Amount (CAD)
          </label>
          <input
            id="spend-amount"
            name="amount"
            type="text"
            inputMode="decimal"
            required
            placeholder="48250.00"
            aria-describedby="spend-amount-help"
            className={`${field} font-mono`}
          />
          <p id="spend-amount-help" className="text-xs leading-relaxed text-ink-60">
            Actual cost incurred, before GST. Don&apos;t include suspension costs.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="spend-date" className="eyebrow">
            Work date <span className="normal-case text-ink-45">(optional)</span>
          </label>
          <input id="spend-date" name="workDate" type="date" className={field} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="spend-ref" className="eyebrow">
          Invoice or AFE number <span className="normal-case text-ink-45">(optional)</span>
        </label>
        <input id="spend-ref" name="reference" type="text" maxLength={80} className={field} />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="spend-notes" className="eyebrow">
          Notes <span className="normal-case text-ink-45">(optional)</span>
        </label>
        <textarea id="spend-notes" name="notes" rows={2} maxLength={500} className={field} />
      </div>

      {state.error ? (
        <p role="alert" className="rounded-md bg-flag-tint px-4 py-3 text-sm text-flag">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="text-sm text-prairie-field">
          {state.ok}
        </p>
      ) : null}
      <div>
        <SubmitButton pendingLabel="Saving…">Record spend</SubmitButton>
      </div>
    </form>
  );
}

function RemoveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={label}
      onClick={(e) => {
        if (!window.confirm("Remove this spend entry?")) e.preventDefault();
      }}
      className="font-mono text-[11px] text-ink-60 underline underline-offset-4 hover:text-flag disabled:opacity-60"
    >
      {pending ? "Removing…" : "Remove"}
    </button>
  );
}

export function RemoveSpendForm({ action, label }: { action: () => Promise<void>; label: string }) {
  return (
    <form action={action}>
      <RemoveButton label={label} />
    </form>
  );
}
