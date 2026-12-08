import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { db } from "@/lib/db";
import { getTenantContext } from "@/lib/tenant";
import { requireSession } from "@/lib/auth";
import { pdfSafe } from "@/lib/pdf-text";
import { KIND_LABEL, STATUS_LABEL, priorityBand } from "@/lib/reconcile/copy";
import { displayUwi } from "@/lib/well-import/normalize";
import { BUCKETS, DIRECTIVE_FOR_KIND, loadRollup } from "@/lib/action-plan/rollup";
import { fmtDollars } from "@/lib/liability";

function csvCell(v: string | number | null) {
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  const s = v ?? "";
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

async function csv(tenantId: string, tenantName: string) {
  const items = await db.actionItem.findMany({
    where: { tenantId },
    orderBy: [{ priority: "desc" }, { dueDate: "asc" }],
  });
  const rows: (string | number | null)[][] = [
    ["Abide AER reconciliation action plan"],
    ["Tenant", tenantName],
    ["Generated", new Date().toISOString()],
    [],
    ["Priority", "Score", "Deficiency", "Directive", "Licence", "AER UWI", "Title", "Detail", "Next step", "Owner", "Due", "Status", "Note", "Found", "Resolved on AER"],
    ...items.map((i) => [
      priorityBand(i.priority),
      i.priority,
      KIND_LABEL[i.kind],
      DIRECTIVE_FOR_KIND[i.kind].code,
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

async function pdfFile(tenantId: string, tenantName: string, generatedBy: string) {
  const r = await loadRollup(tenantId);
  const pdf = await PDFDocument.create();
  pdf.setTitle(pdfSafe(`Action plan - ${tenantName}`));
  pdf.setProducer("Abide");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.06, 0.07, 0.07);
  const muted = rgb(0.36, 0.41, 0.45);
  const flag = rgb(0.6, 0.23, 0.12);
  const W = 792;
  const H = 612;
  const M = 40;

  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;
  const text = (str: string, x: number, size = 9, f: PDFFont = font, color = ink) =>
    page.drawText(pdfSafe(str), { x, y, size, font: f, color });
  const fit = (raw: string, width: number, size = 8) => {
    const str = pdfSafe(raw);
    let out = str;
    while (out.length > 1 && font.widthOfTextAtSize(out, size) > width) out = out.slice(0, -1);
    return out === str ? str : out.slice(0, -1) + "...";
  };

  text("AER compliance action plan", M, 20, bold);
  y -= 18;
  text(`${tenantName}  |  Generated ${r.today} by ${generatedBy}  |  ${r.rows.length} open items`, M, 9, font, muted);
  y -= 30;

  const kpis: [string, string][] = [
    ["High priority", String(r.bands.High)],
    ["Medium priority", String(r.bands.Medium)],
    ["Low priority", String(r.bands.Low)],
    ["Overdue", String(r.buckets.find((b) => b.key === "overdue")?.count ?? 0)],
    ["Planning cost at stake", fmtDollars(r.totalExposure) ?? "$0"],
  ];
  const colW = (W - 2 * M) / kpis.length;
  kpis.forEach(([label, value], i) => {
    page.drawText(label, { x: M + i * colW, y, size: 8, font, color: muted });
    page.drawText(pdfSafe(value), { x: M + i * colW, y: y - 18, size: 13, font: bold, color: ink });
  });
  y -= 50;

  const cols = [
    { h: "Priority", w: 56 },
    { h: "Deficiency", w: 120 },
    { h: "Directive", w: 52 },
    { h: "Licence", w: 56 },
    { h: "Item", w: 224 },
    { h: "Owner", w: 120 },
    { h: "Due", w: 64 },
    { h: "Planning cost", w: 0, right: true },
  ];
  const last = cols[cols.length - 1];
  if (last) last.w = W - 2 * M - cols.slice(0, -1).reduce((n, c) => n + c.w, 0);

  const header = () => {
    page.drawRectangle({ x: M - 4, y: y - 4, width: W - 2 * M + 8, height: 16, color: rgb(0.91, 0.91, 0.89) });
    let x = M;
    cols.forEach((c) => {
      const width = bold.widthOfTextAtSize(c.h, 8);
      page.drawText(c.h, { x: "right" in c && c.right ? x + c.w - 8 - width : x, y, size: 8, font: bold, color: muted });
      x += c.w;
    });
    y -= 18;
  };
  const row = (cells: string[], color = ink) => {
    if (y < M + 40) {
      page = pdf.addPage([W, H]);
      y = H - M;
      header();
    }
    let x = M;
    cols.forEach((c, i) => {
      const str = fit(cells[i] ?? "", c.w - 8);
      const width = font.widthOfTextAtSize(str, 8);
      page.drawText(str, { x: "right" in c && c.right ? x + c.w - 8 - width : x, y, size: 8, font, color: i === 6 ? color : ink });
      x += c.w;
    });
    y -= 14;
  };

  for (const b of BUCKETS) {
    const items = r.rows.filter((x) => x.bucket === b.key);
    if (!items.length) continue;
    if (y < M + 80) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
    const sum = r.buckets.find((x) => x.key === b.key);
    text(`${b.label}  (${items.length} items, ${fmtDollars(sum?.exposureDollars ?? 0)} planning cost)`, M, 11, bold);
    y -= 18;
    header();
    for (const i of items) {
      row(
        [
          priorityBand(i.priority),
          KIND_LABEL[i.kind],
          DIRECTIVE_FOR_KIND[i.kind].code,
          i.licenceNumber ?? "",
          i.title,
          i.ownerEmail ?? "Unassigned",
          day(i.dueDate),
          fmtDollars(i.exposureDollars) ?? "-",
        ],
        b.key === "overdue" ? flag : ink,
      );
    }
    y -= 12;
  }
  if (!r.rows.length) {
    text("No open items. Re-run reconciliation after the next AER release to check again.", M, 10);
    y -= 14;
  }

  const notesList = [
    "Directive references show where each deficiency type usually falls. A qualified professional should confirm them before anything is filed with the AER.",
    "Planning cost is the larger of the AER-derived estimate and your operator estimate for the well. It is not an AER-official figure.",
    ...(r.anyDemo ? ["Some AER-derived figures are illustrative demo values, not AER-calculated."] : []),
  ];
  y -= 6;
  for (const n of notesList) {
    if (y < M) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
    text(n, M, 8, font, muted);
    y -= 12;
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => p.drawText(`Page ${i + 1} of ${pages.length}`, { x: W - M - 60, y: 20, size: 8, font, color: muted }));
  const bytes = await pdf.save();
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="abide-action-plan-${r.today}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  const ctx = await getTenantContext();
  const format = new URL(request.url).searchParams.get("format") === "pdf" ? "pdf" : "csv";
  const tenant = await db.tenant.findUniqueOrThrow({ where: { id: ctx.tenantId }, select: { name: true } });
  if (format === "csv") return csv(ctx.tenantId, tenant.name);
  const session = await requireSession();
  return pdfFile(ctx.tenantId, tenant.name, session.email);
}
