// Liability analysis shared by the inventory table, closure planner and exports.
//
// Data-integrity rule: demo reconciliation output lives ONLY in
// Well.rawPayload.recon and is always flagged `demo: true`. The real columns
// (aerOfficialLiabilityCents, aerDerivedLiabilityCents, matchConfidence,
// aerMatchedAt) are reserved for a real run against the AER Well Licence List,
// and always win over demo values when present.

export type ReconReason = "UWI_FORMAT" | "LICENCE_TYPO" | "LICENCE_TRANSFER";
export type MatchState = "HIGH" | "MEDIUM" | "LOW" | "NO_MATCH" | "NOT_RUN";

export type ReconState = {
  demo: true;
  runAt: string;
  match: "HIGH" | "MEDIUM" | "NO_MATCH";
  derivedCents: string | null;
  reason?: ReconReason;
  suggestion?: string;
  reviewedAt?: string;
  resolution?: string;
};

export type WellInput = {
  id: string;
  licenceNumber: string;
  uwi: string | null;
  status: string;
  inactiveSince: Date | null;
  aerOfficialLiabilityCents: bigint | null;
  aerDerivedLiabilityCents: bigint | null;
  operatorAssumptionCents: bigint | null;
  matchConfidence: string;
  aerMatchedAt: Date | null;
  rawPayload: unknown;
};

export type PriorityBand = "High" | "Medium" | "Low";

export type WellAnalysis = {
  id: string;
  licenceNumber: string;
  uwi: string | null;
  status: string;
  inactiveYears: number | null;
  operatorDollars: number | null;
  aerOfficialDollars: number | null;
  derivedDollars: number | null;
  derivedIsDemo: boolean;
  gapDollars: number | null;
  gapPct: number | null;
  underEstimated: boolean;
  planningCostDollars: number | null;
  match: MatchState;
  reconRunAt: string | null;
  reconReason: ReconReason | null;
  suggestion: string | null;
  reviewedAt: string | null;
  priority: number;
  priorityBand: PriorityBand;
  requirement: { label: string; detail: string };
};

export const CLOSURE_QUOTA_FACTS = {
  year: 2026,
  industryQuota: "$750 million",
  reportBy: "March 31, 2027",
  checked: "December 2026",
};

export function readRecon(raw: unknown): ReconState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = (raw as Record<string, unknown>).recon;
  if (!r || typeof r !== "object") return null;
  const v = r as Record<string, unknown>;
  if (v.demo !== true || typeof v.runAt !== "string") return null;
  return v as unknown as ReconState;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Illustrative AER-derived figure for demo tenants. Deterministic per licence so
// re-running reconciliation never shuffles the numbers.
export function demoDerivedCents(w: {
  licenceNumber: string;
  status: string;
  operatorAssumptionCents: bigint | null;
}): bigint {
  const h = hash(w.licenceNumber);
  let dollars: number;
  if (w.operatorAssumptionCents !== null) {
    const factor = 0.9 + (h % 64) / 100;
    dollars = (Number(w.operatorAssumptionCents) / 100) * factor;
  } else if (w.status === "ABANDONED" || w.status === "RECLAIMED") {
    dollars = 24000 + (h % 12) * 1000;
  } else {
    dollars = 88000 + (h % 40) * 1000;
  }
  return BigInt(Math.round(dollars / 500) * 500 * 100);
}

function swapLastTwo(licence: string) {
  if (licence.length < 2) return null;
  const a = licence[licence.length - 2];
  const b = licence[licence.length - 1];
  if (a !== b) return licence.slice(0, -2) + b + a;
  return licence.slice(0, -1) + String((Number(b) + 1) % 10);
}

