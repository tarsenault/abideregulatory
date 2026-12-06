import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { buildIndex, candidateKeys, flagLicenseeOutliers, matchRow, type AerLite } from "./match";
import type { CheckedRow } from "./rows";

const AER_SELECT = { uwi: true, licenceNumber: true, licenseeCode: true, licenseeName: true, status: true } as const;

function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export async function latestAerRelease() {
  return db.aerDatasetRelease.findFirst({ where: { dataset: "ST37" }, orderBy: { loadedAt: "desc" } });
}

async function loadCandidates(rows: CheckedRow[]): Promise<AerLite[]> {
  const { uwis, licences } = candidateKeys(
    rows.map((r) => ({ licence: r.licence, uwi: r.uwi, blocked: r.errors.length > 0 })),
  );
  const found = new Map<string, AerLite>();
  for (const part of chunk(uwis, 5000)) {
    for (const a of await db.aerWell.findMany({ where: { uwi: { in: part } }, select: AER_SELECT })) found.set(a.uwi, a);
  }
  for (const part of chunk(licences, 5000)) {
    for (const a of await db.aerWell.findMany({ where: { licenceNumber: { in: part } }, select: AER_SELECT })) {
      found.set(a.uwi, a);
    }
  }
  return [...found.values()];
}

export async function stageUpload(opts: {
  tenantId: string;
  userId: string | null;
  filename: string;
  rows: CheckedRow[];
}) {
  const release = await latestAerRelease();
  const idx = buildIndex(release ? await loadCandidates(opts.rows) : []);
  const results = opts.rows.map((r) =>
    release
      ? matchRow({ licence: r.licence, uwi: r.uwi, blocked: r.errors.length > 0 }, idx)
      : {
          match: "NO_MATCH" as const,
          reason: "AER well list hasn't been loaded yet, so nothing could be matched",
          aerUwi: null,
          candidates: [],
          warnings: [],
        },
  );
  flagLicenseeOutliers(results, idx);

  const existing = new Set(
    (
      await db.well.findMany({
        where: { tenantId: opts.tenantId, licenceNumber: { in: opts.rows.flatMap((r) => (r.licence ? [r.licence] : [])) } },
        select: { licenceNumber: true },
      })
    ).map((w) => w.licenceNumber),
  );

  return db.$transaction(async (tx) => {
    const upload = await tx.upload.create({
      data: {
        tenantId: opts.tenantId,
        filename: opts.filename.slice(0, 200),
        rowCount: opts.rows.length,
        uploadedByUserId: opts.userId,
        aerRelease: release?.release ?? null,
      },
    });
    await tx.uploadRow.createMany({
      data: opts.rows.map((r, i) => {
        const m = results[i]!;
        const warnings = [...r.warnings, ...m.warnings];
        if (r.licence && existing.has(r.licence)) warnings.push("Already in your well list; importing will update it");
        return {
          tenantId: opts.tenantId,
          uploadId: upload.id,
          rowNumber: r.rowNumber,
          raw: { ...r.raw, ...(r.notes ? { _notes: r.notes } : {}) } as Prisma.InputJsonValue,
          licenceNumber: r.licence,
          uwi: r.uwi,
          status: r.status,
          inactiveSince: r.inactiveSince,
          operatorAssumptionCents: r.operatorAssumptionCents,
          surfaceLat: r.surfaceLat,
          surfaceLon: r.surfaceLon,
          errors: r.errors,
          warnings,
          match: m.match,
          matchReason: m.reason,
          aerUwi: m.aerUwi,
          candidates: m.candidates,
          decision: m.match === "HIGH" && !r.errors.length ? "ACCEPTED" : "PENDING",
        };
      }),
    });
    return upload;
  });
}

// Writes ACCEPTED rows into Well. Undecided rows are skipped.
export async function commitUpload(tenantId: string, uploadId: string) {
  const upload = await db.upload.findFirst({ where: { id: uploadId, tenantId, status: "REVIEW" } });
  if (!upload) return { imported: 0 };
  const rows = await db.uploadRow.findMany({
    where: { tenantId, uploadId, decision: "ACCEPTED", errors: { isEmpty: true } },
    orderBy: { rowNumber: "asc" },
  });
  const aerUwis = rows.flatMap((r) => (r.aerUwi ? [r.aerUwi] : []));
  const aer = new Map(
    (await db.aerWell.findMany({ where: { uwi: { in: aerUwis } } })).map((a) => [a.uwi, a]),
  );
  const now = new Date();

  let imported = 0;
  await db.$transaction(
    async (tx) => {
      for (const r of rows) {
        const a = r.aerUwi ? aer.get(r.aerUwi) : undefined;
        // AER is the source of truth for the licence once a match is accepted.
        const licenceNumber = a?.licenceNumber ?? r.licenceNumber;
        if (!licenceNumber) continue;
        const matched = Boolean(a);
        const payload = {
          upload: { id: uploadId, row: r.rowNumber, raw: r.raw },
          ...(a
            ? {
                aer: {
                  release: a.release,
                  uwi: a.uwi,
                  licenceNumber: a.licenceNumber,
                  licenseeCode: a.licenseeCode,
                  licenseeName: a.licenseeName,
                  status: a.status,
                  fluid: a.fluid,
                  wellName: a.wellName,
                },
              }
            : {}),
        } as Prisma.InputJsonValue;
        const data = {
          uwi: a?.uwi ?? r.uwi,
          status: r.status ?? "UNKNOWN",
          inactiveSince: r.inactiveSince,
          surfaceLat: r.surfaceLat ?? a?.surfaceLat ?? null,
          surfaceLon: r.surfaceLon ?? a?.surfaceLon ?? null,
          matchConfidence: matched ? r.match : "NO_MATCH",
          aerMatchedAt: matched ? now : null,
          rawPayload: payload,
        } satisfies Prisma.WellUpdateInput;

        const well = await tx.well.upsert({
          where: { tenantId_licenceNumber: { tenantId, licenceNumber } },
          create: {
            tenantId,
            licenceNumber,
            ...data,
            operatorAssumptionCents: r.operatorAssumptionCents,
          },
          update: {
            ...data,
            inactiveSince: r.inactiveSince ?? undefined,
            ...(r.operatorAssumptionCents !== null ? { operatorAssumptionCents: r.operatorAssumptionCents } : {}),
          },
          select: { id: true },
        });
        await tx.uploadRow.update({ where: { id: r.id }, data: { decision: "IMPORTED", wellId: well.id } });
        imported++;
      }
      await tx.uploadRow.updateMany({
        where: { tenantId, uploadId, decision: { in: ["PENDING", "ACCEPTED"] } },
        data: { decision: "SKIPPED" },
      });
      await tx.upload.update({
        where: { id: uploadId },
        data: { status: "IMPORTED", importedCount: imported, committedAt: now },
      });
    },
    { timeout: 60_000 },
  );
  return { imported };
}
