import { z } from "zod";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { db } from "@/lib/db";
import { getTenantContext } from "@/lib/tenant";
import { analyseWells, CLOSURE_QUOTA_FACTS, type WellAnalysis } from "@/lib/liability";

const query = z.object({
  format: z.enum(["pdf", "csv"]),
  ids: z
    .string()
    .min(1)
    .transform((s) => s.split(","))
    .pipe(z.array(z.string().regex(/^[a-z0-9]{1,64}$/i)).min(1).max(500)),
  budget: z.coerce.number().min(0).max(1e11).default(0),
});

const money = (n: number | null) => (n === null ? "" : `$${Math.round(n).toLocaleString("en-CA")}`);
const years = (y: number | null) => (y === null ? "" : `${y.toFixed(1)} yrs`);

// Cells that start with = + - @ are read as formulas by spreadsheets, so they get a
// leading quote. Real numbers are exempt so negative gaps still sum in Excel.
function csvCell(v: string | number | null) {
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  const s = v === null ? "" : v;
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

// The built-in Helvetica only encodes WinAnsi; anything else (CJK, macrons, the
// Unicode minus) makes pdf-lib throw, so map lookalikes and strip accents.
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
function pdfSafe(s: string) {
  return Array.from(s.replace(/\u2212/g, "-"))
    .map((ch) => {
      const c = ch.codePointAt(0)!;
      if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_ANSI_EXTRA.has(ch)) return ch;
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return base && base.codePointAt(0)! <= 0x7e ? base : "?";
    })
    .join("");
}

function totalsOf(rows: WellAnalysis[]) {
  const sum = (f: (r: WellAnalysis) => number | null) => rows.reduce((a, r) => a + (f(r) ?? 0), 0);
  return {
    operator: sum((r) => r.operatorDollars),
    derived: sum((r) => r.derivedDollars),
    cost: sum((r) => r.planningCostDollars),
    demo: rows.some((r) => r.derivedIsDemo),
  };
}