export function planDemoReconciliation(
  wells: Pick<WellInput, "id" | "licenceNumber" | "uwi" | "status" | "operatorAssumptionCents" | "rawPayload">[],
  runAt: string,
): Map<string, ReconState> {
  const licences = new Set(wells.map((w) => w.licenceNumber));
  const sorted = [...wells].sort((a, b) => a.licenceNumber.localeCompare(b.licenceNumber));
  const out = new Map<string, ReconState>();

  sorted.forEach((w, i) => {
    const prev = readRecon(w.rawPayload);
    const derivedCents = demoDerivedCents(w).toString();

    if (prev && prev.match !== "NO_MATCH" && prev.resolution) {
      out.set(w.id, { ...prev, runAt, derivedCents });
      return;
    }

    let reason: ReconReason | undefined;
    let suggestion: string | undefined;
    const slot = i % 12;
    if (slot === 2 && w.uwi && /\/\d$/.test(w.uwi)) {
      reason = "UWI_FORMAT";
      suggestion = w.uwi.replace(/\/(\d)$/, "/0$1");
    } else if (slot === 6) {
      reason = "LICENCE_TRANSFER";
    } else if (slot === 10) {
      const s = swapLastTwo(w.licenceNumber);
      if (s && !licences.has(s)) {
        reason = "LICENCE_TYPO";
        suggestion = s;
      }
    }

    if (!reason) {
      out.set(w.id, { demo: true, runAt, match: "HIGH", derivedCents });
      return;
    }

    const keepReview = prev?.match === "NO_MATCH" && prev.reason === reason ? prev.reviewedAt : undefined;
    out.set(w.id, {
      demo: true,
      runAt,
      match: "NO_MATCH",
      derivedCents: null,
      reason,
      ...(suggestion ? { suggestion } : {}),
      ...(keepReview ? { reviewedAt: keepReview } : {}),
    });
  });

  return out;
}

export const REASON_COPY: Record<
  ReconReason,
  { title: string; detail: (w: { licenceNumber: string; suggestion: string | null }) => string; fixLabel?: (s: string) => string }
> = {
  UWI_FORMAT: {
    title: "UWI format difference",
    detail: (w) =>
      `The licence matches an AER record, but the AER lists the UWI as ${w.suggestion}. Same well, written differently.`,
    fixLabel: () => "Use AER UWI",
  },
  LICENCE_TYPO: {
    title: "Likely licence typo",
    detail: (w) =>
      `No AER licence ${w.licenceNumber} at this UWI. AER licence ${w.suggestion} matches the UWI, so two digits are probably transposed.`,
    fixLabel: (s) => `Change to ${s}`,
  },
  LICENCE_TRANSFER: {
    title: "Possible licence transfer",
    detail: () =>
      "The AER record for this licence lists a different licensee, so the well was likely transferred. Confirm with your land team, then mark it reviewed.",
  },
};

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

function requirementFor(status: string, inactiveYears: number | null) {
  switch (status) {
    case "INACTIVE": {
      const long = inactiveYears !== null && inactiveYears >= 10;
      return {
        label: long ? "Suspend now · close first" : "Suspend under D-013",
        detail:
          "Directive 013: inactive wells must be suspended to the requirements of their risk category (low, medium or high)." +
          (long
            ? " Inactive 10+ years: a strong candidate for closure spend toward your Directive 088 quota."
            : " Closure work on it counts toward your Directive 088 quota."),
      };
    }
    case "SUSPENDED":
      return {
        label: "Keep D-013 suspension current",
        detail:
          "Directive 013: suspended wells need inspections and upkeep matched to their risk category. Suspension costs do not count toward your Directive 088 closure quota; abandonment and reclamation do.",
      };
    case "ABANDONED":
      return {
        label: "Reclaim and certify",
        detail:
          "Abandoned; the remaining liability is remediation and reclamation. That closure work counts toward your Directive 088 quota.",
      };
    case "RECLAIMED":
      return {
        label: "No further closure work",
        detail: "Reclaimed sites carry no closure liability once certified.",
      };
    case "ACTIVE":
      return {
        label: "No closure obligation yet",
        detail:
          "Producing wells have no closure deadline, but their liability still counts in the AER's view of your licensee capability under the Liability Management Framework.",
      };
    default:
      return { label: "Confirm status", detail: "Status unknown. Confirm it before planning closure work." };
  }
}

const dollars = (c: bigint | null) => (c === null ? null : Number(c) / 100);

