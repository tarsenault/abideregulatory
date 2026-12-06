import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { db } from "@/lib/db";
import { analyseWells, CLOSURE_QUOTA_FACTS } from "@/lib/liability";
import { pdfSafe } from "@/lib/pdf-text";
import { kindLabel } from "@/lib/documents/kinds";
import { MERGEABLE_TYPES } from "@/lib/documents/server";

// Everything the portal records about one well, gathered for an auditor or an
// AER inspection. Read-only: building a pack never changes data.
export async function loadAuditPack(tenantId: string, wellId: string) {
  const well = await db.well.findFirst({ where: { id: wellId, tenantId } });
  if (!well) return null;

  const [tenant, peers, aer, latestRelease, planLines, uploadRows, documents] = await Promise.all([
    db.tenant.findUnique({ where: { id: tenantId }, select: { name: true } }),
    // Priority is relative to the largest liability in the inventory, so score
    // against the same set of wells the inventory page shows.
    db.well.findMany({ where: { tenantId }, orderBy: [{ licenceNumber: "asc" }], take: 500 }),
    well.uwi
      ? db.aerWell.findUnique({ where: { uwi: well.uwi } })
      : db.aerWell.findFirst({ where: { licenceNumber: well.licenceNumber }, orderBy: { uwi: "asc" } }),
    db.aerDatasetRelease.findFirst({ where: { dataset: "ST37" }, orderBy: { loadedAt: "desc" } }),
    db.closurePlanLine.findMany({
      where: { tenantId, wellId },
      include: { plan: { select: { name: true, kind: true } } },
      orderBy: [{ plannedYear: "asc" }],
    }),
    db.uploadRow.findMany({
      where: { tenantId, wellId },
      include: {
        upload: {
          select: { filename: true, uploadedAt: true, uploadedByUserId: true, status: true, aerRelease: true, committedAt: true },
        },
      },
      orderBy: [{ upload: { uploadedAt: "asc" } }],
    }),
    db.wellDocument.findMany({
      where: { tenantId, wellId },
      orderBy: [{ documentDate: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        kind: true,
        title: true,
        documentDate: true,
        filename: true,
        contentType: true,
        sizeBytes: true,
        blobPathname: true,
        uploadedByEmail: true,
        createdAt: true,
      },
    }),
  ]);

  const pool = peers.some((p) => p.id === well.id) ? peers : [...peers, well];
  const analysis = analyseWells(pool).find((a) => a.id === well.id)!;

  const uploaderIds = [...new Set(uploadRows.map((r) => r.upload.uploadedByUserId).filter((v): v is string => !!v))];
  const uploaders = uploaderIds.length
    ? await db.user.findMany({ where: { id: { in: uploaderIds } }, select: { id: true, email: true } })
    : [];
  const emailById = new Map(uploaders.map((u) => [u.id, u.email]));

  return {
    tenantName: tenant?.name ?? "",
    well,
    analysis,
    aer,
    latestRelease,
    planLines,
    documents,
    history: uploadRows.map((r) => ({
      uploadedAt: r.upload.uploadedAt,
      committedAt: r.upload.committedAt,
      filename: r.upload.filename,
      uploadedBy: r.upload.uploadedByUserId ? (emailById.get(r.upload.uploadedByUserId) ?? "unknown user") : "system",
      rowNumber: r.rowNumber,
      decision: r.decision,
      match: r.match,
      matchReason: r.matchReason,
      warnings: r.warnings,
      aerRelease: r.upload.aerRelease,
    })),
  };
}

export type AuditPack = NonNullable<Awaited<ReturnType<typeof loadAuditPack>>>;

const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "-");
const money = (n: number | null) => (n === null ? "-" : `$${Math.round(n).toLocaleString("en-CA")}`);
const centsToMoney = (c: bigint | null) => money(c === null ? null : Number(c) / 100);
const lower = (s: string) => s.toLowerCase().replace(/_/g, " ");

const COST_SOURCE: Record<string, string> = {
  AER_OFFICIAL: "AER official",
  AER_DERIVED: "AER-derived",
  OPERATOR_ASSUMPTION: "Operator assumption",
  MODEL: "Model",
};

