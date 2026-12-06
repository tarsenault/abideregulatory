import "server-only";
import { embed } from "ai";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { EMBEDDING_MODEL } from "./models";

export type DirectivePassage = {
  directive: string;
  title: string;
  section: string;
  heading: string | null;
  page: number | null;
  effectiveDate: string | null;
  lastVerified: string | null;
  sourceUrl: string | null;
  text: string;
  score: number;
};

const isoDate = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export async function directiveCorpusSize() {
  const rows = await db.$queryRaw<{ n: bigint }[]>`
    SELECT count(*)::bigint AS n FROM "DirectiveSection" WHERE embedding IS NOT NULL`;
  return Number(rows[0]?.n ?? 0);
}

export async function listDirectives() {
  return db.directive.findMany({
    where: { sections: { some: {} } },
    select: { code: true, title: true, effectiveDate: true, lastVerifiedAt: true, sourceUrl: true },
    orderBy: { code: "asc" },
  });
}

export async function searchDirectivePassages(
  query: string,
  {
    code,
    limit = 6,
    providerOptions,
  }: { code?: string; limit?: number; providerOptions?: Parameters<typeof embed>[0]["providerOptions"] } = {},
): Promise<DirectivePassage[]> {
  const { embedding } = await embed({ model: EMBEDDING_MODEL, value: query, providerOptions });
  const vector = `[${embedding.join(",")}]`;
  const rows = await db.$queryRaw<
    {
      code: string;
      title: string;
      sourceUrl: string | null;
      sectionRef: string;
      heading: string | null;
      page: number | null;
      body: string;
      effectiveDate: Date | null;
      lastVerifiedAt: Date | null;
      score: number;
    }[]
  >`
    SELECT d.code, d.title, d."sourceUrl", s."sectionRef", s.heading, s.page, s.body,
           COALESCE(s."effectiveDate", d."effectiveDate") AS "effectiveDate",
           COALESCE(s."lastVerifiedAt", d."lastVerifiedAt") AS "lastVerifiedAt",
           1 - (s.embedding <=> ${vector}::vector) AS score
    FROM "DirectiveSection" s
    JOIN "Directive" d ON d.id = s."directiveId"
    WHERE s.embedding IS NOT NULL
    ${code ? Prisma.sql`AND d.code = ${code}` : Prisma.empty}
    ORDER BY s.embedding <=> ${vector}::vector
    LIMIT ${limit}`;

  return rows.map((r) => ({
    directive: r.code,
    title: r.title,
    section: r.sectionRef,
    heading: r.heading,
    page: r.page,
    effectiveDate: isoDate(r.effectiveDate),
    lastVerified: isoDate(r.lastVerifiedAt),
    sourceUrl: r.sourceUrl,
    text: r.body,
    score: Math.round(Number(r.score) * 1000) / 1000,
  }));
}
