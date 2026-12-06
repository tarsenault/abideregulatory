// Turns spreadsheet rows into cleaned-up well rows with errors and warnings.
// Pure; matching happens afterwards in match.ts.

import type { WellStatus } from "@prisma/client";
import type { Sheet, Cell } from "./parse";
import { mapHeaders, type FieldKey } from "./template";
import { parseLicence, parseUwi, parseStatus, parseDate, parseDollars, parseCoord } from "./normalize";

export type CheckedRow = {
  rowNumber: number;
  raw: Record<string, string | null>;
  licence: string | null;
  uwi: string | null;
  status: WellStatus;
  inactiveSince: Date | null;
  operatorAssumptionCents: bigint | null;
  surfaceLat: number | null;
  surfaceLon: number | null;
  notes: string | null;
  errors: string[];
  warnings: string[];
};

const text = (c: Cell | undefined) =>
  c === null || c === undefined ? "" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c).trim();

export function checkRows(sheet: Sheet, now = new Date()): { rows: CheckedRow[] } | { error: string } {
  const { map, missingRequired } = mapHeaders(sheet.headers);
  if (missingRequired.length) {
    return {
      error: `The file needs a "${missingRequired.join('", "')}" column. Download the template to see the expected headers.`,
    };
  }
  const col = new Map<FieldKey, number>();
  for (const [i, k] of map) col.set(k, i);
  const get = (cells: Cell[], k: FieldKey) => {
    const i = col.get(k);
    return i === undefined ? null : cells[i] ?? null;
  };

  const seenLicence = new Map<string, number>();
  const seenUwi = new Map<string, number>();

  const rows = sheet.rows.map(({ rowNumber, cells }) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const raw: Record<string, string | null> = {};
    sheet.headers.forEach((h, i) => {
      if (h) raw[h] = text(cells[i]) || null;
    });

    let licence: string | null = null;
    const licenceText = text(get(cells, "licence"));
    if (licenceText) {
      const r = parseLicence(licenceText);
      if ("error" in r) errors.push(r.error);
      else {
        licence = r.licence;
        if (r.warning) warnings.push(r.warning);
      }
    }

    let uwi: string | null = null;
    const uwiText = text(get(cells, "uwi"));
    if (uwiText) {
      const r = parseUwi(uwiText);
      if ("error" in r) errors.push(r.error);
      else uwi = r.uwi;
    }
    if (!licenceText && !uwiText) errors.push("Needs a licence number or a UWI");

    const st = parseStatus(text(get(cells, "status")));
    if (st.warning) warnings.push(st.warning);

    let inactiveSince: Date | null = null;
    const d = parseDate(get(cells, "inactiveSince"), now);
    if (d && "error" in d) errors.push(d.error);
    else if (d) inactiveSince = d.date;
    if (inactiveSince && st.status === "ACTIVE") {
      warnings.push("Status is Active but an inactive-since date is filled in; the date will be kept");
    }

    let operatorAssumptionCents: bigint | null = null;
    const $ = parseDollars(get(cells, "operatorEstimate"));
    if ($ && "error" in $) errors.push($.error);
    else if ($) operatorAssumptionCents = $.cents;

    const coord = (k: FieldKey, axis: "lat" | "lon") => {
      const r = parseCoord(get(cells, k), axis);
      if (!r) return null;
      if ("error" in r) {
        errors.push(r.error);
        return null;
      }
      if (r.warning) warnings.push(r.warning);
      return r.value;
    };
    const surfaceLat = coord("surfaceLat", "lat");
    const surfaceLon = coord("surfaceLon", "lon");
    if ((surfaceLat === null) !== (surfaceLon === null) && !errors.length) {
      warnings.push("Only one of latitude/longitude is filled in; location will come from AER if matched");
    }

    if (licence) {
      const prev = seenLicence.get(licence);
      if (prev && !uwi) errors.push(`Same licence as row ${prev}; add UWIs to tell the wellbores apart`);
      else if (!prev) seenLicence.set(licence, rowNumber);
    }
    if (uwi) {
      const prev = seenUwi.get(uwi);
      if (prev) errors.push(`Same UWI as row ${prev}`);
      else seenUwi.set(uwi, rowNumber);
    }

    const notes = text(get(cells, "notes")) || null;
    return {
      rowNumber,
      raw,
      licence,
      uwi,
      status: st.status,
      inactiveSince,
      operatorAssumptionCents,
      surfaceLat: errors.length ? surfaceLat : surfaceLat !== null && surfaceLon !== null ? surfaceLat : null,
      surfaceLon: errors.length ? surfaceLon : surfaceLat !== null && surfaceLon !== null ? surfaceLon : null,
      notes,
      errors,
      warnings,
    };
  });

  return { rows };
}
