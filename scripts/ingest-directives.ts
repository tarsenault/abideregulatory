// Downloads AER directive PDFs, splits them into section-tagged passages,
// embeds them, and replaces each directive's passages in DirectiveSection.
//
//   npx tsx scripts/ingest-directives.ts            # default set
//   npx tsx scripts/ingest-directives.ts 013 088    # specific directives
//
// Needs DATABASE_URL and AI Gateway credentials (AI_GATEWAY_API_KEY locally).
import { PrismaClient } from "@prisma/client";
import { embedMany } from "ai";
import { extractText, getDocumentProxy } from "unpdf";
import { EMBEDDING_MODEL } from "../src/lib/ai/models";

const DEFAULT = ["001", "011", "013", "020", "088"];
const MAX_CHARS = 1800;
const BATCH = 64;

const db = new PrismaClient();

const pdfUrl = (n: string) => `https://static.aer.ca/prd/documents/directives/Directive${n}.pdf`;

async function download(n: string) {
  const res = await fetch(pdfUrl(n), { headers: { "User-Agent": "Mozilla/5.0 abide-ingest" } });
  if (!res.ok) throw new Error(`Directive ${n}: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

function parseDate(s: string | undefined) {
  if (!s) return null;
  const d = new Date(`${s} 12:00 UTC`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function meta(pages: string[], n: string) {
  const head = pages.slice(0, 2).join("\n");
  const date = head.match(/(?:Effective|Release)\s+date:?\s*([A-Z][a-z]+\s+\d{1,2},\s+\d{4})/i)?.[1];
  const lines = (pages[0] ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  const idx = lines.findIndex((l) => new RegExp(`^Directive\\s+0*${Number(n)}\\b`, "i").test(l));
  let title = idx >= 0 ? lines.slice(idx + 1, idx + 3).filter((l) => !/date|replaces|^\W*$/i.test(l)).join(" ") : "";
  title = title.replace(/\s+/g, " ").slice(0, 160);
  return { effectiveDate: parseDate(date), title: title || `Directive ${n}` };
}

const HEADING = /^((?:\d{1,2}(?:\.\d{1,2}){0,3})|Appendix\s+[A-Z0-9]+)\s+([A-Z][^\n]{2,110})$/;
const isTocPage = (t: string) => (t.match(/\.{5,}/g)?.length ?? 0) >= 5;

type Chunk = { sectionRef: string; heading: string | null; page: number; body: string };

function chunk(pages: string[]): Chunk[] {
  const out: Chunk[] = [];
  let section = "Introduction";
  let heading: string | null = null;
  let buf: string[] = [];
  let bufPage = 1;
  let bufSection = section;
  let bufHeading: string | null = heading;
  const flush = () => {
    const body = buf.join("\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    if (body.length >= 80) out.push({ sectionRef: bufSection, heading: bufHeading, page: bufPage, body });
    buf = [];
  };

  pages.forEach((text, i) => {
    if (isTocPage(text)) return;
    const page = i + 1;
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      if (!line || /^\d+\s*$/.test(line) || /^Directive\s+\d{3}\b.*\d{4}\s*\d*$/i.test(line)) continue;
      const h = line.match(HEADING);
      if (h && line.length < 120) {
        flush();
        const ref = h[1] ?? "";
        section = ref.startsWith("Appendix") ? ref : `§${ref}`;
        heading = (h[2] ?? "").trim();
      }
      if (buf.length === 0) {
        bufPage = page;
        bufSection = section;
        bufHeading = heading;
      }
      buf.push(line);
      if (buf.join("\n").length >= MAX_CHARS) flush();
    }
  });
  flush();
  return out;
}

async function ingest(n: string) {
  const code = `D-${n}`;
  const pdf = await getDocumentProxy(await download(n));
  const { text } = await extractText(pdf, { mergePages: false });
  const pages = text as string[];
  const { effectiveDate, title } = meta(pages, n);
  const chunks = chunk(pages);
  if (chunks.length === 0) throw new Error(`${code}: no text extracted`);

  const embeddings: number[][] = [];
  for (let i = 0; i < chunks.length; i += BATCH) {
    const batch = chunks.slice(i, i + BATCH);
    const { embeddings: e } = await embedMany({
      model: EMBEDDING_MODEL,
      values: batch.map((c) => `${code} ${c.sectionRef} ${c.heading ?? ""}\n${c.body}`),
    });
    embeddings.push(...e);
  }

  const now = new Date();
  const directive = await db.directive.upsert({
    where: { code },
    create: { code, title, effectiveDate, sourceUrl: pdfUrl(n), lastVerifiedAt: now },
    update: { title, effectiveDate, sourceUrl: pdfUrl(n), lastVerifiedAt: now },
  });

  await db.$transaction(
    async (tx) => {
      await tx.directiveSection.deleteMany({ where: { directiveId: directive.id } });
      for (const [i, c] of chunks.entries()) {
        await tx.$executeRaw`
          INSERT INTO "DirectiveSection"
            (id, "directiveId", chunk, "sectionRef", heading, page, body, "effectiveDate", "lastVerifiedAt", embedding)
          VALUES (gen_random_uuid()::text, ${directive.id}, ${i}, ${c.sectionRef}, ${c.heading}, ${c.page},
                  ${c.body}, ${effectiveDate}, ${now}, ${`[${(embeddings[i] ?? []).join(",")}]`}::vector)`;
      }
    },
    { timeout: 120_000 },
  );
  const sections = new Set(chunks.map((c) => c.sectionRef)).size;
  console.log(`${code} · ${title} · ${pages.length} pages · ${chunks.length} passages · ${sections} sections · effective ${effectiveDate?.toISOString().slice(0, 10) ?? "unknown"}`);
}

async function main() {
  const requested = process.argv.slice(2).map((a) => a.replace(/\D/g, "").padStart(3, "0"));
  const list = requested.length ? requested : DEFAULT;
  for (const n of list) await ingest(n);
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "DirectiveSection_embedding_hnsw" ON "DirectiveSection" USING hnsw (embedding vector_cosine_ops)`,
  );
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
