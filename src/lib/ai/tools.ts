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
import { IdentifierMask, withoutLegend, type Legend } from "./masking";
import { gatewayProviderOptions, type AiPrivacy } from "./privacy";
import { DIRECTIVE_FOR_KIND, loadRollup } from "@/lib/action-plan/rollup";
import { KIND_LABEL, STATUS_LABEL, priorityBand } from "@/lib/reconcile/copy";

const STATUSES = ["ACTIVE", "INACTIVE", "SUSPENDED", "ABANDONED", "RECLAIMED"] as const;
const MATCHES = ["HIGH", "MEDIUM", "LOW", "NO_MATCH", "NOT_RUN"] as const;
const BANDS = ["High", "Medium", "Low"] as const;
const QUOTA_STATUSES = ["INACTIVE", "SUSPENDED", "ABANDONED"] as const;

export type ComplianceToolName =
  | "portfolioSummary"
  | "findWells"
  | "wellDetail"
  | "planClosure"
  | "uploadMatchIssues"
  | "searchDirectives"
  | "actionPlan";

const FINANCIALS_OFF =
  "Your organization's AI privacy settings don't share cost or liability figures with the assistant. The Well inventory and Closure planning pages show them.";
const UPLOADS_OFF =
  "Your organization's AI privacy settings don't share upload details with the assistant. The upload review page shows them.";

const round = (n: number | null, dp = 0) =>
  n === null ? null : Math.round(n * 10 ** dp) / 10 ** dp;

const normLicence = (s: string) => {
  const digits = s.replace(/\D/g, "");
  return digits.length > 0 && digits.length <= 7 ? digits.padStart(7, "0") : null;
};
const normUwi = (s: string) => s.toUpperCase().replace(/[^0-9A-Z]/g, "");

export function activeComplianceTools(p: AiPrivacy): ComplianceToolName[] {
  return [
    "portfolioSummary",
    "findWells",
    "wellDetail",
    ...(p.shareFinancials ? (["planClosure"] as const) : []),
    ...(p.shareUploads ? (["uploadMatchIssues"] as const) : []),
    "searchDirectives",
    "actionPlan",
  ];
}

