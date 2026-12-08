"use client";

import { useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { switchClient } from "@/lib/client-switcher/actions";

export type SwitcherClient = { id: string; name: string };

function SwitchButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={disabled || pending}
      className="shrink-0 rounded-full border border-ink/20 px-3 py-1.5 font-mono text-[11px] tracking-[0.02em] text-ink transition-colors hover:bg-ink/5 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {pending ? "Switching\u2026" : "Switch"}
    </button>
  );
}

export function ClientSwitcher({ clients, activeTenantId }: { clients: SwitcherClient[]; activeTenantId: string }) {
  const selectId = useId();
  const [selected, setSelected] = useState(activeTenantId);

  return (
    <form action={switchClient} className="flex flex-col gap-1.5">
      <label htmlFor={selectId} className="font-mono text-[11px] tracking-[0.02em] text-ink-60">
        Client
      </label>
      <div className="flex items-center gap-2">
        <select
          id={selectId}
          name="tenantId"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="min-w-0 flex-1 truncate rounded-full border border-ink/20 bg-paper px-3 py-1.5 text-sm leading-[1.3] text-ink"
        >
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <SwitchButton disabled={selected === activeTenantId} />
      </div>
    </form>
  );
}
