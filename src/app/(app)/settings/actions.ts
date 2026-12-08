"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { getTenantContext } from "@/lib/tenant";
import { getAiPrivacy, privacySnapshot, PRIVACY_EDIT_ROLES } from "@/lib/ai/privacy";

export type PrivacyFormState = { status: "idle" | "saved" | "error"; message?: string };

const checkbox = z.preprocess((v) => v === "on", z.boolean());
const schema = z.object({
  shareFinancials: checkbox,
  shareUploads: checkbox,
  maskIdentifiers: checkbox,
  zeroRetention: checkbox,
});

export async function updateAiPrivacy(
  _prev: PrivacyFormState,
  formData: FormData,
): Promise<PrivacyFormState> {
  const ctx = await getTenantContext();
  if (!PRIVACY_EDIT_ROLES.has(ctx.role)) {
    return { status: "error", message: "Only an owner can change AI privacy settings." };
  }
  const session = await requireSession();
  const parsed = schema.safeParse({
    shareFinancials: formData.get("shareFinancials"),
    shareUploads: formData.get("shareUploads"),
    maskIdentifiers: formData.get("maskIdentifiers"),
    zeroRetention: formData.get("zeroRetention"),
  });
  if (!parsed.success) return { status: "error", message: "Those settings couldn't be read. Try again." };

  const before = privacySnapshot(await getAiPrivacy(ctx.tenantId));
  const after = parsed.data;
  if ((Object.keys(after) as (keyof typeof after)[]).every((k) => before[k] === after[k])) {
    return { status: "saved", message: "No changes to save." };
  }

  await db.$transaction([
    db.tenant.update({
      where: { id: ctx.tenantId },
      data: {
        aiShareFinancials: after.shareFinancials,
        aiShareUploads: after.shareUploads,
        aiMaskIdentifiers: after.maskIdentifiers,
        aiZeroRetention: after.zeroRetention,
        aiPrivacyUpdatedAt: new Date(),
        aiPrivacyUpdatedBy: session.email,
      },
    }),
    db.aiPrivacyChange.create({
      data: { tenantId: ctx.tenantId, userId: session.userId, userEmail: session.email, before, after },
    }),
  ]);
  revalidatePath("/settings");
  revalidatePath("/assistant");
  return { status: "saved", message: "Saved. New questions use these settings." };
}

export type LicenseeFormState = { status: "idle" | "saved" | "error"; message?: string };

const LICENSEE_EDIT_ROLES = new Set(["OWNER", "COMPLIANCE"]);

export async function updateLicenseeCode(_prev: LicenseeFormState, formData: FormData): Promise<LicenseeFormState> {
  const ctx = await getTenantContext();
  if (!LICENSEE_EDIT_ROLES.has(ctx.role)) {
    return { status: "error", message: "Only an owner or compliance user can change the licensee code." };
  }
  const raw = String(formData.get("code") ?? "").trim().toUpperCase();
  if (raw && !/^[A-Z0-9]{4,5}$/.test(raw)) {
    return { status: "error", message: "AER licensee codes are 4 or 5 letters and numbers, like A1B2." };
  }
  if (raw) {
    const onAer = await db.aerWell.count({ where: { licenseeCode: raw } });
    if (!onAer) return { status: "error", message: `AER lists no wells under ${raw}. Check the code on your AER licence.` };
    await db.tenant.update({ where: { id: ctx.tenantId }, data: { aerLicenseeCode: raw } });
    revalidatePath("/settings");
    revalidatePath("/inventory");
    return {
      status: "saved",
      message: `Saved. AER lists ${onAer.toLocaleString("en-CA")} wellbore${onAer === 1 ? "" : "s"} under ${raw}. Run reconciliation to compare them with your files.`,
    };
  }
  await db.tenant.update({ where: { id: ctx.tenantId }, data: { aerLicenseeCode: null } });
  revalidatePath("/settings");
  revalidatePath("/inventory");
  return { status: "saved", message: "Licensee code removed." };
}