// Every tool closes over the session's tenant id and privacy settings; the
// model supplies neither. Tools that return identifiers attach a `legend`
// (code -> real identifier) for the user's screen; toModelOutput strips it.
export function createComplianceTools({
  tenantId,
  privacy,
  mask,
}: {
  tenantId: string;
  privacy: AiPrivacy;
  mask: IdentifierMask;
}) {
  const money = privacy.shareFinancials;
  const providerOptions = gatewayProviderOptions(privacy);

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

  const compact = (w: WellAnalysis, legend: Legend) => ({
    ...mask.well(w, legend),
    status: w.status,
    inactiveYears: round(w.inactiveYears, 1),
    priority: w.priority,
    priorityBand: w.priorityBand,
    aerMatch: w.match,
    ...(money
      ? {
          operatorEstimateDollars: round(w.operatorDollars),
          aerDerivedDollars: round(w.derivedDollars),
          aerDerivedIsDemo: w.derivedIsDemo,
          aerOfficialDollars: round(w.aerOfficialDollars),
          planningCostDollars: round(w.planningCostDollars),
          gapDollars: round(w.gapDollars),
        }
      : {}),
    nextStep: w.requirement.label,
  });

  return {
    portfolioSummary: tool({
      description: money
        ? "Totals for the signed-in operator's whole well inventory: counts by status, AER match state and priority band, liability totals for each figure, and the Directive 088 closure quota facts. Use first for any portfolio-level question."
        : "Counts for the signed-in operator's whole well inventory by status, AER match state and priority band, plus the Directive 088 closure quota facts. Dollar figures are not shared. Use first for any portfolio-level question.",
      inputSchema: z.object({}),
      execute: async () => {
        const rows = await wells();
        const countBy = (key: (w: WellAnalysis) => string) =>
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
          ...(money
            ? { totals: summarise(rows), anyAerDerivedIsDemo: rows.some((w) => w.derivedIsDemo) }
            : { financials: FINANCIALS_OFF }),
          closureQuota: CLOSURE_QUOTA_FACTS,
        };
      },
    }),

    findWells: tool({
      description: money
        ? "Filter and rank the operator's wells. Returns at most `limit` wells plus the total that matched. Liability figures are dollars."
        : "Filter and rank the operator's wells by status, AER match, priority and inactivity. Returns at most `limit` wells plus the total that matched. Cost figures and cost-based sorting are not available.",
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
        const costQuery = q.sortBy === "planningCost" || q.sortBy === "gap" || q.underEstimatedOnly;
        const sortBy = !money && (q.sortBy === "planningCost" || q.sortBy === "gap") ? "priority" : q.sortBy;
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
          .filter((w) => !money || !q.underEstimatedOnly || w.underEstimated)
          .sort((a, b) => key[sortBy](b) - key[sortBy](a));
        const legend: Legend = {};
        return {
          totalMatching: matched.length,
          wells: matched.slice(0, q.limit).map((w) => compact(w, legend)),
          ...(!money && costQuery ? { note: FINANCIALS_OFF } : {}),
          legend,
        };
      },
      toModelOutput: ({ output }) => withoutLegend(output),
    }),

    wellDetail: tool({
      description: mask.enabled
        ? "Full detail for one of the operator's wells by its code (e.g. W-7K2Q9A), licence number or UWI, including what it needs next and its public AER ST37 status."
        : "Full detail for one of the operator's wells by licence number or UWI, including what it needs next and the public AER ST37 record for it.",
      inputSchema: z.object({ identifier: z.string().min(1).max(40) }),
      execute: async ({ identifier }) => {
        const rows = await wells();
        const legend: Legend = {};
        const byToken = mask.wellIdForToken(identifier);
        const uwi = normUwi(identifier);
        const licence = normLicence(identifier);
        const w = byToken
          ? rows.find((r) => r.id === byToken)
          : (rows.find((r) => r.uwi && normUwi(r.uwi) === uwi) ??
            (licence ? rows.find((r) => r.licenceNumber === licence) : undefined));
        if (!w) return { found: false as const, identifier: mask.scrub(identifier), legend };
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
        const aerRecord =
          aer && mask.enabled ? { status: aer.status, fluid: aer.fluid, release: aer.release } : aer;
        return {
          found: true as const,
          well: compact(w, legend),
          requirement: w.requirement,
          reconciliation: {
            reason: w.reconReason,
            suggestion: w.suggestion ? mask.scrub(w.suggestion, legend) : null,
            reviewedAt: w.reviewedAt,
          },
          aerRecord,
          legend,
        };
      },
      toModelOutput: ({ output }) => withoutLegend(output),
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
        if (!money) return { available: false as const, note: FINANCIALS_OFF, legend: {} as Legend };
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
        const legend: Legend = {};
        return {
          available: true as const,
          budgetDollars,
          plannedSpendDollars: round(budgetDollars - remaining),
          unspentDollars: round(remaining),
          wellCount: selected.length,
          wells: selected.slice(0, 50).map((w) => compact(w, legend)),
          omittedFromListing: Math.max(0, selected.length - 50),
          candidatesWithoutCost: noCost,
          usesDemoFigures: selected.some((w) => w.derivedIsDemo),
          closureQuota: CLOSURE_QUOTA_FACTS,
          legend,
        };
      },
      toModelOutput: ({ output }) => withoutLegend(output),
    }),

    uploadMatchIssues: tool({
      description:
        "Wells from the operator's recent uploads that did not match the AER well list cleanly (LOW or NO_MATCH), with the reason for each. Use when asked why wells did not match AER.",
      inputSchema: z.object({ limit: z.number().int().min(1).max(50).default(20) }),
      execute: async ({ limit }) => {
        if (!privacy.shareUploads) return { available: false as const, note: UPLOADS_OFF, legend: {} as Legend };
        const rows = await db.uploadRow.findMany({
          where: { tenantId, match: { in: ["LOW", "NO_MATCH"] }, upload: { committedAt: null } },
          orderBy: [{ uploadId: "desc" }, { rowNumber: "asc" }],
          take: limit,
          select: {
            id: true,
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
        const legend: Legend = {};
        const scrubJson = (v: unknown) =>
          v === null || v === undefined ? v : JSON.parse(mask.scrub(JSON.stringify(v), legend));
        return {
          available: true as const,
          count: rows.length,
          rows: rows.map((r) =>
            mask.enabled
              ? {
                  ...mask.uploadRow(r.id, r.licenceNumber, r.uwi, legend),
                  rowNumber: r.rowNumber,
                  match: r.match,
                  matchReason: r.matchReason ? mask.scrub(r.matchReason, legend) : null,
                  aerCandidateCount: Array.isArray(r.candidates) ? r.candidates.length : 0,
                  errors: scrubJson(r.errors),
                  uploadedAt: r.upload.uploadedAt,
                }
              : {
                  rowNumber: r.rowNumber,
                  licenceNumber: r.licenceNumber,
                  uwi: r.uwi,
                  match: r.match,
                  matchReason: r.matchReason,
                  aerUwi: r.aerUwi,
                  candidates: r.candidates,
                  errors: r.errors,
                  upload: r.upload,
                },
          ),
          legend,
        };
      },
      toModelOutput: ({ output }) => withoutLegend(output),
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
          searchDirectivePassages(mask.scrub(query), { code: directive, providerOptions }),
          listDirectives(),
        ]);
        return {
          available: true as const,
          loadedDirectives: loaded.map((d) => d.code),
          passages,
        };
      },
    }),

    actionPlan: tool({
      description:
        "The operator's open AER reconciliation action plan: deficiencies ranked by priority with owner, due date, 30/60/90-day schedule bucket and the directive each type usually falls under. Use for questions about deficiencies, what to fix first, overdue or unassigned work.",
      inputSchema: z.object({
        bucket: z.enum(["overdue", "d30", "d60", "d90", "later"]).optional(),
        unassignedOnly: z.boolean().default(false),
        limit: z.number().int().min(1).max(40).default(15),
      }),
      execute: async ({ bucket, unassignedOnly, limit }) => {
        const r = await loadRollup(tenantId);
        const rows = await wells();
        const byLicence = new Map(rows.map((w) => [w.licenceNumber, w]));
        const legend: Legend = {};
        const picked = r.rows
          .filter((i) => (!bucket || i.bucket === bucket) && (!unassignedOnly || !i.ownerEmail))
          .slice(0, limit)
          .map((i) => {
            const w = i.licenceNumber ? byLicence.get(i.licenceNumber) : undefined;
            const ident = w
              ? mask.well(w, legend)
              : mask.enabled
                ? { well: "[UWI hidden]" }
                : { licenceNumber: i.licenceNumber, aerUwi: i.aerUwi };
            return {
              ...ident,
              deficiency: KIND_LABEL[i.kind],
              directive: DIRECTIVE_FOR_KIND[i.kind].code,
              directiveTopic: DIRECTIVE_FOR_KIND[i.kind].topic,
              title: mask.scrub(i.title, legend),
              priorityBand: priorityBand(i.priority),
              status: STATUS_LABEL[i.status as keyof typeof STATUS_LABEL],
              owner: i.ownerEmail ? (mask.enabled ? "assigned" : i.ownerEmail) : null,
              dueDate: i.dueDate ? i.dueDate.toISOString().slice(0, 10) : null,
              schedule: i.bucket,
              ...(money ? { planningCostDollars: round(i.exposureDollars), planningCostIsDemo: i.exposureIsDemo } : {}),
            };
          });
        return {
          today: r.today,
          openCount: r.rows.length,
          byPriority: r.bands,
          schedule: r.buckets.map((b) => ({
            bucket: b.key,
            label: b.label,
            count: b.count,
            unassigned: b.unassigned,
            ...(money ? { planningCostDollars: round(b.exposureDollars) } : {}),
          })),
          note: "Directive references show where each deficiency type usually falls; confirm with a qualified professional before filing.",
          items: picked,
          legend,
        };
      },
      toModelOutput: ({ output }) => withoutLegend(output),
    }),
  };
}
