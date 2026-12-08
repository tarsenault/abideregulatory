import type { ReactNode } from "react";
import { ROLES, ROLE_HINTS, ROLE_LABELS } from "@/lib/admin/roles";

export const inputClass =
  "w-full rounded-md border border-ink/20 bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-45 focus:border-ink/50 focus:outline-none disabled:opacity-60";

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-sm leading-relaxed text-ink-60">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function RoleSelect({ id, name = "role", defaultValue = "OPERATOR", label }: { id: string; name?: string; defaultValue?: string; label?: string }) {
  return (
    <select id={id} name={name} defaultValue={defaultValue} aria-label={label} className={inputClass}>
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {ROLE_LABELS[r]} · {ROLE_HINTS[r]}
        </option>
      ))}
    </select>
  );
}

export function FormMessage({ status, message }: { status: string; message?: string }) {
  return (
    <p role="status" aria-live="polite" className={`text-sm leading-relaxed ${status === "error" ? "text-flag" : "text-ink-60"}`}>
      {message ?? ""}
    </p>
  );
}

export const primaryButton =
  "inline-flex items-center justify-center rounded-full bg-ink px-5 py-2.5 text-sm text-paper-soft transition-colors hover:bg-ink-soft disabled:cursor-wait disabled:opacity-60";
export const secondaryButton =
  "inline-flex items-center justify-center rounded-full border border-ink/20 bg-paper-soft px-4 py-2 text-sm text-ink transition-colors hover:border-ink/40 disabled:cursor-wait disabled:opacity-60";
