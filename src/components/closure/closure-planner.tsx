"use client";

import { useMemo, useState } from "react";

export type PlannerWell = {
  id: string;
  licenceNumber: string;
  uwi: string | null;
  status: string;
  inactiveLabel: string | null;
  operatorDollars: number | null;
  derivedDollars: number | null;
  derivedIsDemo: boolean;
  planningCostDollars: number | null;
  priority: number;
  priorityBand: string;
  requirementLabel: string;
};

const money = (n: number) => `$${Math.round(n).toLocaleString("en-CA")}`;

export function ClosurePlanner({ wells, defaultBudget }: { wells: PlannerWell[]; defaultBudget: number }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [budgetText, setBudgetText] = useState(String(defaultBudget));
  const budget = Math.min(1e11, Math.max(0, Number(budgetText.replace(/[^0-9.]/g, "")) || 0));

  const totals = useMemo(() => {
    let operator = 0;
    let derived = 0;
    let cost = 0;
    let demo = false;
    for (const w of wells) {
      if (!selected.has(w.id)) continue;
      operator += w.operatorDollars ?? 0;
      derived += w.derivedDollars ?? 0;
      cost += w.planningCostDollars ?? 0;
      demo ||= w.derivedIsDemo;
    }
    return { operator, derived, cost, demo };
  }, [wells, selected]);

  const remaining = budget - totals.cost;
  const over = remaining < 0;
  const pctOfBudget = budget ? Math.min(100, (totals.cost / budget) * 100) : 0;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function fillByPriority() {
    const next = new Set<string>();
    let spent = 0;
    for (const w of wells) {
      const c = w.planningCostDollars ?? 0;
      if (spent + c <= budget) {
        next.add(w.id);
        spent += c;
      }
    }
    setSelected(next);
  }

  const query = new URLSearchParams({ ids: [...selected].join(","), budget: String(budget) }).toString();
  const none = selected.size === 0;

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1 overflow-x-auto rounded-md border border-ink/10 bg-paper-soft">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 p-4">
          <p className="text-sm text-ink-60">
            {wells.length} closure candidates, highest priority first
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={fillByPriority}
              className="rounded-full border border-ink/20 px-3 py-1.5 text-sm text-ink hover:border-ink/40"
            >
              Fill budget by priority
            </button>
            <button
              type="button"
              onClick={() => setSelected(new Set())}
              disabled={none}
              className="rounded-full px-3 py-1.5 text-sm text-ink-60 hover:text-ink disabled:opacity-40"
            >
              Clear
            </button>
          </div>
        </div>
        <table className="min-w-full text-sm">
          <caption className="sr-only">Select wells to include in the closure plan</caption>
          <thead>
            <tr className="border-b border-ink/10 bg-paper-deep text-left font-mono text-[11px] tracking-[0.02em] text-ink-60">
              <th className="px-4 py-3" scope="col">
                <span className="sr-only">Include</span>
              </th>
              <th className="px-4 py-3" scope="col">Licence</th>
              <th className="px-4 py-3" scope="col">Status</th>
              <th className="px-4 py-3" scope="col">Inactive for</th>
              <th className="px-4 py-3 text-right" scope="col">Operator est.</th>
              <th className="px-4 py-3 text-right" scope="col">AER derived</th>
              <th className="px-4 py-3" scope="col">Priority</th>
              <th className="px-4 py-3" scope="col">AER requires</th>
            </tr>
          </thead>
          <tbody>
            {wells.map((w) => {
              const on = selected.has(w.id);
              return (
                <tr key={w.id} className={`border-b border-ink/5 last:border-0 ${on ? "bg-moss-tint/60" : ""}`}>
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => toggle(w.id)}
                      aria-label={`Include licence ${w.licenceNumber}`}
                      className="h-4 w-4 accent-[#3F5A2A]"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs text-ink">{w.licenceNumber}</div>
                    <div className="font-mono text-[11px] text-ink-60">{w.uwi ?? "—"}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-ink-60">{w.status.toLowerCase()}</td>
                  <td className="px-4 py-3 font-mono text-xs text-ink">{w.inactiveLabel ?? "—"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {w.operatorDollars !== null ? money(w.operatorDollars) : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {w.derivedDollars !== null ? money(w.derivedDollars) : "—"}
                    {w.derivedIsDemo ? <span className="ml-1 font-mono text-[10px] text-ink-45">demo</span> : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-ink">
                    {w.priority} · {w.priorityBand.toLowerCase()}
                  </td>
                  <td className="px-4 py-3 text-xs text-ink-60">{w.requirementLabel}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <aside
        aria-label="Plan summary"
        className="flex w-full flex-col gap-5 rounded-md border border-ink/10 bg-paper-soft p-6 lg:sticky lg:top-6 lg:w-96"
      >
        <label className="flex flex-col gap-2">
          <span className="eyebrow">Closure budget</span>
          <span className="flex items-center rounded-md border border-ink/20 bg-paper px-3 focus-within:border-ink">
            <span className="text-ink-60">$</span>
            <input
              inputMode="numeric"
              value={budgetText}
              onChange={(e) => setBudgetText(e.target.value)}
              className="w-full bg-transparent px-2 py-2 text-lg tabular-nums outline-none"
            />
          </span>
        </label>

        <dl className="flex flex-col gap-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-ink-60">Wells selected</dt>
            <dd className="tabular-nums text-ink">{selected.size}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-60">Operator-estimated liability removed</dt>
            <dd className="tabular-nums text-ink">{money(totals.operator)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-ink-60">AER-derived liability removed{totals.demo ? " (demo)" : ""}</dt>
            <dd className="tabular-nums text-ink">{money(totals.derived)}</dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-ink/10 pt-3">
            <dt className="text-ink">Planning cost</dt>
            <dd className="tabular-nums text-ink">{money(totals.cost)}</dd>
          </div>
        </dl>

        <div className="flex flex-col gap-2">
          <div
            className="h-2 overflow-hidden rounded-full bg-paper-deep"
            role="progressbar"
            aria-label="Share of budget used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pctOfBudget)}
          >
            <div className={`h-full ${over ? "bg-flag" : "bg-moss"}`} style={{ width: `${over ? 100 : pctOfBudget}%` }} />
          </div>
          <p className={`text-sm ${over ? "text-flag" : "text-ink-60"}`}>
            {over ? `${money(-remaining)} over budget` : `${money(remaining)} of budget left`}
          </p>
        </div>

        <p className="text-xs leading-relaxed text-ink-60">
          Planning cost uses the larger of your estimate and the AER-derived figure for each well, so the plan
          isn&apos;t built on numbers that run low.
        </p>

        <div className="flex flex-col gap-2 border-t border-ink/10 pt-5">
          <span className="eyebrow">Export summary</span>
          <p className="text-xs leading-relaxed text-ink-60">For your board, a lender or the AER.</p>
          <div className="flex gap-2">
            <a
              href={none ? undefined : `/api/closure-export?format=pdf&${query}`}
              aria-disabled={none}
              className={`rounded-full bg-ink px-4 py-2 text-sm text-paper-soft ${none ? "pointer-events-none opacity-40" : "hover:bg-ink-soft"}`}
            >
              Download PDF
            </a>
            <a
              href={none ? undefined : `/api/closure-export?format=csv&${query}`}
              aria-disabled={none}
              className={`rounded-full border border-ink/20 px-4 py-2 text-sm text-ink ${none ? "pointer-events-none opacity-40" : "hover:border-ink/40"}`}
            >
              Download CSV
            </a>
          </div>
          {none ? <p className="text-xs text-ink-45">Select at least one well to export.</p> : null}
        </div>
      </aside>
    </div>
  );
}
