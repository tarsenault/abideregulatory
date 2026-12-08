// Portal invitations go through WorkOS, which emails the sign-up link and
// verifies the address. The console never sets or sees a password.

import "server-only";
import { env } from "@/lib/env";

export type InviteOutcome =
  | { kind: "invited" }
  | { kind: "existing-login"; workosId: string }
  | { kind: "not-sent"; reason: string };

const EXPIRES_IN_DAYS = 7;

async function workos() {
  const { getWorkOS } = await import("@workos-inc/authkit-nextjs");
  return getWorkOS().userManagement;
}

async function pendingInvitation(email: string) {
  const um = await workos();
  const list = await um.listInvitations({ email });
  return list.data.find((i) => i.state === "pending") ?? null;
}

export async function invite(email: string, inviterWorkosId: string | null): Promise<InviteOutcome> {
  if (env.AUTH_MODE !== "workos") return { kind: "not-sent", reason: "Invites only send when WorkOS sign-in is on." };
  try {
    const um = await workos();
    const existing = await um.listUsers({ email });
    if (existing.data[0]) return { kind: "existing-login", workosId: existing.data[0].id };
    if (await pendingInvitation(email)) return { kind: "invited" };
    await um.sendInvitation({
      email,
      expiresInDays: EXPIRES_IN_DAYS,
      ...(inviterWorkosId ? { inviterUserId: inviterWorkosId } : {}),
    });
    return { kind: "invited" };
  } catch (err) {
    console.error("workos invite failed", err);
    return { kind: "not-sent", reason: "WorkOS didn't accept the invite. Try resending from the client page." };
  }
}

export async function resend(email: string, inviterWorkosId: string | null): Promise<InviteOutcome> {
  if (env.AUTH_MODE !== "workos") return { kind: "not-sent", reason: "Invites only send when WorkOS sign-in is on." };
  try {
    const pending = await pendingInvitation(email);
    if (pending) {
      await (await workos()).resendInvitation(pending.id);
      return { kind: "invited" };
    }
    return invite(email, inviterWorkosId);
  } catch (err) {
    console.error("workos resend failed", err);
    return { kind: "not-sent", reason: "WorkOS didn't accept the resend. Try again shortly." };
  }
}

export async function revokePending(email: string): Promise<void> {
  if (env.AUTH_MODE !== "workos") return;
  try {
    const pending = await pendingInvitation(email);
    if (pending) await (await workos()).revokeInvitation(pending.id);
  } catch (err) {
    console.error("workos revoke failed", err);
  }
}
