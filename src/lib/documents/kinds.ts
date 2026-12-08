export const DOCUMENT_KINDS = [
  { value: "INSPECTION", label: "Inspection record" },
  { value: "FIELD_REPORT", label: "Field report" },
  { value: "PHOTO", label: "Photo" },
  { value: "CORRECTIVE_ACTION", label: "Corrective action" },
  { value: "AER_CORRESPONDENCE", label: "AER correspondence" },
  { value: "OTHER", label: "Other" },
] as const;

export type DocumentKindValue = (typeof DOCUMENT_KINDS)[number]["value"];

export const kindLabel = (value: string) => DOCUMENT_KINDS.find((k) => k.value === value)?.label ?? value;

// Vercel Functions accept request bodies up to 4.5 MB, so files stay under that.
export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
export const MAX_DOCUMENTS_PER_WELL = 200;
export const DOCUMENT_ACCEPT = ".pdf,.jpg,.jpeg,.png,.docx,.xlsx";

export const fmtBytes = (n: number) =>
  n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
