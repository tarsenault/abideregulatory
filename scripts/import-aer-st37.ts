// Loads the AER ST37 "List of Wells in Alberta" into AerWell.
//
// Current AER release (Excel ZIP with a V2 folder of four workbooks):
//   npx tsx scripts/import-aer-st37.ts --dir ./V2 --release "ST37 2026-12"
// Older single-sheet release, or a CSV export:
//   npx tsx scripts/import-aer-st37.ts --file ST37.xlsx --release "ST37 2026-12"
//
// Download the Excel ZIP from https://www.aer.ca/data-and-performance-reports/statistical-reports/st37
// and unzip it. Columns are found by name, so minor header changes between
// releases don't break the load; the script prints which header it used for
// each field. Needs DATABASE_URL.
import { createReadStream, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { PrismaClient } from "@prisma/client";
import { parseCsv } from "../src/lib/well-import/parse";
import { parseLicence, parseUwi } from "../src/lib/well-import/normalize";
import { headerKey } from "../src/lib/well-import/template";

type Aliases = Record<string, readonly string[]>;

const SINGLE = {
  uwi: ["uwi", "uniquewellidentifier", "wellidentifier", "uwidisplayformat", "wellid", "uwilabel"],
  licence: ["licencenumber", "licensenumber", "welllicencenumber", "welllicensenumber", "licence", "license", "licenceno", "licno"],
  licenseeCode: ["licenseecode", "licenseebacode", "licenseebaid", "licenseeid", "licenseeba"],
  licenseeName: ["licenseename", "licenseebaname", "licensee"],
  wellName: ["wellname"],
  status: ["wellstatus", "currentstatus", "status", "wellstatusmode", "statusmode", "mode"],
  fluid: ["fluid", "wellstatusfluid", "statusfluid", "fluidtype"],
  lat: ["surfacelatitude", "surfacelat", "shactuallatitude", "latitude", "lat"],
  lon: ["surfacelongitude", "surfacelong", "surfacelon", "shactuallongitude", "longitude", "long", "lon"],
} as const;

// V2 layout: one workbook per table.
const SH = { licence: ["welllicencenumber"], lat: ["shactuallatitude"], lon: ["shactuallongitude"] } as const;
const PS = {
  uwi: ["prodstringuwi"],
  licence: ["welllicencenumber"],
  licenseeCode: ["licenseebaid"],
  licenseeName: ["licensee"],
  wellName: ["wellname"],
  mode: ["statusmode"],
  type: ["statustype"],
  fluid: ["statusfluid"],
} as const;
const BH = {
  uwi: ["welluwi"],
  licence: ["welllicencenumber"],
  licenseeCode: ["licenseebaid"],
  licenseeName: ["licensee"],
  wellName: ["wellname"],
  licenceStatus: ["licencestatus"],
} as const;

type Rec = {
  uwi: string; licenceNumber: string; licenseeCode: string | null; licenseeName: string | null;
  wellName: string | null; status: string | null; fluid: string | null; surfaceLat: number | null; surfaceLon: number | null;
};

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

const str = (v: unknown) => {
  if (v === null || v === undefined) return null;
  const s = (typeof v === "object" && v && "text" in v ? String((v as { text: unknown }).text) : String(v)).trim();
  return s || null;
};
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(str(v));
  return Number.isFinite(n) && n !== 0 ? n : null;
};
// The AER writes "Not Applicable" in unused status columns.
const text = (v: unknown) => {
  const s = str(v);
  return s && !/^not applicable$/i.test(s) ? s : null;
};
const west = (v: number | null) => (v !== null && v > 0 ? -v : v);

function mapColumns<A extends Aliases>(headers: string[], aliases: A): Map<keyof A, number> {
  const keys = headers.map(headerKey);
  const out = new Map<keyof A, number>();
  for (const f of Object.keys(aliases) as (keyof A)[]) {
    for (const alias of aliases[f]!) {
      const i = keys.indexOf(alias);
      if (i !== -1) {
        out.set(f, i);
        break;
      }
    }
  }
  return out;
}

async function* rawRows(file: string): AsyncGenerator<unknown[]> {
  if (file.toLowerCase().endsWith(".csv")) {
    for (const r of parseCsv(readFileSync(file, "utf8"))) yield r;
    return;
  }
  const reader = new ExcelJS.stream.xlsx.WorkbookReader(createReadStream(file), { sharedStrings: "cache", worksheets: "emit" });
  for await (const ws of reader) {
    for await (const row of ws) yield (row.values as unknown[]).slice(1);
    return; // ST37 workbooks hold one sheet each
  }
}

// Yields a getter per data row once a header row with the required columns is found.
async function* rows<A extends Aliases>(file: string, aliases: A, required: (keyof A)[]) {
  let cols: Map<keyof A, number> | null = null;
  let n = 0;
  console.log(`Reading ${file}`);
  for await (const cells of rawRows(file)) {
    if (!cols) {
      const headers = cells.map((c) => str(c) ?? "");
      const m = mapColumns(headers, aliases);
      if (!required.every((f) => m.has(f))) continue;
      cols = m;
      for (const [f, i] of m) console.log(`  ${String(f).padEnd(13)} <- "${headers[i]}"`);
      continue;
    }
    const c = cols;
    yield (f: keyof A) => (c.has(f) ? cells[c.get(f)!] : null);
    if (++n % 200000 === 0) console.log(`  ${n.toLocaleString()} rows…`);
  }
  if (!cols) throw new Error(`${file}: no header row with ${required.join(" + ")} columns.`);
  console.log(`  ${n.toLocaleString()} rows read`);
}

const db = new PrismaClient();
const BATCH = 500;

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

