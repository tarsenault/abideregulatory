// Who may use the staff admin console. Staff status lives on the User row and
// is only set by scripts/set-staff.ts, never from the console itself. Staff
// don't need a client membership, so this resolves the signed-in user directly
// instead of going through getSession().

import "server-only";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { getSession } from "@/lib/auth";

export type Staff = { userId: string; email: string; workosId: string | null };

type Resolved = { signedIn: boolean; staff: Staff | null };

async function resolve(): Promise<Resolved> {
  if (env.AUTH_MODE === "stub") {
    const session = await getSession();
    if (!session) return { signedIn: false, staff: null };
    const user = await db.user.findUnique({ where: { id: session.userId } });
    return {
      signedIn: true,
      staff: user?.isStaff ? { userId: user.id, email: user.email, workosId: user.workosId } : null,
    };
  }

  const { withAuth } = await import("@workos-inc/authkit-nextjs");
  const { user } = await withAuth();
  if (!user) return { signedIn: false, staff: null };

  let dbUser = await db.user.findUnique({ where: { workosId: user.id } });
  if (!dbUser && user.emailVerified) {
    const byEmail = await db.user.findUnique({ where: { email: user.email.toLowerCase() } });
    // Only link an email match that isn't already tied to a different WorkOS user.
    if (byEmail && !byEmail.workosId) {
      dbUser = await db.user.update({ where: { id: byEmail.id }, data: { workosId: user.id } });
    }
  }
  return {
    signedIn: true,
    staff: dbUser?.isStaff ? { userId: dbUser.id, email: dbUser.email, workosId: dbUser.workosId } : null,
  };
}

export async function getStaff(): Promise<Staff | null> {
  return (await resolve()).staff;
}

// Pages and actions both call this. Non-staff get a 404 so the console's
// existence isn't advertised.
export async function requireStaff(): Promise<Staff> {
  const { signedIn, staff } = await resolve();
  if (!signedIn) redirect("/login");
  if (!staff) notFound();
  return staff;
}
