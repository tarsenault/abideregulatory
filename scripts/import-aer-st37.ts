// Loads the AER ST37 "List of Wells in Alberta" into AerWell.
//
//   npx tsx scripts/import-aer-st37.ts --file ST37.xlsx --release "ST37 2026-12"
//
// Download the Excel ZIP from https://www.aer.ca/data-and-performance-reports/statistical-reports/st37,
// unzip it, and pass the workbook (or a CSV export of it). Columns are found by
// name, so minor header changes between releases don't break the load; the
// script prints which header it used for each field. Needs DATABASE_URL.
import { createReadStream, readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { PrismaClient } from "@prisma/client";
import { parseCsv } from "../src/lib/well-import/parse";
import { parseLicence, parseUwi } from "../src/lib/well-import/normalize";
import { headerKey } from "../src/lib/well-import/template";

const FIELDS = {
  uwi: ["uwi", "uniquewellidentifier", "wellidentifier", "uwidisplayformat", "wellid"],
  licence: ["licencenumber", "licensenumber", "welllicencenumber", "welllicensenumber", "licence", "license", "licenceno", "licno"],
  licenseeCode: ["licenseecode", "licenseebacode", "licenseeid", "licenseeba"],
  licenseeName: ["licenseename", "licenseebaname", "licensee"],
  wellName: ["wellname"],
  status: ["wellstatus", "currentstatus", "status", "wellstatusmode", "mode"],
  fluid: ["fluid", "wellstatusfluid", "fluidtype"],
  lat: ["surfacelatitude", "surfacelat", "latitude", "lat"],
  lon: ["surfacelongitude", "surfacelong", "surfacelon", "longitude", "long", "lon"],
} as const;
type Field = keyof typeof FIELDS;

type Rec = {
  uwi: string; licenceNumber: string; licenseeCode: string | null; licenseeName: string | null;
  wellName: string | null; status: string | null; fluid: string | null; surfaceLat: number | null; surfaceLon: number | null;
};

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

function mapColumns(headers: string[]): Map<Field, number> {
  const keys = headers.map(headerKey);
  const out = new Map<Field, number>();
  for (const f of Object.keys(FIELDS) as Field[]) {
    for (const alias of FIELDS[f]) {
      const i = keys.indexOf(alias);
      if (i !== -1) {
        out.set(f, i);
        break;
      }
    }
  }
  return out;
}

const db = new PrismaClient();
const BATCH = 2500;

async function flush(batch: Rec[], release: string) {
  if (!batch.length) return;
  const cols = 11;
  const values: unknown[] = [];
  const tuples = batch.map((r, i) => {
    values.push(r.uwi, r.licenceNumber, r.licenseeCode, r.licenseeName, r.wellName, r.status, r.fluid, r.surfaceLat, r.surfaceLon, release, new Date());
    const b = i * cols;
    return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8}::float8,$${b + 9}::float8,$${b + 10},$${b + 11})`;
  });
  await db.$executeRawUnsafe(
    `INSERT INTO "AerWell" ("uwi","licenceNumber","licenseeCode","licenseeName","wellName","status","fluid","surfaceLat","surfaceLon","release","updatedAt")
     VALUES ${tuples.join(",")}
     ON CONFLICT ("uwi") DO UPDATE SET
       "licenceNumber"=EXCLUDED."licenceNumber","licenseeCode"=EXCLUDED."licenseeCode","licenseeName"=EXCLUDED."licenseeName",
       "wellName"=EXCLUDED."wellName","status"=EXCLUDED."status","fluid"=EXCLUDED."fluid",
       "surfaceLat"=EXCLUDED."surfaceLat","surfaceLon"=EXCLUDED."surfaceLon","release"=EXCLUDED."release","updatedAt"=EXCLUDED."updatedAt"`,
    ...values,
  );
}

async function main() {
  const file = arg("file");
  const release = arg("release");
  if (!file || !release) throw new Error('Required: --file <ST37.xlsx|.csv> --release "ST37 YYYY-MM"');

  let cols: Map<Field, number> | null = null;
  let batch: Rec[] = [];
  const seen = new Set<string>();
  let loaded = 0;
  let skipped = 0;
  const str = (v: unknown) => {
    if (v === null || v === undefined) return null;
    const s = (typeof v === "object" && v && "text" in v ? String((v as { text: unknown }).text) : String(v)).trim();
    return s || null;
  };
  const num = (v: unknown) => {
    const n = typeof v === "number" ? v : Number(str(v));
    return Number.isFinite(n) && n !== 0 ? n : null;
  };

  const onRow = async (cells: unknown[]) => {
    if (!cols) {
      const headers = cells.map((c) => str(c) ?? "");
      const m = mapColumns(headers);
      if (!m.has("uwi") || !m.has("licence")) return; // keep looking for the header row
      cols = m;
      for (const [f, i] of m) console.log(`  ${f.padEnd(13)} <- "${headers[i]}"`);
      return;
    }
    const c = cols;
    const get = (f: Field) => (c.has(f) ? cells[c.get(f)!] : null);
    const u = parseUwi(str(get("uwi")) ?? "");
    const l = parseLicence(str(get("licence")) ?? "");
    if ("error" in u || "error" in l || seen.has(u.uwi)) {
      skipped++;
      return;
    }
    seen.add(u.uwi);
    let lon = num(get("lon"));
    if (lon !== null && lon > 0) lon = -lon;
    batch.push({
      uwi: u.uwi,
      licenceNumber: l.licence,
      licenseeCode: str(get("licenseeCode")),
      licenseeName: str(get("licenseeName")),
      wellName: str(get("wellName")),
      status: str(get("status")),
      fluid: str(get("fluid")),
      surfaceLat: num(get("lat")),
      surfaceLon: lon,
    });
    if (batch.length >= BATCH) {
      await flush(batch, release);
      loaded += batch.length;
      batch = [];
      if (loaded % 50000 === 0) console.log(`  ${loaded.toLocaleString()} wellbores…`);
    }
  };

  console.log(`Reading ${file}`);
  if (file.toLowerCase().endsWith(".csv")) {
    for (const r of parseCsv(readFileSync(file, "utf8"))) await onRow(r);
  } else {
    const reader = new ExcelJS.stream.xlsx.WorkbookReader(createReadStream(file), { sharedStrings: "cache", worksheets: "emit" });
    for await (const ws of reader) {
      for await (const row of ws) await onRow((row.values as unknown[]).slice(1));
      if (cols) break; // first sheet with a recognisable header
    }
  }
  if (!cols) throw new Error("Couldn't find a header row with both a UWI and a licence number column.");
  await flush(batch, release);
  loaded += batch.length;

  // Wellbores no longer on the list are dropped only after a full load succeeds.
  const removed = await db.$executeRaw`DELETE FROM "AerWell" WHERE "release" <> ${release}`;
  await db.aerDatasetRelease.create({ data: { dataset: "ST37", release, rowCount: loaded, sourceFile: file.split("/").pop() } });
  console.log(`Loaded ${loaded.toLocaleString()} wellbores (${skipped.toLocaleString()} rows skipped, ${removed} stale removed) as ${release}.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