function buildCsv(tenantName: string, rows: WellAnalysis[], budget: number) {
  const t = totalsOf(rows);
  const lines: (string | number | null)[][] = [
    ["Abide closure plan summary"],
    ["Tenant", tenantName],
    ["Generated", new Date().toISOString()],
    ["Budget", money(budget)],
    ["Planning cost", money(t.cost)],
    [budget - t.cost < 0 ? "Over budget" : "Budget remaining", money(Math.abs(budget - t.cost))],
    ["Operator-estimated liability removed", money(t.operator)],
    [`AER-derived liability removed${t.demo ? " (demo figures)" : ""}`, money(t.derived)],
    [],
    [
      "Licence",
      "UWI",
      "Status",
      "Inactive years",
      "Operator estimate (operator assumption)",
      "AER-derived",
      "AER-derived source",
      "Gap (AER-derived minus operator)",
      "Gap %",
      "Planning cost",
      "Priority",
      "AER requirement",
    ],
    ...rows.map((r) => [
      r.licenceNumber,
      r.uwi,
      r.status,
      r.inactiveYears === null ? null : Number(r.inactiveYears.toFixed(1)),
      r.operatorDollars,
      r.derivedDollars,
      r.derivedDollars === null ? "" : r.derivedIsDemo ? "Demo (illustrative)" : "AER-derived",
      r.gapDollars,
      r.gapPct === null ? null : Number(r.gapPct.toFixed(1)),
      r.planningCostDollars,
      `${r.priority} ${r.priorityBand}`,
      r.requirement.label,
    ]),
    [],
    [
      t.demo
        ? "Demo AER-derived figures are illustrative and must not be presented as AER-published liability."
        : "AER-derived figures use the AER methodology on public inputs; they are not AER-official figures.",
    ],
  ];
  return lines.map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

async function buildPdf(tenantName: string, rows: WellAnalysis[], budget: number) {
  const t = totalsOf(rows);
  const pdf = await PDFDocument.create();
  pdf.setTitle(pdfSafe(`Closure plan summary - ${tenantName}`));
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
  const text = (s: string, x: number, size = 9, f: PDFFont = font, color = ink) =>
    page.drawText(pdfSafe(s), { x, y, size, font: f, color });
  const fit = (raw: string, width: number, size = 8) => {
    const s = pdfSafe(raw);
    let out = s;
    while (out.length > 1 && font.widthOfTextAtSize(out, size) > width) out = out.slice(0, -1);
    return out === s ? s : out.slice(0, -1) + "...";
  };

  text("Closure plan summary", M, 20, bold);
  y -= 18;
  text(`${tenantName}  |  Generated ${new Date().toISOString().slice(0, 10)}  |  ${rows.length} wells`, M, 9, font, muted);
  y -= 30;

  const remaining = budget - t.cost;
  const kpis: [string, string, boolean][] = [
    ["Budget", money(budget), false],
    ["Planning cost", money(t.cost), false],
    [remaining < 0 ? "Over budget" : "Budget remaining", money(Math.abs(remaining)), remaining < 0],
    ["Operator-estimated removed", money(t.operator), false],
    [`AER-derived removed${t.demo ? " (demo)" : ""}`, money(t.derived), false],
  ];
  const colW = (W - 2 * M) / kpis.length;
  kpis.forEach(([label, value, warn], i) => {
    page.drawText(label, { x: M + i * colW, y, size: 8, font, color: muted });
    page.drawText(value, { x: M + i * colW, y: y - 18, size: 15, font: bold, color: warn ? flag : ink });
  });
  y -= 48;

  const cols = [
    { h: "Licence", w: 52 },
    { h: "UWI", w: 104 },
    { h: "Status", w: 58 },
    { h: "Inactive", w: 50 },
    { h: "Operator est.", w: 68, right: true },
    { h: "AER-derived", w: 68, right: true },
    { h: "Gap", w: 60, right: true },
    { h: "Plan cost", w: 64, right: true },
    { h: "Priority", w: 54 },
    { h: "AER requirement", w: 134 },
  ];
  const header = () => {
    let x = M;
    page.drawRectangle({ x: M - 4, y: y - 4, width: W - 2 * M + 8, height: 16, color: rgb(0.91, 0.91, 0.89) });
    cols.forEach((c) => {
      page.drawText(c.h, { x, y, size: 8, font: bold, color: muted });
      x += c.w;
    });
    y -= 18;
  };
  header();

  for (const r of rows) {
    if (y < M + 50) {
      page = pdf.addPage([W, H]);
      y = H - M;
      header();
    }
    const cells = [
      r.licenceNumber,
      r.uwi ?? "",
      r.status.toLowerCase(),
      years(r.inactiveYears),
      money(r.operatorDollars),
      money(r.derivedDollars) + (r.derivedIsDemo ? "*" : ""),
      r.gapDollars === null ? "" : `${r.gapDollars > 0 ? "+" : r.gapDollars < 0 ? "-" : ""}${money(Math.abs(r.gapDollars))}`,
      money(r.planningCostDollars),
      `${r.priority} ${r.priorityBand.toLowerCase()}`,
      r.requirement.label,
    ];
    let x = M;
    cols.forEach((c, i) => {
      const s = fit(cells[i] ?? "", c.w - 6);
      const width = font.widthOfTextAtSize(s, 8);
      page.drawText(s, {
        x: c.right ? x + c.w - 8 - width : x,
        y,
        size: 8,
        font,
        color: i === 6 && r.underEstimated ? flag : ink,
      });
      x += c.w;
    });
    y -= 14;
  }

  y -= 14;
  const notes = [
    "Gap = AER-derived minus operator estimate; red means your estimate is below the AER-derived figure.",
    "Planning cost uses the larger of the operator estimate and the AER-derived figure for each well.",
    t.demo
      ? "* Demo figure: illustrative only. Not AER-published liability and not for regulatory filing."
      : "AER-derived figures use the AER methodology on public inputs; they are not AER-official figures.",
    `Directive 088: ${CLOSURE_QUOTA_FACTS.year} industry closure quota ${CLOSURE_QUOTA_FACTS.industryQuota}, allocated by inactive liability; report spend in OneStop by ${CLOSURE_QUOTA_FACTS.reportBy}. Suspension costs do not count.`,
    `Directive 013: inactive wells must be suspended to the requirements of their risk category. Checked ${CLOSURE_QUOTA_FACTS.checked}.`,
  ];
  for (const n of notes) {
    if (y < M) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
    text(n, M, 8, font, muted);
    y -= 12;
  }

  return pdf.save();
}

export async function GET(request: Request) {
  const ctx = await getTenantContext();
  const url = new URL(request.url);
  const parsed = query.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return Response.json({ error: "Select at least one well and a valid budget." }, { status: 400 });
  }
  const { format, ids, budget } = parsed.data;

  const [tenant, wells] = await Promise.all([
    db.tenant.findUnique({ where: { id: ctx.tenantId }, select: { name: true } }),
    db.well.findMany({ where: { tenantId: ctx.tenantId, id: { in: ids } } }),
  ]);
  if (wells.length === 0) {
    return Response.json({ error: "No matching wells." }, { status: 404 });
  }

  const rows = analyseWells(wells).sort((a, b) => b.priority - a.priority);
  const tenantName = tenant?.name ?? ctx.tenantSlug;
  const stamp = new Date().toISOString().slice(0, 10);
  const base = `abide-closure-plan-${ctx.tenantSlug}-${stamp}`.replace(/[^a-z0-9-]/gi, "");

  if (format === "csv") {
    return new Response(buildCsv(tenantName, rows, budget), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const bytes = await buildPdf(tenantName, rows, budget);
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${base}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