export function analyseWells(wells: WellInput[], now = new Date()): WellAnalysis[] {
  const base = wells.map((w) => {
    const recon = readRecon(w.rawPayload);
    const realDerived = dollars(w.aerDerivedLiabilityCents);
    const demoDerived = recon?.derivedCents ? Number(recon.derivedCents) / 100 : null;
    const derivedDollars = realDerived ?? demoDerived;
    const operatorDollars = dollars(w.operatorAssumptionCents);
    const gapDollars =
      derivedDollars !== null && operatorDollars !== null ? derivedDollars - operatorDollars : null;
    const gapPct =
      gapDollars !== null && operatorDollars ? (gapDollars / operatorDollars) * 100 : null;
    const inactiveYears =
      w.inactiveSince && w.status !== "ACTIVE"
        ? Math.max(0, (now.getTime() - w.inactiveSince.getTime()) / YEAR_MS)
        : null;
    const match: MatchState = w.aerMatchedAt
      ? (w.matchConfidence as MatchState)
      : (recon?.match ?? "NOT_RUN");
    const planningCostDollars =
      derivedDollars !== null || operatorDollars !== null
        ? Math.max(derivedDollars ?? 0, operatorDollars ?? 0)
        : null;
    return {
      w,
      recon,
      derivedDollars,
      derivedIsDemo: realDerived === null && demoDerived !== null,
      operatorDollars,
      gapDollars,
      gapPct,
      inactiveYears,
      match,
      planningCostDollars,
    };
  });

  const maxLiability = Math.max(1, ...base.map((b) => b.planningCostDollars ?? 0));

  return base.map((b) => {
    const { w } = b;
    const liabilityPart = ((b.planningCostDollars ?? 0) / maxLiability) * 30;
    const agePart = Math.min((b.inactiveYears ?? 0) / 15, 1) * 45;
    let score: number;
    switch (w.status) {
      case "INACTIVE":
        score = agePart + liabilityPart + 25;
        break;
      case "SUSPENDED":
        score = agePart + liabilityPart + 10;
        break;
      case "ABANDONED":
        score = liabilityPart * 0.6 + 5;
        break;
      case "ACTIVE":
        score = liabilityPart * 0.3;
        break;
      default:
        score = liabilityPart * 0.3;
    }
    const priority = Math.round(Math.min(100, score));
    const priorityBand: PriorityBand = priority >= 70 ? "High" : priority >= 40 ? "Medium" : "Low";

    return {
      id: w.id,
      licenceNumber: w.licenceNumber,
      uwi: w.uwi,
      status: w.status,
      inactiveYears: b.inactiveYears,
      operatorDollars: b.operatorDollars,
      aerOfficialDollars: dollars(w.aerOfficialLiabilityCents),
      derivedDollars: b.derivedDollars,
      derivedIsDemo: b.derivedIsDemo,
      gapDollars: b.gapDollars,
      gapPct: b.gapPct,
      underEstimated: (b.gapDollars ?? 0) > 0,
      planningCostDollars: b.planningCostDollars,
      match: b.match,
      reconRunAt: b.recon?.runAt ?? null,
      reconReason: b.recon?.match === "NO_MATCH" ? (b.recon.reason ?? null) : null,
      suggestion: b.recon?.match === "NO_MATCH" ? (b.recon.suggestion ?? null) : null,
      reviewedAt: b.recon?.reviewedAt ?? null,
      priority,
      priorityBand,
      requirement: requirementFor(w.status, b.inactiveYears),
    };
  });
}

export function summarise(rows: WellAnalysis[]) {
  const withOperator = rows.filter((r) => r.operatorDollars !== null);
  const withDerived = rows.filter((r) => r.derivedDollars !== null);
  const compared = rows.filter((r) => r.gapDollars !== null);
  const under = compared.filter((r) => r.underEstimated);
  const sum = (xs: (number | null)[]) => xs.reduce<number>((a, x) => a + (x ?? 0), 0);
  const comparedOperator = sum(compared.map((r) => r.operatorDollars));
  const gapTotal = sum(compared.map((r) => r.gapDollars));
  return {
    operatorTotal: sum(withOperator.map((r) => r.operatorDollars)),
    operatorCount: withOperator.length,
    derivedTotal: sum(withDerived.map((r) => r.derivedDollars)),
    derivedCount: withDerived.length,
    anyDemo: rows.some((r) => r.derivedIsDemo),
    comparedCount: compared.length,
    gapTotal,
    gapPct: comparedOperator ? (gapTotal / comparedOperator) * 100 : null,
    underCount: under.length,
    underTotal: sum(under.map((r) => r.gapDollars)),
    lastRunAt: rows.reduce<string | null>(
      (latest, r) => (r.reconRunAt && (!latest || r.reconRunAt > latest) ? r.reconRunAt : latest),
      null,
    ),
  };
}

export function fmtDollars(n: number | null, opts: { signed?: boolean } = {}) {
  if (n === null) return null;
  const abs = Math.abs(n).toLocaleString("en-CA", { maximumFractionDigits: 0 });
  const sign = n < 0 ? "−" : opts.signed && n > 0 ? "+" : "";
  return `${sign}$${abs}`;
}

export function fmtPct(n: number | null, opts: { signed?: boolean } = {}) {
  if (n === null) return null;
  const sign = n < 0 ? "−" : opts.signed && n > 0 ? "+" : "";
  return `${sign}${Math.abs(n).toFixed(0)}%`;
}

export function fmtYears(y: number | null) {
  if (y === null) return null;
  if (y < 1) return `${Math.max(1, Math.round(y * 12))} mo`;
  return `${y.toFixed(1)} yrs`;
}
