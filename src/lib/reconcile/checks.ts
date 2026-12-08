// Compares a tenant's well files with AER ST37 records. Pure: the caller loads
// wells, AER records and spend, and persists the findings as action items.

import type { DeficiencyKind, WellStatus } from "@prisma/client";
import type { AerLite, MatchResult } from "@/lib/well-import/match";
import { displayUwi } from "@/lib/well-import/normalize";

export type AerClass = "ABANDONED" | "SUSPENDED" | "OPERATING" | "OTHER" | "UNKNOWN";

// ST37 mixes well status ("FLOWING", "ABANDONED ZONE") with licence status
// ("Issued", "Amended") and casing varies, so compare on a coarse class only.
export function classifyAerStatus(status: string | null): AerClass {
  const s = (status ?? "").toUpperCase().trim();
  if (!s) return "UNKNOWN";
  if (s.includes("ABANDON")) return "ABANDONED";
  if (s.includes("SUSP")) return "SUSPENDED";
  if (/FLOWING|PUMPING|GAS LIFT|INJECT|DISPOSAL|STORAGE|OBSERV|PRODUC|ACTIVE/.test(s)) return "OPERATING";
  return "OTHER";
}

export type PortalWell = { id: string; licenceNumber: string; uwi: string | null; status: WellStatus };

export type Finding = {
  key: string;
  kind: DeficiencyKind;
  wellId: string | null;
  aerUwi: string | null;
  licenceNumber: string | null;
  title: string;
  detail: string;
  recommendation: string;
  priority: number;
};

export const MISSING_LIMIT = 1000;

const aerName = (a: AerLite) => `${a.licenseeName ?? "another licensee"}${a.licenseeCode ? ` (${a.licenseeCode})` : ""}`;
const aerStatusText = (a: AerLite) => a.status ?? "no status";

function statusFinding(w: PortalWell, aer: AerLite): Omit<Finding, "key" | "kind" | "wellId" | "aerUwi" | "licenceNumber"> | null {
  const c = classifyAerStatus(aer.status);
  const theirs = aerStatusText(aer);
  const mine = w.status.toLowerCase();
  const say = (priority: number, recommendation: string) => ({
    title: `Status differs from AER: yours ${mine}, AER ${theirs}`,
    detail: `Your well file lists this well as ${mine}. AER ST37 lists it as ${theirs}.`,
    recommendation,
    priority,
  });
  switch (w.status) {
    case "ABANDONED":
    case "RECLAIMED":
      if (c === "OPERATING" || c === "SUSPENDED")
        return say(80, "Confirm the abandonment was submitted to the AER in OneStop. Until AER records show it, the well still counts as active liability.");
      return null;
    case "ACTIVE":
      if (c === "ABANDONED") return say(70, "Check the well file: AER shows it abandoned. Update the status here if AER is right, or contact the AER if it isn't.");
      if (c === "SUSPENDED") return say(55, "AER shows it suspended. If the well is producing again, make sure the status change was reported; otherwise update the status here.");
      return null;
    case "SUSPENDED":
      if (c === "OPERATING") return say(50, "AER shows it operating. Confirm the suspension was reported to the AER, or update the status here.");
      if (c === "ABANDONED") return say(60, "AER shows it abandoned. Update the status here if AER is right.");
      return null;
    case "INACTIVE":
      if (c === "OPERATING")
        return say(55, "AER shows it operating. If it has stopped producing, check whether it needs to be suspended under Directive 013 and report the status change.");
      if (c === "ABANDONED") return say(60, "AER shows it abandoned. Update the status here if AER is right.");
      return null;
    case "UNKNOWN":
      if (c === "UNKNOWN") return null;
      return {
        title: "Status missing from your well file",
        detail: `Your well file has no status. AER ST37 lists it as ${theirs}.`,
        recommendation: "Fill in the status from the well file so closure planning and liability use the right figure.",
        priority: 30,
      };
  }
}

