"use server";

import { revalidatePath } from "next/cache";
import { getTenantContext } from "@/lib/tenant";
import { runAerReconciliation } from "@/lib/reconcile/run";
import { ACTION_EDIT_ROLES } from "@/lib/reconcile/copy";

export type ReconRunState = { status: "idle" | "done" | "error"; message?: string };

export async function runReconciliation(_prev: ReconRunState): Promise<ReconRunState> {
  const ctx = await getTenantContext();
  if (!ACTION_EDIT_ROLES.has(ctx.role)) {
    return { status: "error", message: "Your role can view reconciliation results but not run it." };
  }
  try {
    const r = await runAerReconciliation(ctx.tenantId);
    revalidatePath("/inventory");
    revalidatePath("/inventory/action-plan");
    revalidatePath("/closure");
    const parts = [
      `${r.matched} of ${r.wells} wells matched ${r.release}`,
      `${r.findings} deficienc${r.findings === 1 ? "y" : "ies"} found`,
      r.created ? `${r.created} new` : null,
      r.cleared ? `${r.cleared} resolved since last run` : null,
    ].filter(Boolean);
    return { status: "done", message: `${parts.join(" · ")}.` };
  } catch (e) {
    console.error("[recon] run failed", e);
    return {
      status: "error",
      message: e instanceof Error && e.message.startsWith("No AER") ? e.message : "Reconciliation couldn't finish. Try again.",
    };
  }
}
