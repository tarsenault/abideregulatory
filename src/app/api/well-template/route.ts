import ExcelJS from "exceljs";
import { requireSession } from "@/lib/auth";
import { TEMPLATE_COLUMNS } from "@/lib/well-import/template";

export async function GET(req: Request) {
  await requireSession();
  const format = new URL(req.url).searchParams.get("format") === "csv" ? "csv" : "xlsx";

  if (format === "csv") {
    const header = TEMPLATE_COLUMNS.map((c) => (/[",]/.test(c.header) ? `"${c.header.replace(/"/g, '""')}"` : c.header)).join(",");
    return new Response(`\uFEFF${header}\r\n`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="abide-well-template.csv"',
        "Cache-Control": "no-store",
      },
    });
  }

  const wb = new ExcelJS.Workbook();
  wb.creator = "Abide";
  const ws = wb.addWorksheet("Wells", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = TEMPLATE_COLUMNS.map((c) => ({ header: c.header, key: c.key, width: Math.max(16, c.header.length + 4) }));
  ws.getRow(1).font = { bold: true };
  const statusCol = TEMPLATE_COLUMNS.findIndex((c) => c.key === "status") + 1;
  const dateCol = TEMPLATE_COLUMNS.findIndex((c) => c.key === "inactiveSince") + 1;
  const licenceCol = TEMPLATE_COLUMNS.findIndex((c) => c.key === "licence") + 1;
  for (let r = 2; r <= 5001; r++) {
    ws.getCell(r, statusCol).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: ['"Active,Inactive,Suspended,Abandoned,Reclaimed"'],
    };
    ws.getCell(r, licenceCol).numFmt = "@";
    ws.getCell(r, dateCol).numFmt = "yyyy-mm-dd";
  }

  const help = wb.addWorksheet("Instructions");
  help.columns = [
    { header: "Column", key: "header", width: 34 },
    { header: "Required", key: "required", width: 10 },
    { header: "What to enter", key: "help", width: 70 },
    { header: "Example", key: "example", width: 26 },
  ];
  help.getRow(1).font = { bold: true };
  for (const c of TEMPLATE_COLUMNS) help.addRow({ ...c, required: c.required ? "Yes" : "No" });
  help.addRow({});
  help.addRow({ header: "Fill in the Wells sheet, one well per row. Licence number or UWI is required; both is best." });
  help.addRow({ header: "Each row is matched to the AER ST37 well list before anything is added to your inventory." });

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="abide-well-template.xlsx"',
      "Cache-Control": "no-store",
    },
  });
}
