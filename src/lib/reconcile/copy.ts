import type { ActionStatus, DeficiencyKind } from "@prisma/client";

export const KIND_LABEL: Record<DeficiencyKind, string> = {
  NOT_ON_AER: "Not on AER",
  IDENTIFIER_MISMATCH: "Licence or UWI differs",
  LICENSEE_MISMATCH: "Different licensee on AER",
  STATUS_MISMATCH: "Status differs from AER",
  CLOSURE_NOT_REFLECTED: "Closure work not on AER",
  MISSING_FROM_FILES: "Missing from your files",
};

export const KIND_ORDER: DeficiencyKind[] = [
  "CLOSURE_NOT_REFLECTED",
  "NOT_ON_AER",
  "LICENSEE_MISMATCH",
  "STATUS_MISMATCH",
  "MISSING_FROM_FILES",
  "IDENTIFIER_MISMATCH",
];

export const STATUS_LABEL: Record<ActionStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  DONE: "Done",
  DISMISSED: "Dismissed",
};

export const ACTION_STATUSES: ActionStatus[] = ["OPEN", "IN_PROGRESS", "DONE", "DISMISSED"];

export function priorityBand(p: number) {
  return p >= 70 ? "High" : p >= 45 ? "Medium" : "Low";
}

export const ACTION_EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);
