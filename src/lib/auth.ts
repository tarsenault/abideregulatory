// Server-only auth helpers. Phase 1 supports two modes:
//   AUTH_MODE=workos — real WorkOS AuthKit (use for staging + prod)
//   AUTH_MODE=stub   — dev-only session cookie, lets you run `npm run dev`
//                      without a WorkOS account during the scaffold phase.
//
// All callers go through `requireSession()` so the tenant id is server-resolved
// — never from a client header. Client code must not import this file.

import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "./env";

export type Session = {
  userId: string;
  email: string;
  name: string | null;
  tenantId: string;
  tenantSlug: string;
  role: "OWNER" | "OPERATOR" | "COMPLIANCE" | "CONSULTANT_READONLY" | "VIEWER";
};

const STUB_COOKIE = "abide_stub_session";
const ACTIVE_TENANT_COOKIE = "abide_active_tenant";

export async function getSession(): Promise<Session | null> {
  if (env.AUTH_MODE === "stub") {
    const raw = (await cookies()).get(STUB_COOKIE)?.value;
    if (!raw) return null;
    try {
      return JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Session;
    } catch {
      return null;
    }
  }

  // AUTH_MODE === "workos" — WorkOS proves who the user is; our database decides
  // which tenant they belong to and what role they hold. A WorkOS user with no
  // Membership row gets no session, so signing up at WorkOS alone grants nothing.
  const { withAuth } = await import("@workos-inc/authkit-nextjs");
  const { user } = await withAuth();
  if (!user) return null;

  const { db } = await import("./db");
  const email = user.email.toLowerCase();
  const dbUser =
    (await db.user.findUnique({ where: { workosId: user.id } })) ??
    (await db.user.findUnique({ where: { email } }));
  if (!dbUser) return null;
  if (!dbUser.workosId) {
    await db.user.update({ where: { id: dbUser.id }, data: { workosId: user.id } });
  }

  // The active-client cookie is only a preference. It is honoured solely when
  // this user holds a membership in that tenant; anything else falls back to
  // their oldest membership.
  const preferredTenantId = (await cookies()).get(ACTIVE_TENANT_COOKIE)?.value;
  const membership =
    (preferredTenantId
      ? await db.membership.findFirst({
          where: { userId: dbUser.id, tenantId: preferredTenantId },
          include: { tenant: true },
        })
      : null) ??
    (await db.membership.findFirst({
      where: { userId: dbUser.id },
      orderBy: { createdAt: "asc" },
      include: { tenant: true },
    }));
  if (!membership) return null;

  return {
    userId: dbUser.id,
    email: dbUser.email,
    name: dbUser.name ?? user.firstName ?? null,
    tenantId: membership.tenantId,
    tenantSlug: membership.tenant.slug,
    role: membership.role,
  };
}

export async function isSignedInWithoutAccess(): Promise<boolean> {
  if (env.AUTH_MODE !== "workos") return false;
  const { withAuth } = await import("@workos-inc/authkit-nextjs");
  const { user } = await withAuth();
  return Boolean(user) && !(await getSession());
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export type ClientMembership = { tenantId: string; name: string; role: Session["role"] };

export async function listClientMemberships(userId: string): Promise<ClientMembership[]> {
  const { db } = await import("./db");
  const rows = await db.membership.findMany({
    where: { userId },
    select: { tenantId: true, role: true, tenant: { select: { name: true } } },
    orderBy: { tenant: { name: "asc" } },
  });
  return rows.map((r) => ({ tenantId: r.tenantId, name: r.tenant.name, role: r.role }));
}

// Switches the signed-in user's active client. Returns false unless the user
// holds a membership in the requested tenant.
export async function setActiveTenant(tenantId: string): Promise<boolean> {
  const session = await getSession();
  if (!session) return false;

  const { db } = await import("./db");
  const membership = await db.membership.findUnique({
    where: { userId_tenantId: { userId: session.userId, tenantId } },
    include: { tenant: true },
  });
  if (!membership) return false;

  if (env.AUTH_MODE === "stub") {
    await setStubSession({
      ...session,
      tenantId: membership.tenantId,
      tenantSlug: membership.tenant.slug,
      role: membership.role,
    });
    return true;
  }

  (await cookies()).set(ACTIVE_TENANT_COOKIE, membership.tenantId, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return true;
}

// Dev-only: issues a stub session cookie. Never exposed in production.
export async function setStubSession(s: Session) {
  if (env.AUTH_MODE !== "stub") {
    throw new Error("setStubSession is only available when AUTH_MODE=stub");
  }
  const encoded = Buffer.from(JSON.stringify(s), "utf8").toString("base64url");
  (await cookies()).set(STUB_COOKIE, encoded, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8,
  });
}

export async function clearSession() {
  (await cookies()).delete(STUB_COOKIE);
}

// Ends the WorkOS session and returns the WorkOS logout URL to send the browser to.
export async function workosLogoutUrl(returnTo: string): Promise<string | null> {
  if (env.AUTH_MODE !== "workos") return null;
  const { withAuth, getWorkOS } = await import("@workos-inc/authkit-nextjs");
  const { sessionId } = await withAuth();
  const jar = await cookies();
  jar.delete("wos-session");
  jar.delete(ACTIVE_TENANT_COOKIE);
  if (!sessionId) return null;
  return getWorkOS().userManagement.getLogoutUrl({ sessionId, returnTo });
}
