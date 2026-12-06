"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
}: {
  children: ReactNode;
  pendingLabel: string;
  variant?: "primary" | "secondary";
}) {
  const { pending } = useFormStatus();
  const tone =
    variant === "primary"
      ? "bg-ink text-paper-soft hover:bg-ink-soft"
      : "border border-ink/20 bg-paper-soft text-ink hover:border-ink/40";
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={`inline-flex items-center rounded-full px-4 py-2 text-sm transition-colors disabled:cursor-wait disabled:opacity-60 ${tone}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
