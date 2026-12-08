import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import type { Staff } from "./staff";

export type AdminAction =
  | "client.created"
  | "member.added"
  | "member.role_changed"
  | "member.removed"
  | "invite.sent"
  | "invite.resent"
  | "ai_addon.updated"
  | "demo_wells.seeded";

export function adminEvent(staff: Staff, tenantId: string | null, action: AdminAction, detail: Prisma.InputJsonValue) {
  return db.adminAuditEvent.create({
    data: { actorId: staff.userId, actorEmail: staff.email, tenantId, action, detail },
  });
}

export const ACTION_LABELS: Record<AdminAction, string> = {
  "client.created": "Client created",
  "member.added": "Member added",
  "member.role_changed": "Role changed",
  "member.removed": "Member removed",
  "invite.sent": "Invite sent",
  "invite.resent": "Invite resent",
  "ai_addon.updated": "AI add-on updated",
  "demo_wells.seeded": "Demo wells added",
};
