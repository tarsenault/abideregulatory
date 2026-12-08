import Link from "next/link";
import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { PageHeader, MetaChip } from "@/components/page-chrome";
import { RemoveSpendForm, SpendForm } from "@/components/closure/spend-form";
import { SPEND_CATEGORIES, categoryLabel, centsToDollars, fmtMoney, spendYears } from "@/lib/closure-spend/categories";
import { loadYearSpend, reportDueLabel } from "@/lib/closure-spend/summary";
import { addSpend, deleteSpend } from "./actions";

const EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);
const money = (c: bigint) => fmtMoney(centsToDollars(c));
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");

export default async function ClosureSpendPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const ctx = await getTenantContext();
  const years = spendYears();
  const requested = Number((await searchParams).year);
  const year = years.includes(requested) ? requested : (years[0] ?? new Date().getUTCFullYear());

  const [summary, wellOptions] = await Promise.all([
    loadYearSpend(ctx.tenantId, year),
    db.well.findMany({
      where: { tenantId: ctx.tenantId },
      orderBy: { licenceNumber: "asc" },
      select: { id: true, licenceNumber: true, uwi: true, status: true },
      take: 2000,
    }),
  ]);
  const canEdit = EDIT_ROLES.has(ctx.role);
  const hasSpend = summary.entries.length > 0;

  return (
    <div>
      <PageHeader
        eyebrow="Closure planning · Directive 088"
        title={`Closure spend for ${year}`}
        italicTail="— ready to enter in OneStop."
        lede={`Record what was actually spent on each well, by type of closure work. Abide totals it in the categories the AER asks for. Spend for ${year} is reported in OneStop by ${reportDueLabel(year)}.`}
        meta={
          <>
            <MetaChip>
              <Link href="/closure" className="underline underline-offset-4 hover:text-ink">
                Back to closure planning
              </Link>
            </MetaChip>
            {hasSpend ? (
              <>
                <MetaChip>
                  <a href={`/api/closure-spend-export?year=${year}&format=pdf`} className="underline underline-offset-4 hover:text-ink">
                    Summary (PDF)
                  </a>
                </MetaChip>
                <MetaChip>
                  <a href={`/api/closure-spend-export?year=${year}&format=csv`} className="underline underline-offset-4 hover:text-ink">
                    Summary (CSV)
                  </a>
                </MetaChip>
              </>
            ) : null}
          </>
        }
      />

      <nav aria-label="Spend year" className="mt-8 flex flex-wrap gap-2">
        {years.map((y) => (
          <Link
            key={y}
            href={`/closure/spend?year=${y}`}
            aria-current={y === year ? "page" : undefined}
            className={`rounded-full border px-4 py-1.5 font-mono text-xs ${
              y === year ? "border-ink bg-ink text-paper" : "border-ink/15 text-ink-60 hover:border-ink/40 hover:text-ink"
            }`}
          >
            {y}
          </Link>
        ))}
      </nav>

      <section aria-labelledby="spend-totals" className="mt-8">
        <h2 id="spend-totals" className="sr-only">
          {`Totals for ${year}`}
        </h2>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-ink/10 bg-ink/10 md:grid-cols-5">
          {SPEND_CATEGORIES.map((c) => (
            <div key={c.value} className="flex flex-col gap-2 bg-paper-soft p-5">
              <dt className="eyebrow">{c.label}</dt>
              <dd className="font-mono text-lg text-ink">{money(summary.totals[c.value])}</dd>
            </div>
          ))}
          <div className="col-span-2 flex flex-col gap-2 bg-paper p-5 md:col-span-1">
            <dt className="eyebrow">Total closure spend</dt>
            <dd className="font-mono text-lg text-ink">{money(summary.grand)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-ink-60">
          Figures are as recorded by your team. Abide doesn&apos;t verify them against invoices. Suspension costs don&apos;t count toward the quota and can&apos;t be recorded here.
        </p>
      </section>

      <div className="mt-12 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <section aria-labelledby="add-spend" className="flex flex-col gap-4">
          <h2 id="add-spend" className="text-[28px] font-light leading-tight tracking-[-0.015em]">
            Record spend
          </h2>
          {!canEdit ? (
            <p className="text-sm leading-relaxed text-ink-60">
              Your role can view closure spend. Ask an owner, operator or compliance lead to record or remove it.
            </p>
          ) : wellOptions.length === 0 ? (
            <p className="text-sm leading-relaxed text-ink-60">Add wells to the inventory first.</p>
          ) : (
            <SpendForm
              action={addSpend}
              years={years}
              year={year}
              wells={wellOptions.map((w) => ({
                id: w.id,
                label: `${w.licenceNumber}${w.uwi ? ` · ${w.uwi}` : ""} · ${w.status.toLowerCase()}`,
              }))}
            />
          )}
        </section>

        <section aria-labelledby="by-well" className="flex flex-col gap-4">
          <h2 id="by-well" className="text-[28px] font-light leading-tight tracking-[-0.015em]">
            By well <span className="font-mono text-base text-ink-60">({summary.wells.length})</span>
          </h2>
          {!hasSpend ? (
            <p className="rounded-md border border-dashed border-ink/15 px-4 py-6 text-sm leading-relaxed text-ink-60">
              {`No closure spend recorded for ${year} yet.`}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border border-ink/10">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-paper-soft">
                  <tr>
                    <th scope="col" className="eyebrow px-4 py-3 font-normal">
                      Licence
                    </th>
                    {SPEND_CATEGORIES.map((c) => (
                      <th key={c.value} scope="col" className="eyebrow px-4 py-3 text-right font-normal">
                        {c.label}
                      </th>
                    ))}
                    <th scope="col" className="eyebrow px-4 py-3 text-right font-normal">
                      Total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/10">
                  {summary.wells.map((w) => (
                    <tr key={w.wellId}>
                      <th scope="row" className="px-4 py-3 text-left font-mono text-xs font-normal text-ink">
                        {w.licenceNumber}
                        {w.uwi ? <span className="block text-[11px] text-ink-45">{w.uwi}</span> : null}
                      </th>
                      {SPEND_CATEGORIES.map((c) => (
                        <td key={c.value} className="px-4 py-3 text-right font-mono text-xs text-ink">
                          {w.byCategory[c.value] > 0n ? money(w.byCategory[c.value]) : "—"}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-right font-mono text-xs text-ink">{money(w.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {hasSpend ? (
        <section aria-labelledby="entries" className="mt-12 flex flex-col gap-4">
          <h2 id="entries" className="text-[28px] font-light leading-tight tracking-[-0.015em]">
            Entries <span className="font-mono text-base text-ink-60">({summary.entryCount})</span>
          </h2>
          {summary.entryCount > summary.entries.length ? (
            <p className="text-sm leading-relaxed text-ink-60">
              {`Showing the ${summary.entries.length} most recent entries. Totals above include all ${summary.entryCount}.`}
            </p>
          ) : null}
          <ul className="divide-y divide-ink/10 rounded-md border border-ink/10 bg-paper-soft">
            {summary.entries.map((e) => (
              <li key={e.id} className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="eyebrow">
                    {categoryLabel(e.category)} · Licence {e.well.licenceNumber}
                  </span>
                  <span className="font-mono text-sm text-ink">{money(e.amountCents)}</span>
                  {e.notes ? <span className="text-pretty text-sm text-ink-60">{e.notes}</span> : null}
                  <span className="font-mono text-[11px] text-ink-45">
                    {`Work ${day(e.workDate)}${e.reference ? ` · Ref ${e.reference}` : ""} · recorded ${day(e.createdAt)} by ${e.recordedByEmail}`}
                  </span>
                </div>
                {canEdit ? (
                  <RemoveSpendForm
                    action={deleteSpend.bind(null, e.id)}
                    label={`Remove ${categoryLabel(e.category)} entry for licence ${e.well.licenceNumber}`}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
