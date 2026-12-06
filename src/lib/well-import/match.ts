// Matches cleaned-up upload rows against AER ST37 wellbores. Pure: the caller
// loads the candidate AER records (see candidateKeys) and passes them in.

import type { MatchConfidence } from "@prisma/client";
import { displayUwi } from "./normalize";

export type AerLite = {
  uwi: string;
  licenceNumber: string;
  licenseeCode: string | null;
  licenseeName: string | null;
  status: string | null;
};

export type MatchInput = { licence: string | null; uwi: string | null; blocked: boolean };

export type MatchResult = {
  match: MatchConfidence;
  reason: string;
  aerUwi: string | null;
  candidates: string[];
  warnings: string[];
};

// Licence numbers one keystroke away: one digit changed, or two neighbours swapped.
export function nearLicences(licence: string): string[] {
  if (!/^\d{7}$/.test(licence)) return [];
  const out = new Set<string>();
  for (let i = 0; i < 7; i++) {
    for (let d = 0; d <= 9; d++) {
      const c = String(d);
      if (c !== licence[i]) out.add(licence.slice(0, i) + c + licence.slice(i + 1));
    }
    if (i < 6 && licence[i] !== licence[i + 1]) {
      out.add(licence.slice(0, i) + licence[i + 1] + licence[i] + licence.slice(i + 2));
    }
  }
  return [...out];
}

// Same surface location, different location exception or event sequence.
export function siblingUwis(uwi: string): string[] {
  if (uwi.length !== 16) return [];
  const survey = uwi[0];
  const location = uwi.slice(3, 14);
  const out: string[] = [];
  for (const le of ["00", "02", "03", "04", "05", "06", "07", "08", "09"]) {
    for (let es = 0; es <= 9; es++) {
      const c = `${survey}${le}${location}0${es}`;
      if (c !== uwi) out.push(c);
    }
  }
  return out;
}

export function candidateKeys(rows: MatchInput[]) {
  const uwis = new Set<string>();
  const licences = new Set<string>();
  for (const r of rows) {
    if (r.blocked) continue;
    if (r.uwi) {
      uwis.add(r.uwi);
      siblingUwis(r.uwi).forEach((u) => uwis.add(u));
    }
    if (r.licence) {
      licences.add(r.licence);
      nearLicences(r.licence).forEach((l) => licences.add(l));
    }
  }
  return { uwis: [...uwis], licences: [...licences] };
}

export type AerIndex = { byUwi: Map<string, AerLite>; byLicence: Map<string, AerLite[]> };

export function buildIndex(records: AerLite[]): AerIndex {
  const byUwi = new Map<string, AerLite>();
  const byLicence = new Map<string, AerLite[]>();
  for (const r of records) {
    byUwi.set(r.uwi, r);
    const list = byLicence.get(r.licenceNumber) ?? [];
    list.push(r);
    byLicence.set(r.licenceNumber, list);
  }
  for (const list of byLicence.values()) list.sort((a, b) => a.uwi.localeCompare(b.uwi));
  return { byUwi, byLicence };
}

const result = (
  match: MatchConfidence,
  reason: string,
  aer: AerLite | null,
  candidates: AerLite[] = [],
): MatchResult => ({
  match,
  reason,
  aerUwi: aer?.uwi ?? null,
  candidates: candidates.map((c) => c.uwi).filter((u) => u !== aer?.uwi).slice(0, 5),
  warnings: [],
});

export function matchRow(row: MatchInput, idx: AerIndex): MatchResult {
  if (row.blocked) return result("NO_MATCH", "Fix the errors on this row before it can be matched", null);
  const { licence, uwi } = row;

  const byUwi = uwi ? idx.byUwi.get(uwi) : undefined;
  if (byUwi) {
    if (!licence) return result("HIGH", "UWI found on AER; licence filled in from AER", byUwi);
    if (byUwi.licenceNumber === licence) return result("HIGH", "UWI and licence both match AER", byUwi);
    return result(
      "MEDIUM",
      `UWI found on AER, but AER lists it under licence ${byUwi.licenceNumber}, not ${licence}`,
      byUwi,
      idx.byLicence.get(licence) ?? [],
    );
  }

  const sameLicence = licence ? idx.byLicence.get(licence) ?? [] : [];
  if (sameLicence.length === 1) {
    const aer = sameLicence[0]!;
    if (!uwi) return result("MEDIUM", `Licence found on AER; no UWI given (AER UWI ${displayUwi(aer.uwi)})`, aer);
    return result(
      "LOW",
      `Licence found on AER, but the UWI differs: AER has ${displayUwi(aer.uwi)}`,
      aer,
    );
  }
  if (sameLicence.length > 1) {
    const loc = uwi?.slice(3, 14);
    const best = sameLicence.find((a) => loc && a.uwi.slice(3, 14) === loc) ?? sameLicence[0]!;
    return result(
      "LOW",
      `Licence has ${sameLicence.length} wellbores on AER; confirm which one this row is`,
      best,
      sameLicence,
    );
  }

  if (uwi) {
    const loc = uwi.slice(3, 14);
    const sibling = [...idx.byUwi.values()].filter((a) => a.uwi.slice(3, 14) === loc && a.uwi[0] === uwi[0]);
    if (sibling.length) {
      return result(
        "LOW",
        `UWI not on AER; AER has ${displayUwi(sibling[0]!.uwi)} at the same surface location`,
        sibling[0]!,
        sibling,
      );
    }
  }

  if (licence) {
    const near = nearLicences(licence).flatMap((l) => idx.byLicence.get(l) ?? []);
    if (near.length) {
      return result(
        "LOW",
        `Licence ${licence} not on AER; ${near[0]!.licenceNumber} is one keystroke away and may be a typo`,
        near[0]!,
        near,
      );
    }
  }

  return result(
    "NO_MATCH",
    uwi
      ? "Neither the licence nor the UWI is on the AER well list"
      : "Licence isn't on the AER well list; adding the UWI would help",
    null,
  );
}

// Flags matched wells whose AER licensee isn't the one most of the upload
// belongs to — usually a licence transfer, sometimes a wrong row.
export function flagLicenseeOutliers(
  results: MatchResult[],
  idx: AerIndex,
): { code: string; name: string | null } | null {
  const counts = new Map<string, number>();
  let matched = 0;
  for (const r of results) {
    const aer = r.aerUwi ? idx.byUwi.get(r.aerUwi) : undefined;
    if (!aer?.licenseeCode || (r.match !== "HIGH" && r.match !== "MEDIUM")) continue;
    matched++;
    counts.set(aer.licenseeCode, (counts.get(aer.licenseeCode) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (!top || matched < 3 || top[1] / matched < 0.6) return null;
  const [code] = top;
  let name: string | null = null;
  for (const r of results) {
    const aer = r.aerUwi ? idx.byUwi.get(r.aerUwi) : undefined;
    if (!aer?.licenseeCode) continue;
    if (aer.licenseeCode === code) {
      name ??= aer.licenseeName;
      continue;
    }
    r.warnings.push(
      `AER lists this well under ${aer.licenseeName ?? "another licensee"} (${aer.licenseeCode}); it may have been transferred`,
    );
    if (r.match === "HIGH") r.match = "MEDIUM";
  }
  return { code, name };
}
