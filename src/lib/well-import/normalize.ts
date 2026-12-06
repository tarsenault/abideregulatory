// Cleans up the identifiers and values customers type into a well list so they
// can be compared with AER ST37 records. Pure functions; no I/O.

import type { WellStatus } from "@prisma/client";

export type Uwi = { uwi: string; display: string; location: string };

// Alberta DLS UWI: survey(1) + location exception(2) + LSD(2) + section(2) +
// township(3) + range(2) + "W" + meridian(1) + event sequence(2) = 16 chars.
// Display form: 100/06-12-045-12W5/00.
const UWI_SEPARATED =
  /^(\d)?([0-9A-Z]{2})\/(\d{1,2})-(\d{1,2})-(\d{1,3})-(\d{1,2})W(\d)(?:\/(\d{1,2}))?$/;
const UWI_COMPACT = /^(\d)?([0-9A-Z]{2})(\d{2})(\d{2})(\d{3})(\d{2})W(\d)(\d{1,2})?$/;

export function parseUwi(input: string): Uwi | { error: string } {
  const s = input.toUpperCase().replace(/\s+/g, "");
  if (!s) return { error: "UWI is empty" };
  const m = UWI_SEPARATED.exec(s) ?? UWI_COMPACT.exec(s.replace(/[/-]/g, ""));
  if (!m) return { error: `"${input}" isn't a recognisable Alberta UWI (e.g. 100/06-12-045-12W5/00)` };
  const [, survey = "1", le = "00", lsd = "", sec = "", twp = "", rge = "", mer = "", es = "0"] = m;
  const n = { lsd: +lsd, sec: +sec, twp: +twp, rge: +rge, mer: +mer };
  if (n.lsd < 1 || n.lsd > 16) return { error: `UWI legal subdivision ${lsd} must be 1-16` };
  if (n.sec < 1 || n.sec > 36) return { error: `UWI section ${sec} must be 1-36` };
  if (n.twp < 1 || n.twp > 126) return { error: `UWI township ${twp} must be 1-126` };
  if (n.rge < 1 || n.rge > 30) return { error: `UWI range ${rge} must be 1-30` };
  if (n.mer < 4 || n.mer > 6) return { error: `UWI meridian W${mer} isn't in Alberta (W4-W6)` };
  const p = (v: string, w: number) => v.padStart(w, "0");
  const location = `${p(lsd, 2)}${p(sec, 2)}${p(twp, 3)}${p(rge, 2)}W${mer}`;
  const uwi = `${survey}${le}${location}${p(es, 2)}`;
  const display = `${survey}${le}/${p(lsd, 2)}-${p(sec, 2)}-${p(twp, 3)}-${p(rge, 2)}W${mer}/${p(es, 2)}`;
  return { uwi, display, location };
}

export function displayUwi(uwi16: string): string {
  const r = parseUwi(uwi16);
  return "error" in r ? uwi16 : r.display;
}

// AER licence numbers are numeric, published as 7 digits with leading zeros.
export function parseLicence(input: string): { licence: string; warning?: string } | { error: string } {
  const s = input.toUpperCase().replace(/[\s\-_.]/g, "");
  if (!s) return { error: "Licence number is empty" };
  if (/^\d+$/.test(s)) {
    const trimmed = s.replace(/^0+(?=\d)/, "");
    if (trimmed.length > 7) return { error: `Licence "${input}" has more than 7 digits` };
    return { licence: trimmed.padStart(7, "0") };
  }
  if (/^[A-Z0-9]{1,10}$/.test(s)) {
    return { licence: s, warning: `Licence "${input}" contains letters; AER licences are usually numbers only` };
  }
  return { error: `Licence "${input}" contains characters a licence number can't have` };
}

const STATUS_WORDS: [RegExp, WellStatus][] = [
  [/^(rec|reclaim|reccert|reclamationcert|reclaimed)/, "RECLAIMED"],
  [/^(abd|aband)/, "ABANDONED"],
  [/^(susp)/, "SUSPENDED"],
  [/^(inact|shutin|shut)/, "INACTIVE"],
  [/^(act|flow|pump|produc|gaslift|inject)/, "ACTIVE"],
];

export function parseStatus(input: string): { status: WellStatus; warning?: string } {
  const s = input.toLowerCase().replace(/[^a-z]/g, "");
  if (!s) return { status: "UNKNOWN" };
  for (const [re, status] of STATUS_WORDS) if (re.test(s)) return { status };
  return { status: "UNKNOWN", warning: `Status "${input}" wasn't recognised, so it's set to Unknown` };
}

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

export function parseDate(input: unknown, now = new Date()): { date: Date } | { error: string } | null {
  if (input === null || input === undefined || input === "") return null;
  let d: Date | null = null;
  if (input instanceof Date) d = input;
  else if (typeof input === "number" && input > 0 && input < 80000) d = new Date(EXCEL_EPOCH + input * 86400000);
  else {
    const s = String(input).trim();
    let m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?$/.exec(s);
    if (m) d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, m[3] ? Number(m[3]) : 1));
    else if ((m = /^(\d{4})$/.exec(s))) d = new Date(Date.UTC(Number(m[1]), 0, 1));
    else return { error: `Date "${s}" must be written YYYY-MM-DD (or YYYY-MM)` };
  }
  if (Number.isNaN(d.getTime())) return { error: `Date "${String(input)}" isn't a real date` };
  if (d.getUTCFullYear() < 1900) return { error: `Date ${d.toISOString().slice(0, 10)} is before 1900` };
  if (d.getTime() > now.getTime()) return { error: `Date ${d.toISOString().slice(0, 10)} is in the future` };
  return { date: d };
}

export function parseDollars(input: unknown): { cents: bigint } | { error: string } | null {
  if (input === null || input === undefined || input === "") return null;
  let n: number;
  if (typeof input === "number") n = input;
  else {
    const s = String(input).trim().toLowerCase().replace(/[$,\s]|cad/g, "");
    const m = /^(-?\d+(?:\.\d+)?)(k|m)?$/.exec(s);
    if (!m) return { error: `Cost "${String(input)}" isn't a dollar amount` };
    n = Number(m[1]) * (m[2] === "k" ? 1e3 : m[2] === "m" ? 1e6 : 1);
  }
  if (!Number.isFinite(n)) return { error: `Cost "${String(input)}" isn't a dollar amount` };
  if (n < 0) return { error: "Cost can't be negative" };
  if (n > 1e9) return { error: "Cost is over $1 billion for one well; check the units" };
  return { cents: BigInt(Math.round(n * 100)) };
}

export function parseCoord(
  input: unknown,
  axis: "lat" | "lon",
): { value: number; warning?: string } | { error: string } | null {
  if (input === null || input === undefined || input === "") return null;
  let n = typeof input === "number" ? input : Number(String(input).trim());
  if (!Number.isFinite(n)) return { error: `${axis === "lat" ? "Latitude" : "Longitude"} "${String(input)}" isn't a number` };
  let warning: string | undefined;
  if (axis === "lon" && n > 0) {
    n = -n;
    warning = "Longitude was positive; Alberta is west of Greenwich, so it was made negative";
  }
  const ok = axis === "lat" ? n >= 48.9 && n <= 60.1 : n >= -120.1 && n <= -109.9;
  if (!ok) return { error: `${axis === "lat" ? "Latitude" : "Longitude"} ${n} is outside Alberta` };
  return { value: n, warning };
}
