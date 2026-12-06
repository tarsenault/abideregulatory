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
