// Reads an uploaded CSV or XLSX into header + cell rows.

import ExcelJS from "exceljs";

export type Cell = string | number | Date | null;
export type Sheet = { headers: string[]; rows: { rowNumber: number; cells: Cell[] }[] };

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_UPLOAD_ROWS = 5000;

export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(field);
      out.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length) {
    row.push(field);
    out.push(row);
  }
  return out;
}

function cellValue(v: ExcelJS.CellValue): Cell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v === "number") return v;
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return String(v);
  if (typeof v === "object") {
    if ("result" in v) return cellValue(v.result as ExcelJS.CellValue);
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("text" in v) return String(v.text);
    if ("error" in v) return null;
  }
  return String(v);
}

const blank = (c: Cell) => c === null || (typeof c === "string" && c.trim() === "");

export async function readSheet(file: { name: string; bytes: ArrayBuffer }): Promise<Sheet | { error: string }> {
  const name = file.name.toLowerCase();
  let grid: { rowNumber: number; cells: Cell[] }[] = [];

  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    const text = new TextDecoder("utf-8").decode(file.bytes);
    grid = parseCsv(text).map((cells, i) => ({ rowNumber: i + 1, cells }));
  } else if (name.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    try {
      await wb.xlsx.load(file.bytes);
    } catch {
      return { error: "That file couldn't be opened as an Excel workbook. Save it as .xlsx or .csv and try again." };
    }
    const ws = wb.getWorksheet("Wells") ?? wb.worksheets[0];
    if (!ws) return { error: "The workbook has no sheets." };
    ws.eachRow({ includeEmpty: false }, (r, rowNumber) => {
      const values = r.values as ExcelJS.CellValue[];
      grid.push({ rowNumber, cells: values.slice(1).map(cellValue) });
    });
  } else {
    return { error: "Upload a .xlsx or .csv file. Older .xls files need to be saved as .xlsx first." };
  }

  const headerIdx = grid.findIndex((r) => r.cells.some((c) => !blank(c)));
  if (headerIdx === -1) return { error: "The file is empty." };
  const headers = grid[headerIdx]!.cells.map((c) => (c === null ? "" : String(c).trim()));
  const rows = grid.slice(headerIdx + 1).filter((r) => r.cells.some((c) => !blank(c)));
  if (rows.length === 0) return { error: "The file has a header row but no wells under it." };
  if (rows.length > MAX_UPLOAD_ROWS) {
    return { error: `The file has ${rows.length} wells; the limit per upload is ${MAX_UPLOAD_ROWS}. Split it into smaller files.` };
  }
  return { headers, rows };
}
