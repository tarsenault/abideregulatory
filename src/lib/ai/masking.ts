import "server-only";
import { createHash } from "node:crypto";

export type Legend = Record<string, string>;
type WellIdentity = { id: string; licenceNumber: string; uwi: string | null };

const UWI_FORMATTED = /\b\d{3}\/\d{2}-\d{2}-\d{3}-\d{2}W\d\/\d{2}\b/gi;
const UWI_COMPACT = /\b\d{12}W\d{3}\b/gi;
// Seven digits not part of a larger number or a $ amount (4,000,000 stays put).
const LICENCE = /(?<![$\d]|\d[,.])\b\d{7}\b(?![,.]?\d)/g;

const normUwi = (s: string) => s.toUpperCase().replace(/[^0-9A-Z]/g, "");

function token(prefix: "W" | "R", tenantId: string, id: string) {
  const hex = createHash("sha256").update(`${tenantId}:${prefix}:${id}`).digest("hex").slice(0, 12);
  return `${prefix}-${BigInt(`0x${hex}`).toString(36).toUpperCase().padStart(6, "0").slice(-6)}`;
}

// Swaps the operator's licence numbers and UWIs for stable codes like W-7K2Q9A
// before anything reaches the model. Codes come from the internal well id, which
// the model never sees, so they can't be reversed. Real values travel only in
// tool-output legends: shown on the user's screen, stripped by toModelOutput.
export class IdentifierMask {
  readonly enabled: boolean;
  private readonly tenantId: string;
  private readonly labelByToken = new Map<string, string>();
  private readonly idByToken = new Map<string, string>();
  private readonly tokenByLicence = new Map<string, string>();
  private readonly tokenByUwi = new Map<string, string>();

  constructor(tenantId: string, wells: WellIdentity[], enabled: boolean) {
    this.tenantId = tenantId;
    this.enabled = enabled;
    if (!enabled) return;
    for (const w of wells) {
      const t = token("W", tenantId, w.id);
      this.labelByToken.set(t, w.uwi ?? `Licence ${w.licenceNumber}`);
      this.idByToken.set(t, w.id);
      this.tokenByLicence.set(w.licenceNumber, t);
      if (w.uwi) this.tokenByUwi.set(normUwi(w.uwi), t);
    }
  }

  wellIdForToken(value: string) {
    return this.idByToken.get(value.trim().toUpperCase()) ?? null;
  }

  well(w: WellIdentity, legend: Legend) {
    if (!this.enabled) return { licence: w.licenceNumber, uwi: w.uwi };
    const t = token("W", this.tenantId, w.id);
    legend[t] = w.uwi ?? `Licence ${w.licenceNumber}`;
    return { well: t };
  }

  uploadRow(rowId: string, licence: string | null, uwi: string | null, legend: Legend) {
    if (!this.enabled) return { licence, uwi };
    const known =
      (uwi ? this.tokenByUwi.get(normUwi(uwi)) : undefined) ??
      (licence ? this.tokenByLicence.get(licence) : undefined);
    if (known) {
      legend[known] = this.labelByToken.get(known)!;
      return { well: known };
    }
    const t = token("R", this.tenantId, rowId);
    legend[t] = uwi ?? (licence ? `Licence ${licence}` : "Unidentified row");
    return { row: t };
  }

  // Replaces the operator's known identifiers with codes and hides any other UWI.
  scrub(text: string, legend?: Legend): string {
    if (!this.enabled || !text) return text;
    const swap = (t: string | undefined) => {
      if (!t) return undefined;
      if (legend) legend[t] = this.labelByToken.get(t)!;
      return t;
    };
    return text
      .replace(UWI_FORMATTED, (m) => swap(this.tokenByUwi.get(normUwi(m))) ?? "[UWI hidden]")
      .replace(UWI_COMPACT, (m) => swap(this.tokenByUwi.get(normUwi(m))) ?? "[UWI hidden]")
      .replace(LICENCE, (m) => swap(this.tokenByLicence.get(m)) ?? m);
  }
}

export function withoutLegend(output: unknown) {
  const { legend: _legend, ...rest } = (output ?? {}) as Record<string, unknown>;
  return { type: "json" as const, value: JSON.parse(JSON.stringify(rest)) };
}
