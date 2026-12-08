"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { getTenantContext } from "@/lib/tenant";
import { ACTION_EDIT_ROLES } from "@/lib/reconcile/copy";

export type ActionFormState = { status: "idle" | "saved" | "error"; message?: string };

const schema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "DONE", "DISMISSED"]),
  ownerEmail: z.string().trim().max(254),
  dueDate: z.string().trim().regex(/^(\d{4}-\d{2}-\d{2})?$/),
  note: z.string().trim().max(1000),
});

export async function updateActionItem(id: string, _prev: ActionFormState, formData: FormData): Promise<ActionFormState> {
  const ctx = await getTenantContext();
  if (!ACTION_EDIT_ROLES.has(ctx.role)) return { status: "error", message: "Your role can view the action plan but not change it." };
  const session = await requireSession();
  const parsed = schema.safeParse({
    status: formData.get("status"),
    ownerEmail: formData.get("ownerEmail") ?? "",
    dueDate: formData.get("dueDate") ?? "",
    note: formData.get("note") ?? "",
  });
  if (!parsed.success || typeof id !== "string" || id.length > 64) return { status: "error", message: "Check the fields and try again." };
  const { status, ownerEmail, dueDate, note } = parsed.data;

  let due: Date | null = null;
  if (dueDate) {
    due = new Date(`${dueDate}T12:00:00Z`);
    const y = due.getUTCFullYear();
    if (Number.isNaN(due.getTime()) || due.toISOString().slice(0, 10) !== dueDate || y < 2000 || y > 2100) {
      return { status: "error", message: "That due date isn't a real date." };
    }
  }
  if (ownerEmail) {
    const member = await db.membership.findFirst({
      where: { tenantId: ctx.tenantId, user: { email: ownerEmail } },
      select: { id: true },
    });
    if (!member) return { status: "error", message: "The owner must be a member of your organization." };
  }

  const res = await db.actionItem.updateMany({
    where: { id, tenantId: ctx.tenantId },
    data: { status, ownerEmail: ownerEmail || null, dueDate: due, note: note || null, updatedByEmail: session.email },
  });
  if (!res.count) return { status: "error", message: "That item no longer exists. Refresh the page." };
  revalidatePath("/inventory/action-plan");
  revalidatePath("/inventory");
  return { status: "saved", message: "Saved." };
}
