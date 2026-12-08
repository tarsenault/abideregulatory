import { db } from "@/lib/db";
import { getTenantContext } from "@/lib/tenant";
import { KIND_LABEL, STATUS_LABEL, priorityBand } from "@/lib/reconcile/copy";
import { displayUwi } from "@/lib/well-import/normalize";

function csvCell(v: string | number | null) {
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  const s = v ?? "";
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

export async function GET() {
  const ctx = await getTenantContext();
  const [tenant, items] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { name: true } }),
    db.actionItem.findMany({ where: { tenantId: ctx.tenantId }, orderBy: [{ priority: "desc" }, { dueDate: "asc" }] }),
  ]);
  const rows: (string | number | null)[][] = [
    ["Abide AER reconciliation action plan"],
    ["Tenant", tenant.name],
    ["Generated", new Date().toISOString()],
    [],
    ["Priority", "Score", "Deficiency", "Licence", "AER UWI", "Title", "Detail", "Next step", "Owner", "Due", "Status", "Note", "Found", "Resolved on AER"],
    ...items.map((i) => [
      priorityBand(i.priority),
      i.priority,
      KIND_LABEL[i.kind],
      i.licenceNumber,
      i.aerUwi ? displayUwi(i.aerUwi) : null,
      i.title,
      i.detail,
      i.recommendation,
      i.ownerEmail,
      day(i.dueDate),
      STATUS_LABEL[i.status],
      i.note,
      day(i.detectedAt),
      day(i.clearedAt),
    ]),
  ];
  const body = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
  return new Response(`\uFEFF${body}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="abide-action-plan-${day(new Date())}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