// files: document id -> file bytes, or the reason the file couldn't be fetched.
export async function buildAuditPackPdf(
  pack: AuditPack,
  generatedBy: string,
  now = new Date(),
  files: Map<string, Uint8Array | string> = new Map(),
) {
  const { well, analysis: a, aer, latestRelease } = pack;
  const pdf = await PDFDocument.create();
  pdf.setTitle(pdfSafe(`Well audit pack - ${well.licenceNumber}`));
  pdf.setProducer("Abide");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.06, 0.07, 0.07);
  const muted = rgb(0.36, 0.41, 0.45);
  const flag = rgb(0.6, 0.23, 0.12);
  const rule = rgb(0.85, 0.85, 0.83);
  const W = 612;
  const H = 792;
  const M = 48;
  const bottom = M + 28;

  // Parse attachments up front so section 7 can say which ones made it in.
  type Attachment = { n: number; title: string; pages?: PDFPage[]; image?: PDFImage };
  const attachments: Attachment[] = [];
  const inPack = new Map<string, string>();
  for (const d of pack.documents) {
    if (!MERGEABLE_TYPES.has(d.contentType)) {
      inPack.set(d.id, "Listed only; download from the portal");
      continue;
    }
    const f = files.get(d.id);
    if (f === undefined || typeof f === "string") {
      inPack.set(d.id, `Not included: ${f ?? "file not fetched"}`);
      continue;
    }
    try {
      const n = attachments.length + 1;
      if (d.contentType === "application/pdf") {
        const src = await PDFDocument.load(f, { updateMetadata: false });
        attachments.push({ n, title: d.title, pages: await pdf.copyPages(src, src.getPageIndices()) });
      } else {
        const image = d.contentType === "image/png" ? await pdf.embedPng(f) : await pdf.embedJpg(f);
        attachments.push({ n, title: d.title, image });
      }
      inPack.set(d.id, `Attachment ${n}`);
    } catch {
      inPack.set(d.id, "Not included: password-protected or unreadable; download from the portal");
    }
  }

  let page: PDFPage = pdf.addPage([W, H]);
  let y = H - M;

  const ensure = (h: number) => {
    if (y - h < bottom) {
      page = pdf.addPage([W, H]);
      y = H - M;
    }
  };
  const draw = (s: string, x: number, size: number, f: PDFFont = font, color = ink) =>
    page.drawText(pdfSafe(s), { x, y, size, font: f, color });
  const wrap = (raw: string, width: number, size: number, f: PDFFont = font) => {
    const lines: string[] = [];
    for (const para of pdfSafe(raw).split("\n")) {
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (f.widthOfTextAtSize(next, size) > width && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    return lines;
  };
  const para = (s: string, size = 9, color = muted, x = M, width = W - 2 * M) => {
    for (const line of wrap(s, width, size)) {
      ensure(size + 4);
      draw(line, x, size, font, color);
      y -= size + 4;
    }
  };
  const section = (title: string) => {
    ensure(48);
    y -= 14;
    page.drawLine({ start: { x: M, y: y + 12 }, end: { x: W - M, y: y + 12 }, thickness: 0.5, color: rule });
    draw(title, M, 11, bold);
    y -= 18;
  };
  const LABEL_W = 170;
  const kv = (label: string, value: string, warn = false) => {
    const lines = wrap(value || "-", W - 2 * M - LABEL_W, 9);
    ensure(lines.length * 13);
    draw(label, M, 9, font, muted);
    lines.forEach((l, i) => {
      page.drawText(l, { x: M + LABEL_W, y: y - i * 13, size: 9, font, color: warn ? flag : ink });
    });
    y -= lines.length * 13 + 2;
  };
  const table = (cols: { h: string; w: number }[], rows: string[][]) => {
    const header = () => {
      ensure(20);
      page.drawRectangle({ x: M - 4, y: y - 4, width: W - 2 * M + 8, height: 16, color: rgb(0.93, 0.93, 0.91) });
      let x = M;
      for (const c of cols) {
        draw(c.h, x, 8, bold, muted);
        x += c.w;
      }
      y -= 18;
    };
    header();
    for (const r of rows) {
      const cells = r.map((v, i) => wrap(v || "-", cols[i]!.w - 8, 8));
      const h = Math.max(...cells.map((c) => c.length)) * 11 + 3;
      if (y - h < bottom) {
        page = pdf.addPage([W, H]);
        y = H - M;
        header();
      }
      let x = M;
      cells.forEach((lines, i) => {
        lines.forEach((l, j) => page.drawText(l, { x, y: y - j * 11, size: 8, font, color: ink }));
        x += cols[i]!.w;
      });
      y -= h;
    }
  };

  // Header
  draw("Well audit pack", M, 22, bold);
  y -= 22;
  draw(`${pack.tenantName}  |  Licence ${well.licenceNumber}${well.uwi ? `  |  UWI ${well.uwi}` : ""}`, M, 10, font, muted);
  y -= 14;
  draw(`Generated ${now.toISOString().replace("T", " ").slice(0, 16)} UTC by ${generatedBy}`, M, 9, font, muted);
  y -= 8;

  section("1. Well record (as held in the portal)");
  kv("Licence number", well.licenceNumber);
  kv("UWI", well.uwi ?? "Not recorded");
  kv("Status", lower(well.status));
  kv("Inactive since", day(well.inactiveSince));
  kv("Time inactive", a.inactiveYears === null ? "-" : `${a.inactiveYears.toFixed(1)} years`);
  kv(
    "Surface location",
    well.surfaceLat !== null && well.surfaceLon !== null
      ? `${well.surfaceLat.toFixed(5)}, ${well.surfaceLon.toFixed(5)}`
      : "Not recorded",
  );
  kv("Record created", day(well.createdAt));
  kv("Last updated", day(well.updatedAt));

  section("2. AER public record (ST37 List of Wells)");
  kv("Match confidence", a.match === "NOT_RUN" ? "Not run" : lower(a.match), a.match === "NO_MATCH" && !a.reviewedAt);
  kv("Matched on", day(well.aerMatchedAt));
  if (aer) {
    kv("AER UWI", aer.uwi);
    kv("AER licence", aer.licenceNumber);
    kv("Licensee", [aer.licenseeName, aer.licenseeCode ? `(${aer.licenseeCode})` : ""].filter(Boolean).join(" ") || "-");
    kv("Well name", aer.wellName ?? "-");
    kv("AER status (as published)", aer.status ?? "-");
    kv("Fluid", aer.fluid ?? "-");
    const stale = latestRelease && aer.release !== latestRelease.release;
    kv("Source release", stale ? `${aer.release} (latest loaded is ${latestRelease.release})` : aer.release, !!stale);
  } else {
    kv(
      "AER record",
      latestRelease
        ? `Not found in the latest ST37 release loaded (${latestRelease.release}). Confirm the licence and UWI with the AER.`
        : "No ST37 release has been loaded into the portal.",
      true,
    );
  }
  if (a.reconRunAt) kv("Reconciliation run", day(new Date(a.reconRunAt)));
  if (a.suggestion) kv("Suggested correction", a.suggestion);
  if (a.reviewedAt) kv("Reviewed", day(new Date(a.reviewedAt)));

  section("3. Liability figures");
  para("Four figures are kept separate and never combined. Only the AER official figure is published by the AER.");
  y -= 4;
  kv("AER official (Directive 011)", centsToMoney(well.aerOfficialLiabilityCents));
  kv(`AER-derived${a.derivedIsDemo ? " (demo, illustrative)" : ""}`, money(a.derivedDollars));
  kv("Operator assumption", money(a.operatorDollars));
  kv(
    "Gap (AER-derived minus operator)",
    a.gapDollars === null
      ? "-"
      : `${a.gapDollars > 0 ? "+" : a.gapDollars < 0 ? "-" : ""}${money(Math.abs(a.gapDollars))}${a.gapPct !== null ? ` (${a.gapPct > 0 ? "+" : ""}${a.gapPct.toFixed(1)}%)` : ""}`,
    a.underEstimated,
  );
  kv("Planning cost used", money(a.planningCostDollars));

  section("4. Closure priority and AER requirement");
  kv("Priority score", `${a.priority} of 100 (${a.priorityBand.toLowerCase()})`);
  kv("What the AER requires", a.requirement.label);
  para(a.requirement.detail, 9, muted, M + LABEL_W, W - 2 * M - LABEL_W);

  section("5. Closure planning");
  if (pack.planLines.length === 0) {
    para("This well is not in any closure plan.");
  } else {
    table(
      [
        { h: "Plan", w: 200 },
        { h: "Year", w: 60 },
        { h: "Planned cost", w: 110 },
        { h: "Cost basis", w: 146 },
      ],
      pack.planLines.map((l) => [
        l.plan.name,
        String(l.plannedYear),
        centsToMoney(l.plannedCostCents),
        COST_SOURCE[l.costSource] ?? l.costSource,
      ]),
    );
  }

  section("6. Record history");
  if (pack.history.length === 0) {
    para("No uploads are linked to this well. It may have been added before upload tracking or by an administrator.");
  } else {
    table(
      [
        { h: "Uploaded", w: 66 },
        { h: "File (row)", w: 140 },
        { h: "By", w: 120 },
        { h: "Decision", w: 60 },
        { h: "Match / notes", w: 130 },
      ],
      pack.history.map((h) => [
        day(h.uploadedAt),
        `${h.filename} (row ${h.rowNumber})`,
        h.uploadedBy,
        lower(h.decision),
        [lower(h.match), h.matchReason, ...h.warnings].filter(Boolean).join("; "),
      ]),
    );
  }

  section("7. Supporting documents");
  if (pack.documents.length === 0) {
    para(
      "No documents are attached to this well in the portal. Add inspection records, field reports, photos, corrective actions and AER correspondence on the well's Documents page, or attach them from your own records before submitting this pack.",
    );
  } else {
    table(
      [
        { h: "Dated", w: 62 },
        { h: "Kind", w: 88 },
        { h: "Title (file)", w: 160 },
        { h: "Added by", w: 110 },
        { h: "In this pack", w: 96 },
      ],
      pack.documents.map((d) => [
        day(d.documentDate),
        kindLabel(d.kind),
        `${d.title}${d.title === d.filename ? "" : ` (${d.filename})`}`,
        `${d.uploadedByEmail}, ${day(d.createdAt)}`,
        inPack.get(d.id) ?? "-",
      ]),
    );
    y -= 4;
    para(
      "PDFs and images are appended after the notes as numbered attachments. Word and Excel files are listed only. Anything not attached in the portal must be added from your own records.",
    );
  }

  section("Notes");
  para(
    a.derivedIsDemo
      ? "Demo AER-derived figures are illustrative and must not be presented as AER-published liability."
      : "AER-derived figures apply the AER methodology to public inputs; they are not AER-official figures.",
    8,
  );
  para(
    `Directive 088: ${CLOSURE_QUOTA_FACTS.year} industry closure quota ${CLOSURE_QUOTA_FACTS.industryQuota}; report closure spend in OneStop by ${CLOSURE_QUOTA_FACTS.reportBy}. Directive 013: inactive wells must be suspended to the requirements of their risk category. Checked against AER guidance ${CLOSURE_QUOTA_FACTS.checked}; confirm against the current directives before filing.`,
    8,
  );

  const labels = new Map<PDFPage, string>();
  const short = (t: string) => (t.length > 60 ? `${t.slice(0, 57)}...` : t);
  for (const att of attachments) {
    const label = `Attachment ${att.n}: ${short(att.title)}`;
    if (att.pages) {
      for (const p of att.pages) {
        pdf.addPage(p);
        labels.set(p, label);
      }
    } else if (att.image) {
      const p = pdf.addPage([W, H]);
      p.drawText(pdfSafe(label), { x: M, y: H - M, size: 11, font: bold, color: ink });
      const scale = Math.min((W - 2 * M) / att.image.width, (H - 2 * M - 40) / att.image.height, 1);
      const w = att.image.width * scale;
      const h = att.image.height * scale;
      p.drawImage(att.image, { x: (W - w) / 2, y: H - M - 24 - h, width: w, height: h });
      labels.set(p, label);
    }
  }

  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const label = labels.get(p);
    const footer = pdfSafe(
      `Abide well audit pack  |  Licence ${well.licenceNumber}${label ? `  |  ${label}` : ""}  |  Page ${i + 1} of ${pages.length}`,
    );
    p.drawText(footer, { x: M, y: Math.max(12, M - 8), size: 7.5, font, color: muted });
  });

  return pdf.save();
}

