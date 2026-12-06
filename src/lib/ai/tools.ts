import "server-only";
import { tool } from "ai";
import { z } from "zod";
import { db } from "@/lib/db";
import {
  analyseWells,
  summarise,
  CLOSURE_QUOTA_FACTS,
  type WellAnalysis,
} from "@/lib/liability";
import { directiveCorpusSize, listDirectives, searchDirectivePassages } from "./directives";

const STATUSES = ["ACTIVE", "INACTIVE", "SUSPENDED", "ABANDONED", "RECLAIMED"] as const;
const MATCHES = ["HIGH", "MEDIUM", "LOW", "NO_MATCH", "NOT_RUN"] as const;
const BANDS = ["High", "Medium", "Low"] as const;
const QUOTA_STATUSES = ["INACTIVE", "SUSPENDED", "ABANDONED"] as const;

const round = (n: number | null, dp = 0) =>
  n === null ? null : Math.round(n * 10 ** dp) / 10 ** dp;

function compact(w: WellAnalysis) {
  return {
    licence: w.licenceNumber,
    uwi: w.uwi,
    status: w.status,
    inactiveYears: round(w.inactiveYears, 1),
    priority: w.priority,
    priorityBand: w.priorityBand,
    aerMatch: w.match,
    operatorEstimateDollars: round(w.operatorDollars),
    aerDerivedDollars: round(w.derivedDollars),
    aerDerivedIsDemo: w.derivedIsDemo,
    aerOfficialDollars: round(w.aerOfficialDollars),
    planningCostDollars: round(w.planningCostDollars),
    gapDollars: round(w.gapDollars),
    nextStep: w.requirement.label,
  };
}

const normLicence = (s: string) => {
  const digits = s.replace(/\D/g, "");
  return digits.length > 0 && digits.length <= 7 ? digits.padStart(7, "0") : null;
};
const normUwi = (s: string) => s.toUpperCase().replace(/[^0-9A-Z]/g, "");