class Writer {
  batch: Rec[] = [];
  loaded = 0;
  constructor(private release: string) {}
  async push(r: Rec) {
    this.batch.push(r);
    if (this.batch.length >= BATCH) await this.drain();
  }
  async drain() {
    await flush(this.batch, this.release);
    this.loaded += this.batch.length;
    if (this.batch.length && this.loaded % 50000 < BATCH) console.log(`  ${this.loaded.toLocaleString()} wellbores written…`);
    this.batch = [];
  }
}

async function loadSingle(file: string, w: Writer) {
  const seen = new Set<string>();
  let skipped = 0;
  for await (const get of rows(file, SINGLE, ["uwi", "licence"])) {
    const u = parseUwi(str(get("uwi")) ?? "");
    const l = parseLicence(str(get("licence")) ?? "");
    if ("error" in u || "error" in l || seen.has(u.uwi)) {
      skipped++;
      continue;
    }
    seen.add(u.uwi);
    await w.push({
      uwi: u.uwi, licenceNumber: l.licence, licenseeCode: str(get("licenseeCode")), licenseeName: str(get("licenseeName")),
      wellName: str(get("wellName")), status: text(get("status")), fluid: text(get("fluid")),
      surfaceLat: num(get("lat")), surfaceLon: west(num(get("lon"))),
    });
  }
  return skipped;
}

async function loadV2(dir: string, w: Writer) {
  const files = readdirSync(dir).filter((f) => /\.(xlsx|csv)$/i.test(f));
  const pick = (re: RegExp) => {
    const f = files.find((x) => re.test(x));
    if (!f) throw new Error(`${dir}: no file matching ${re} (found ${files.join(", ")})`);
    return join(dir, f);
  };
  const shFile = pick(/_SH\./i);
  const psFile = pick(/production.?strings/i);
  const bhFile = pick(/_BH\./i);

  const coords = new Map<string, [number, number]>();
  for await (const get of rows(shFile, SH, ["licence", "lat", "lon"])) {
    const l = parseLicence(str(get("licence")) ?? "");
    const lat = num(get("lat"));
    const lon = west(num(get("lon")));
    if (!("error" in l) && lat !== null && lon !== null) coords.set(l.licence, [lat, lon]);
  }

  // A wellbore can have several production strings; the first status seen wins.
  type Ps = { licence: string; licenseeCode: string | null; licenseeName: string | null; wellName: string | null; status: string | null; fluid: string | null };
  const strings = new Map<string, Ps>();
  for await (const get of rows(psFile, PS, ["uwi", "licence"])) {
    const u = parseUwi(str(get("uwi")) ?? "");
    const l = parseLicence(str(get("licence")) ?? "");
    if ("error" in u || "error" in l || strings.has(u.uwi)) continue;
    strings.set(u.uwi, {
      licence: l.licence, licenseeCode: str(get("licenseeCode")), licenseeName: str(get("licenseeName")),
      wellName: str(get("wellName")), status: text(get("mode")) ?? text(get("type")), fluid: text(get("fluid")),
    });
  }

  const seen = new Set<string>();
  let skipped = 0;
  for await (const get of rows(bhFile, BH, ["uwi", "licence"])) {
    const u = parseUwi(str(get("uwi")) ?? "");
    const l = parseLicence(str(get("licence")) ?? "");
    if ("error" in u || "error" in l || seen.has(u.uwi)) {
      skipped++;
      continue;
    }
    seen.add(u.uwi);
    const ps = strings.get(u.uwi);
    const xy = coords.get(l.licence);
    await w.push({
      uwi: u.uwi, licenceNumber: l.licence, licenseeCode: str(get("licenseeCode")), licenseeName: str(get("licenseeName")),
      wellName: str(get("wellName")), status: ps?.status ?? text(get("licenceStatus")), fluid: ps?.fluid ?? null,
      surfaceLat: xy?.[0] ?? null, surfaceLon: xy?.[1] ?? null,
    });
  }
  let extra = 0;
  for (const [uwi, ps] of strings) {
    if (seen.has(uwi)) continue;
    const xy = coords.get(ps.licence);
    extra++;
    await w.push({
      uwi, licenceNumber: ps.licence, licenseeCode: ps.licenseeCode, licenseeName: ps.licenseeName, wellName: ps.wellName,
      status: ps.status, fluid: ps.fluid, surfaceLat: xy?.[0] ?? null, surfaceLon: xy?.[1] ?? null,
    });
  }
  console.log(`  ${coords.size.toLocaleString()} surface locations, ${strings.size.toLocaleString()} production-string wellbores, ${extra.toLocaleString()} only in production strings`);
  return skipped;
}

async function main() {
  const file = arg("file");
  const dir = arg("dir");
  const release = arg("release");
  if ((!file && !dir) || !release) throw new Error('Required: --dir <V2 folder> or --file <ST37.xlsx|.csv>, plus --release "ST37 YYYY-MM"');

  const w = new Writer(release);
  const skipped = dir ? await loadV2(dir, w) : await loadSingle(file!, w);
  await w.drain();
  if (w.loaded < 1000) throw new Error(`Only ${w.loaded} wellbores parsed; refusing to replace the reference table.`);

  // Wellbores no longer on the list are dropped only after a full load succeeds.
  const removed = await db.$executeRaw`DELETE FROM "AerWell" WHERE "release" <> ${release}`;
  await db.aerDatasetRelease.create({ data: { dataset: "ST37", release, rowCount: w.loaded, sourceFile: dir ? "ST_37_Excel.zip (V2)" : file!.split("/").pop() } });
  console.log(`Loaded ${w.loaded.toLocaleString()} wellbores (${skipped.toLocaleString()} rows skipped, ${removed} stale removed) as ${release}.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
