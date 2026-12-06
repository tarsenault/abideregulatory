type Role = "OWNER" | "OPERATOR" | "COMPLIANCE" | "CONSULTANT_READONLY" | "VIEWER";

export const canEditReports = (r: Role) => r === "OWNER" || r === "COMPLIANCE" || r === "OPERATOR";
export const canApproveReports = (r: Role) => r === "OWNER" || r === "COMPLIANCE";
export const canReopenReports = (r: Role) => r === "OWNER";
