import { z } from "zod";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { db } from "@/lib/db";
import { getTenantContext } from "@/lib/tenant";
import { pdfSafe } from "@/lib/pdf-text";
import { SPEND_CATEGORIES, categoryLabel, centsToDollars, fmtMoney, spendYears } from "@/lib/closure-spend/categories";
import { loadYearSpend, reportDueLabel } from "@/lib/closure-spend/summary";

const query = z.object({
  format: z.enum(["pdf", "csv"]),
  year: z.coerce.number().int().refine((y) => spendYears().includes(y)),
});

type Summary = Awaited<ReturnType<typeof loadYearSpend>>;

const money = (c: bigint) => fmtMoney(centsToDollars(c));
const dollars = (c: bigint) => Number(centsToDollars(c).toFixed(2));
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "");

function notes(year: number) {
  return [
    `Directive 088: enter ${year} closure spend in OneStop by ${reportDueLabel(year)}. This file is a working summary, not the OneStop upload template.`,
    "Suspension costs do not count toward the closure quota and are not included.",
    "Figures are as recorded by the licensee in Abide and have not been verified against invoices by Abide.",
  ];
}

function csvCell(v: string | number | null) {
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  const s = v ?? "";
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function buildCsv(tenantName: string, year: number, s: Summary) {
  const lines: (string | number | null)[][] = [
    [`Abide closure spend summary ${year} (Directive 088)`],
    ["Tenant", tenantName],
    ["Generated", new Date().toISOString()],
    ["Report in OneStop by", reportDueLabel(year)],
    [],
    ["Licence", "UWI", ...SPEND_CATEGORIES.map((c) => `${c.label} (CAD)`), "Total (CAD)", "Entries"],
    ...s.wells.map((w) => [
      w.licenceNumber,
      w.uwi,
      ...SPEND_CATEGORIES.map((c) => dollars(w.byCategory[c.value])),
      dollars(w.total),
      w.entries,
    ]),
    ["Total", "", ...SPEND_CATEGORIES.map((c) => dollars(s.totals[c.value])), dollars(s.grand), s.entries.length],
    [],
    ["Entries"],
    ["Licence", "UWI", "Closure work", "Amount (CAD)", "Work date", "Invoice or AFE", "Notes", "Recorded by", "Recorded on"],
    ...s.entries.map((e) => [
      e.well.licenceNumber,
      e.well.uwi,
      categoryLabel(e.category),
      dollars(e.amountCents),
      day(e.workDate),
      e.reference,
      e.notes,
      e.recordedByEmail,
      day(e.createdAt),
    ]),
    [],
    ...notes(year).map((n) => [n]),
  ];
  return lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

async function buildPdf(tenantName: string, generatedBy: string, year: number, s: Summary) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(pdfSafe(`Closure spend ${year} - ${tenantName}`));
  pdf.setProducer("Abide");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.06, 0.07, 0.07);
  const muted = rgb(0.36, 0.41, 0.45);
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
  const newPage = () => {
    page = pdf.addPage([W, H]);
    y = H - M;
  };

  text(`Closure spend summary ${year}`, M, 20, bold);
  y -= 18;
  text(
    `${tenantName}  |  Directive 088  |  Report in OneStop by ${reportDueLabel(year)}  |  Generated ${new Date().toISOString().slice(0, 10)} by ${generatedBy}`,
    M,
    9,
    font,
    muted,
  );
  y -= 30;

  const kpis: [string, string][] = [
    ...SPEND_CATEGORIES.map((c) => [c.label, money(s.totals[c.value])] as [string, string]),
    ["Total closure spend", money(s.grand)],
  ];
  const colW = (W - 2 * M) / kpis.length;
  kpis.forEach(([label, value], i) => {
    page.drawText(label, { x: M + i * colW, y, size: 8, font, color: muted });
    page.drawText(pdfSafe(value), { x: M + i * colW, y: y - 18, size: 13, font: bold, color: ink });
  });
  y -= 50;

  const cols = [
    { h: "Licence", w: 64 },
    { h: "UWI", w: 120 },
    ...SPEND_CATEGORIES.map((c) => ({ h: c.label, w: 96, right: true })),
    { h: "Total", w: 104, right: true },
    { h: "Entries", w: 40, right: true },
  ];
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
  const row = (cells: string[], f: PDFFont = font) => {
    if (y < M + 40) {
      newPage();
      header();
    }
    let x = M;
    cols.forEach((c, i) => {
      const str = fit(cells[i] ?? "", c.w - 8);
      const width = f.widthOfTextAtSize(str, 8);
      page.drawText(str, { x: "right" in c && c.right ? x + c.w - 8 - width : x, y, size: 8, font: f, color: ink });
      x += c.w;
    });
    y -= 14;
  };

  header();
  for (const w of s.wells) {
    row([
      w.licenceNumber,
      w.uwi ?? "",
      ...SPEND_CATEGORIES.map((c) => (w.byCategory[c.value] > 0n ? money(w.byCategory[c.value]) : "-")),
      money(w.total),
      String(w.entries),
    ]);
  }
  row(["Total", "", ...SPEND_CATEGORIES.map((c) => money(s.totals[c.value])), money(s.grand), String(s.entries.length)], bold);

  y -= 16;
  for (const n of notes(year)) {
    if (y < M) newPage();
    text(n, M, 8, font, muted);
    y -= 12;
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) =>
    p.drawText(`Page ${i + 1} of ${pages.length}`, { x: W - M - 60, y: 20, size: 8, font, color: muted }),
  );
  return pdf.save();
}

export async function GET(request: Request) {
  const ctx = await getTenantContext();
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return Response.json({ error: "Choose a format and a valid spend year." }, { status: 400 });
  const { format, year } = parsed.data;

  const [tenant, summary] = await Promise.all([
    db.tenant.findUnique({ where: { id: ctx.tenantId }, select: { name: true } }),
    loadYearSpend(ctx.tenantId, year),
  ]);
  if (summary.entries.length === 0) {
    return Response.json({ error: `No closure spend recorded for ${year}.` }, { status: 404 });
  }

  const tenantName = tenant?.name ?? ctx.tenantSlug;
  const base = `abide-closure-spend-${year}-${ctx.tenantSlug}`.replace(/[^a-z0-9-]/gi, "");
  const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

  if (format === "csv") {
    return new Response(buildCsv(tenantName, year, summary), {
      headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${base}.csv"` },
    });
  }

  const { requireSession } = await import("@/lib/auth");
  const session = await requireSession();
  const bytes = await buildPdf(tenantName, session.email, year, summary);
  return new Response(Buffer.from(bytes), {
    headers: { ...headers, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${base}.pdf"` },
  });
}