export function reconcile(input: {
  wells: PortalWell[];
  matches: Map<string, MatchResult>;
  aerByUwi: Map<string, AerLite>;
  licenseeCode: string | null;
  abandonmentSpendCents: Map<string, bigint>;
  aerUnderCode: AerLite[];
}): { findings: Finding[]; missingTotal: number; missingKeys: Set<string> } {
  const findings: Finding[] = [];
  const claimed = new Set<string>();

  for (const w of input.wells) {
    const m = input.matches.get(w.id);
    if (!m) continue;
    const aer = m.aerUwi ? input.aerByUwi.get(m.aerUwi) ?? null : null;
    if (aer) claimed.add(aer.uwi);
    const base = { wellId: w.id, licenceNumber: w.licenceNumber, aerUwi: aer?.uwi ?? null };
    const ids = `licence ${w.licenceNumber}${w.uwi ? `, UWI ${w.uwi}` : ""}`;

    if (m.match === "NO_MATCH" || !aer) {
      findings.push({
        ...base,
        key: `NOT_ON_AER:${w.id}`,
        kind: "NOT_ON_AER",
        title: "Not found on AER",
        detail: `No AER ST37 wellbore matches ${ids}. ${m.reason}.`,
        recommendation: "Check the licence number and UWI against the well licence. Correct the record here, or confirm whether the licence was transferred or cancelled.",
        priority: 75,
      });
      continue;
    }

    if (m.match === "LOW") {
      findings.push({
        ...base,
        key: `IDENTIFIER_MISMATCH:${w.id}`,
        kind: "IDENTIFIER_MISMATCH",
        title: "AER match needs confirming",
        detail: `${m.reason}. Closest AER wellbore: ${displayUwi(aer.uwi)} (licence ${aer.licenceNumber}).`,
        recommendation: "Confirm which wellbore this is from the well file and correct the licence or UWI here. Other checks wait until the match is confirmed.",
        priority: 50,
      });
      continue;
    }
    if (m.match === "MEDIUM") {
      findings.push({
        ...base,
        key: `IDENTIFIER_MISMATCH:${w.id}`,
        kind: "IDENTIFIER_MISMATCH",
        title: "Identifiers differ from AER",
        detail: `${m.reason}.`,
        recommendation: "Update the licence or UWI here to match the AER record, or confirm the AER record is wrong.",
        priority: 40,
      });
    }

    if (input.licenseeCode && aer.licenseeCode && aer.licenseeCode !== input.licenseeCode) {
      findings.push({
        ...base,
        key: `LICENSEE_MISMATCH:${w.id}`,
        kind: "LICENSEE_MISMATCH",
        title: "AER lists another licensee",
        detail: `AER ST37 lists ${aerName(aer)} as the licensee, not your code ${input.licenseeCode}.`,
        recommendation: "Confirm whether a licence transfer was approved. If the well is still yours, contact the AER; if not, remove it from your well files.",
        priority: 65,
      });
    }

    const status = statusFinding(w, aer);
    if (status) findings.push({ ...base, ...status, key: `STATUS_MISMATCH:${w.id}`, kind: "STATUS_MISMATCH" });

    const spent = input.abandonmentSpendCents.get(w.id) ?? 0n;
    if (spent > 0n && classifyAerStatus(aer.status) !== "ABANDONED") {
      const dollars = (Number(spent) / 100).toLocaleString("en-CA", { style: "currency", currency: "CAD" });
      findings.push({
        ...base,
        key: `CLOSURE_NOT_REFLECTED:${w.id}`,
        kind: "CLOSURE_NOT_REFLECTED",
        title: "Abandonment spend recorded, AER not updated",
        detail: `${dollars} of abandonment spend is recorded for this well, but AER ST37 still lists it as ${aerStatusText(aer)}.`,
        recommendation: "Submit or check the abandonment in OneStop so AER records show the well closed, and keep the spend in your Directive 088 report.",
        priority: 85,
      });
    }
  }

  const missing = input.aerUnderCode
    .filter((a) => !claimed.has(a.uwi))
    .map((a) => {
      const c = classifyAerStatus(a.status);
      return { a, priority: c === "SUSPENDED" ? 60 : c === "OPERATING" ? 45 : c === "ABANDONED" ? 35 : 30 };
    })
    .sort((x, y) => y.priority - x.priority || x.a.uwi.localeCompare(y.a.uwi));

  for (const { a, priority } of missing.slice(0, MISSING_LIMIT)) {
    findings.push({
      key: `MISSING_FROM_FILES:${a.uwi}`,
      kind: "MISSING_FROM_FILES",
      wellId: null,
      aerUwi: a.uwi,
      licenceNumber: a.licenceNumber,
      title: "On AER under your code, missing from your files",
      detail: `AER ST37 lists ${displayUwi(a.uwi)} (licence ${a.licenceNumber}, ${aerStatusText(a)}) under ${input.licenseeCode}, but it isn't in your well inventory.`,
      recommendation: "Add the well to your inventory so its liability is planned for, or confirm it was transferred and ask the AER to update the licensee.",
      priority,
    });
  }

  // Every still-missing well, including ones past MISSING_LIMIT, so the runner
  // doesn't mark them resolved just because they weren't listed this time.
  const missingKeys = new Set(missing.map(({ a }) => `MISSING_FROM_FILES:${a.uwi}`));
  return { findings, missingTotal: missing.length, missingKeys };
}
