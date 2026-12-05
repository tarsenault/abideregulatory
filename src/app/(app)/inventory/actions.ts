"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getTenantContext } from "@/lib/tenant";
import { demoDerivedCents, planDemoReconciliation, readRecon, type ReconState } from "@/lib/liability";

const EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);
const wellId = z.string().min(1).max(64);

async function editableContext() {
  const ctx = await getTenantContext();
  if (!EDIT_ROLES.has(ctx.role)) {
    throw new Error("Your role can view reconciliation results but not change them.");
  }
  return ctx;
}

function withRecon(raw: Prisma.JsonValue | null, recon: ReconState): Prisma.InputJsonValue {
  const base =
    raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Prisma.JsonObject) : {};
  return { ...base, recon } as unknown as Prisma.InputJsonValue;
}

function refresh() {
  revalidatePath("/inventory");
  revalidatePath("/closure");
}

export async function runReconciliation() {
  const ctx = await editableContext();
  const wells = await db.well.findMany({
    where: { tenantId: ctx.tenantId },
    select: {
      id: true,
      licenceNumber: true,
      uwi: true,
      status: true,
      operatorAssumptionCents: true,
      rawPayload: true,
    },
    take: 500,
  });

  const plan = planDemoReconciliation(wells, new Date().toISOString());
  await db.$transaction(
    wells.map((w) =>
      db.well.updateMany({
        where: { id: w.id, tenantId: ctx.tenantId },
        data: { rawPayload: withRecon(w.rawPayload, plan.get(w.id)!) },
      }),
    ),
  );
  refresh();
}

export async function applyReconFix(id: string) {
  const ctx = await editableContext();
  const parsed = wellId.parse(id);
  const well = await db.well.findFirst({ where: { id: parsed, tenantId: ctx.tenantId } });
  const recon = well ? readRecon(well.rawPayload) : null;
  if (!well || !recon || recon.match !== "NO_MATCH" || !recon.suggestion) return;

  const { reason, suggestion, reviewedAt: _reviewed, ...rest } = recon;

  if (reason === "UWI_FORMAT") {
    await db.well.updateMany({
      where: { id: well.id, tenantId: ctx.tenantId },
      data: {
        uwi: suggestion,
        rawPayload: withRecon(well.rawPayload, {
          ...rest,
          match: "MEDIUM",
          derivedCents: demoDerivedCents(well).toString(),
          resolution: `UWI changed from ${well.uwi} to the AER format`,
        }),
      },
    });
  } else if (reason === "LICENCE_TYPO") {
    const clash = await db.well.findFirst({
      where: { tenantId: ctx.tenantId, licenceNumber: suggestion },
      select: { id: true },
    });
    if (clash) return;
    await db.well.updateMany({
      where: { id: well.id, tenantId: ctx.tenantId },
      data: {
        licenceNumber: suggestion,
        rawPayload: withRecon(well.rawPayload, {
          ...rest,
          match: "HIGH",
          derivedCents: demoDerivedCents({ ...well, licenceNumber: suggestion }).toString(),
          resolution: `Licence corrected from ${well.licenceNumber}`,
        }),
      },
    });
  }
  refresh();
}

export async function markReconReviewed(id: string) {
  const ctx = await editableContext();
  const parsed = wellId.parse(id);
  const well = await db.well.findFirst({ where: { id: parsed, tenantId: ctx.tenantId } });
  const recon = well ? readRecon(well.rawPayload) : null;
  if (!well || !recon || recon.match !== "NO_MATCH") return;
  await db.well.updateMany({
    where: { id: well.id, tenantId: ctx.tenantId },
    data: { rawPayload: withRecon(well.rawPayload, { ...recon, reviewedAt: new Date().toISOString() }) },
  });
  refresh();
}
