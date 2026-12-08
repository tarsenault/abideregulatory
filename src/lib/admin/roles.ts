// Client-safe role metadata for the admin console.
export const ROLES = ["OWNER", "OPERATOR", "COMPLIANCE", "CONSULTANT_READONLY", "VIEWER"] as const;
export type RoleName = (typeof ROLES)[number];

export const ROLE_LABELS: Record<RoleName, string> = {
  OWNER: "Owner",
  OPERATOR: "Operator",
  COMPLIANCE: "Compliance",
  CONSULTANT_READONLY: "Consultant (read-only)",
  VIEWER: "Viewer",
};

export const ROLE_HINTS: Record<RoleName, string> = {
  OWNER: "Full access, including AI privacy settings.",
  OPERATOR: "Uploads wells and manages the action plan.",
  COMPLIANCE: "Reviews and approves compliance reports.",
  CONSULTANT_READONLY: "Sees everything, changes nothing.",
  VIEWER: "Read-only dashboard access.",
};
