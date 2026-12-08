import "server-only";
import type { ActionStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { buildIndex, candidateKeys, matchRow, type AerLite, type MatchInput, type MatchResult } from "@/lib/well-import/match";
import { parseLicence, parseUwi } from "@/lib/well-import/normalize";
import { reconcile } from "./checks";

const AER_SELECT = { uwi: true, licenceNumber: true, licenseeCode: true, licenseeName: true, status: true } as const;
const DAY = 86_400_000;

function chunk<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

export function dueFor(priority: number, from: Date) {
  return new Date(from.getTime() + (priority >= 70 ? 30 : priority >= 45 ? 60 : 90) * DAY);
}

function withoutDemoRecon(raw: Prisma.JsonValue | null): Prisma.InputJsonValue | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !("recon" in raw)) return undefined;
  const { recon: _demo, ...rest } = raw as Prisma.JsonObject;
  return rest as Prisma.InputJsonValue;
}

const WELL_PAGE = 5000;

async function loadAllWells(tenantId: string) {
  const select = { id: true, licenceNumber: true, uwi: true, status: true, rawPayload: true } as const;
  const all: Prisma.WellGetPayload<{ select: typeof select }>[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await db.well.findMany({
      where: { tenantId },
      select,
      orderBy: { id: "asc" },
      take: WELL_PAGE,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    all.push(...page);
    if (page.length < WELL_PAGE) return all;
    cursor = page[page.length - 1]!.id;
  }
}

export async function runAerReconciliation(tenantId: string) {
  const now = new Date();
  const [tenant, release, wells, spend] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { aerLicenseeCode: true } }),
    db.aerDatasetRelease.findFirst({ where: { dataset: "ST37" }, orderBy: { loadedAt: "desc" } }),
    loadAllWells(tenantId),
    db.closureSpend.groupBy({
      by: ["wellId"],
      where: { tenantId, category: "ABANDONMENT" },
      _sum: { amountCents: true },
    }),
  ]);
  if (!release) throw new Error("No AER ST37 release is loaded yet, so there is nothing to reconcile against.");

  const inputs = new Map<string, MatchInput>();
  for (const w of wells) {
    const lic = parseLicence(w.licenceNumber);
    const uwi = w.uwi ? parseUwi(w.uwi) : null;
    inputs.set(w.id, {
      licence: "error" in lic ? null : lic.licence,
      uwi: uwi && !("error" in uwi) ? uwi.uwi : null,
      blocked: "error" in lic && !(uwi && !("error" in uwi)),
    });
  }

  const keys = candidateKeys([...inputs.values()]);
  const found = new Map<string, AerLite>();
  for (const part of chunk(keys.uwis, 2000)) {
    for (const a of await db.aerWell.findMany({ where: { uwi: { in: part } }, select: AER_SELECT })) found.set(a.uwi, a);
  }
  for (const part of chunk(keys.licences, 2000)) {
    for (const a of await db.aerWell.findMany({ where: { licenceNumber: { in: part } }, select: AER_SELECT })) found.set(a.uwi, a);
  }
  const aerUnderCode = tenant.aerLicenseeCode
    ? await db.aerWell.findMany({ where: { licenseeCode: tenant.aerLicenseeCode }, select: AER_SELECT, take: 50_000 })
    : [];
  for (const a of aerUnderCode) found.set(a.uwi, a);

  const idx = buildIndex([...found.values()]);
  const matches = new Map<string, MatchResult>();
  for (const [id, input] of inputs) matches.set(id, matchRow(input, idx));

  const { findings, missingTotal, missingKeys } = reconcile({
    wells,
    matches,
    aerByUwi: idx.byUwi,
    licenseeCode: tenant.aerLicenseeCode,
    abandonmentSpendCents: new Map(spend.map((s) => [s.wellId, s._sum.amountCents ?? 0n])),
    aerUnderCode,
  });

  const existing = new Map(
    (await db.actionItem.findMany({ where: { tenantId }, select: { id: true, key: true, status: true } })).map((e) => [e.key, e]),
  );
  const seen = new Set([...findings.map((f) => f.key), ...missingKeys]);
  const OPEN_STATES: ActionStatus[] = ["OPEN", "IN_PROGRESS"];

  const ops: Prisma.PrismaPromise<unknown>[] = [];
  const byConfidence = new Map<MatchResult["match"], string[]>();
  for (const w of wells) {
    const c = matches.get(w.id)!.match;
    const list = byConfidence.get(c);
    if (list) list.push(w.id);
    else byConfidence.set(c, [w.id]);
  }
  for (const [confidence, ids] of byConfidence) {
    for (const part of chunk(ids, 5000)) {
      ops.push(db.well.updateMany({ where: { tenantId, id: { in: part } }, data: { matchConfidence: confidence, aerMatchedAt: now } }));
    }
  }
  for (const w of wells) {
    const raw = withoutDemoRecon(w.rawPayload);
    if (raw !== undefined) ops.push(db.well.updateMany({ where: { id: w.id, tenantId }, data: { rawPayload: raw } }));
  }

  const fresh = findings.filter((f) => !existing.has(f.key));
  if (fresh.length) {
    ops.push(
      db.actionItem.createMany({
        data: fresh.map((f) => ({ ...f, tenantId, dueDate: dueFor(f.priority, now), detectedAt: now, lastSeenAt: now })),
        skipDuplicates: true,
      }),
    );
  }
  for (const f of findings) {
    const e = existing.get(f.key);
    if (!e) continue;
    ops.push(
      db.actionItem.updateMany({
        where: { id: e.id, tenantId },
        data: {
          title: f.title,
          detail: f.detail,
          recommendation: f.recommendation,
          priority: f.priority,
          aerUwi: f.aerUwi,
          licenceNumber: f.licenceNumber,
          lastSeenAt: now,
          clearedAt: null,
          // Still detected, so a "done" item isn't actually fixed yet. Dismissed stays dismissed.
          ...(e.status === "DONE" ? { status: "OPEN" as const } : {}),
        },
      }),
    );
  }
  const cleared = [...existing.values()].filter((e) => !seen.has(e.key) && OPEN_STATES.includes(e.status));
  if (cleared.length) {
    ops.push(
      db.actionItem.updateMany({
        where: { tenantId, id: { in: cleared.map((e) => e.id) } },
        data: { status: "DONE", clearedAt: now },
      }),
    );
  }

  await db.$transaction(ops);

  return {
    release: release.release,
    wells: wells.length,
    matched: [...matches.values()].filter((m) => m.match === "HIGH" || m.match === "MEDIUM").length,
    findings: findings.length,
    created: fresh.length,
    cleared: cleared.length,
    missingTotal,
  };
}

export async function reconciliationOverview(tenantId: string) {
  const [tenant, release, lastRun, open] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { aerLicenseeCode: true } }),
    db.aerDatasetRelease.findFirst({ where: { dataset: "ST37" }, orderBy: { loadedAt: "desc" } }),
    db.well.aggregate({ where: { tenantId }, _max: { aerMatchedAt: true } }),
    db.actionItem.groupBy({
      by: ["kind"],
      where: { tenantId, status: { in: ["OPEN", "IN_PROGRESS"] } },
      _count: { _all: true },
    }),
  ]);
  return {
    licenseeCode: tenant.aerLicenseeCode,
    release: release?.release ?? null,
    lastRunAt: lastRun._max.aerMatchedAt?.toISOString() ?? null,
    openByKind: Object.fromEntries(open.map((o) => [o.kind, o._count._all])) as Partial<Record<string, number>>,
    openTotal: open.reduce((n, o) => n + o._count._all, 0),
  };
}