// Every tool closes over the session's tenant id. The model never supplies it.
export function createComplianceTools(tenantId: string) {
  let cached: Promise<WellAnalysis[]> | null = null;
  const wells = () =>
    (cached ??= db.well
      .findMany({
        where: { tenantId },
        select: {
          id: true,
          licenceNumber: true,
          uwi: true,
          status: true,
          inactiveSince: true,
          aerOfficialLiabilityCents: true,
          aerDerivedLiabilityCents: true,
          operatorAssumptionCents: true,
          matchConfidence: true,
          aerMatchedAt: true,
          rawPayload: true,
        },
      })
      .then((rows) => analyseWells(rows)));

  return {
    portfolioSummary: tool({
      description:
        "Totals for the signed-in operator's whole well inventory: counts by status, AER match state and priority band, liability totals for each figure, and the Directive 088 closure quota facts. Use first for any portfolio-level question.",
      inputSchema: z.object({}),
      execute: async () => {
        const rows = await wells();
        const countBy = <K extends string>(key: (w: WellAnalysis) => K) =>
          rows.reduce<Record<string, number>>((acc, w) => {
            const k = key(w);
            acc[k] = (acc[k] ?? 0) + 1;
            return acc;
          }, {});
        return {
          wellCount: rows.length,
          byStatus: countBy((w) => w.status),
          byAerMatch: countBy((w) => w.match),
          byPriorityBand: countBy((w) => w.priorityBand),
          totals: summarise(rows),
          anyAerDerivedIsDemo: rows.some((w) => w.derivedIsDemo),
          closureQuota: CLOSURE_QUOTA_FACTS,
        };
      },
    }),

    findWells: tool({
      description:
        "Filter and rank the operator's wells. Returns at most `limit` wells plus the total that matched. Liability figures are dollars.",
      inputSchema: z.object({
        statuses: z.array(z.enum(STATUSES)).optional(),
        aerMatch: z.array(z.enum(MATCHES)).optional(),
        priorityBands: z.array(z.enum(BANDS)).optional(),
        minInactiveYears: z.number().min(0).max(100).optional(),
        underEstimatedOnly: z
          .boolean()
          .optional()
          .describe("Only wells where the AER-derived figure exceeds the operator's estimate."),
        sortBy: z.enum(["priority", "inactiveYears", "planningCost", "gap"]).default("priority"),
        limit: z.number().int().min(1).max(50).default(20),
      }),
      execute: async (q) => {
        const key: Record<typeof q.sortBy, (w: WellAnalysis) => number> = {
          priority: (w) => w.priority,
          inactiveYears: (w) => w.inactiveYears ?? -1,
          planningCost: (w) => w.planningCostDollars ?? -1,
          gap: (w) => w.gapDollars ?? -Infinity,
        };
        const matched = (await wells())
          .filter((w) => !q.statuses?.length || (q.statuses as readonly string[]).includes(w.status))
          .filter((w) => !q.aerMatch?.length || (q.aerMatch as readonly string[]).includes(w.match))
          .filter((w) => !q.priorityBands?.length || q.priorityBands.includes(w.priorityBand))
          .filter((w) => q.minInactiveYears === undefined || (w.inactiveYears ?? -1) >= q.minInactiveYears)
          .filter((w) => !q.underEstimatedOnly || w.underEstimated)
          .sort((a, b) => key[q.sortBy](b) - key[q.sortBy](a));
        return { totalMatching: matched.length, wells: matched.slice(0, q.limit).map(compact) };
      },
    }),

    wellDetail: tool({
      description:
        "Full detail for one of the operator's wells by licence number or UWI, including what it needs next and the public AER ST37 record for it.",
      inputSchema: z.object({ identifier: z.string().min(1).max(40) }),
      execute: async ({ identifier }) => {
        const rows = await wells();
        const uwi = normUwi(identifier);
        const licence = normLicence(identifier);
        const w =
          rows.find((r) => r.uwi && normUwi(r.uwi) === uwi) ??
          (licence ? rows.find((r) => r.licenceNumber === licence) : undefined);
        if (!w) return { found: false as const, identifier };
        const aer = await db.aerWell.findFirst({
          where: w.uwi ? { uwi: normUwi(w.uwi) } : { licenceNumber: w.licenceNumber },
          select: {
            uwi: true,
            licenceNumber: true,
            licenseeName: true,
            wellName: true,
            status: true,
            fluid: true,
            release: true,
          },
        });
        return {
          found: true as const,
          well: compact(w),
          requirement: w.requirement,
          reconciliation: {
            reason: w.reconReason,
            suggestion: w.suggestion,
            reviewedAt: w.reviewedAt,
          },
          aerRecord: aer,
        };
      },
    }),

    planClosure: tool({
      description:
        "Draft a closure program within a budget: picks the highest-priority wells whose planning cost fits, in priority order. Abandonment and reclamation spend counts toward the Directive 088 quota; suspension does not.",
      inputSchema: z.object({
        budgetDollars: z.number().positive().max(1_000_000_000),
        statuses: z.array(z.enum(QUOTA_STATUSES)).optional(),
        minPriority: z.number().int().min(0).max(100).optional(),
      }),
      execute: async ({ budgetDollars, statuses, minPriority }) => {
        const allowed: readonly string[] = statuses?.length ? statuses : QUOTA_STATUSES;
        const candidates = (await wells())
          .filter((w) => allowed.includes(w.status))
          .filter((w) => minPriority === undefined || w.priority >= minPriority)
          .sort((a, b) => b.priority - a.priority);
        let remaining = budgetDollars;
        const selected: WellAnalysis[] = [];
        let noCost = 0;
        for (const w of candidates) {
          if (w.planningCostDollars === null) {
            noCost++;
            continue;
          }
          if (w.planningCostDollars <= remaining) {
            selected.push(w);
            remaining -= w.planningCostDollars;
          }
        }
        const spent = budgetDollars - remaining;
        return {
          budgetDollars,
          plannedSpendDollars: round(spent),
          unspentDollars: round(remaining),
          wellCount: selected.length,
          wells: selected.slice(0, 50).map(compact),
          omittedFromListing: Math.max(0, selected.length - 50),
          candidatesWithoutCost: noCost,
          usesDemoFigures: selected.some((w) => w.derivedIsDemo),
          closureQuota: CLOSURE_QUOTA_FACTS,
        };
      },
    }),

    uploadMatchIssues: tool({
      description:
        "Wells from the operator's recent uploads that did not match the AER well list cleanly (LOW or NO_MATCH), with the reason for each. Use when asked why wells did not match AER.",
      inputSchema: z.object({ limit: z.number().int().min(1).max(50).default(20) }),
      execute: async ({ limit }) => {
        const rows = await db.uploadRow.findMany({
          where: { tenantId, match: { in: ["LOW", "NO_MATCH"] }, upload: { committedAt: null } },
          orderBy: [{ uploadId: "desc" }, { rowNumber: "asc" }],
          take: limit,
          select: {
            rowNumber: true,
            licenceNumber: true,
            uwi: true,
            match: true,
            matchReason: true,
            aerUwi: true,
            candidates: true,
            errors: true,
            upload: { select: { filename: true, uploadedAt: true } },
          },
        });
        return { count: rows.length, rows };
      },
    }),

    searchDirectives: tool({
      description:
        "Search the AER directive text for passages relevant to a question. Always use for any regulatory requirement, and cite the directive, section and page from the results.",
      inputSchema: z.object({
        query: z.string().min(3).max(500),
        directive: z
          .string()
          .regex(/^[A-Z]-\d{3}$/)
          .optional()
          .describe("Restrict to one directive, e.g. D-013."),
      }),
      execute: async ({ query, directive }) => {
        if ((await directiveCorpusSize()) === 0) {
          return { available: false as const, note: "No AER directives have been loaded yet." };
        }
        const [passages, loaded] = await Promise.all([
          searchDirectivePassages(query, { code: directive }),
          listDirectives(),
        ]);
        return {
          available: true as const,
          loadedDirectives: loaded.map((d) => d.code),
          passages,
        };
      },
    }),
  };
}
