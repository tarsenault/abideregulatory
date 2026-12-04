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

  // AUTH_MODE === "workos" — delegate to @workos-inc/authkit-nextjs.
  // Imported lazily so stub mode doesn't require WorkOS env vars.
  const { withAuth } = await import("@workos-inc/authkit-nextjs");
  const { user } = await withAuth();
  if (!user) return null;

  // Tenant resolution: look up membership on WorkOS org id.
  // In production this would query Prisma; keeping the scaffold light, we
  // return a deterministic shape and let the dashboard route load the real
  // membership from the database.
  return {
    userId: user.id,
    email: user.email,
    name: user.firstName ?? null,
    tenantId: "",
    tenantSlug: "",
    role: "VIEWER",
  };
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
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
