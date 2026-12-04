// Tenant-scoped data access.
//
// Rule from CLAUDE.md: the tenant id is never accepted from a client header,
// query param, or body. It is always derived server-side from the session.
// Every data query used in an authenticated route must flow through here.

import "server-only";
import { db } from "./db";
import { requireSession, type Session } from "./auth";

export type TenantContext = {
  tenantId: string;
  tenantSlug: string;
  role: Session["role"];
  // A Prisma client with `where: { tenantId }` baked in as a convenience.
  // (Phase 1 keeps the explicit filter in queries; this is reserved for the
  // extended client once we add RLS and a Prisma middleware.)
};

export async function getTenantContext(): Promise<TenantContext> {
  const session = await requireSession();
  if (!session.tenantId) {
    throw new Error("Session has no tenant. Reconfigure membership.");
  }
  return {
    tenantId: session.tenantId,
    tenantSlug: session.tenantSlug,
    role: session.role,
  };
}

// Count surfaces for the dashboard KPI tiles. Always filters by tenant.
export async function tenantDashboardKpis(ctx: TenantContext) {
  const [wellCount, inactiveCount, uploadCount, planCount] = await Promise.all([
    db.well.count({ where: { tenantId: ctx.tenantId } }),
    db.well.count({ where: { tenantId: ctx.tenantId, status: "INACTIVE" } }),
    db.upload.count({ where: { tenantId: ctx.tenantId } }),
    db.closurePlan.count({ where: { tenantId: ctx.tenantId } }),
  ]);
  return { wellCount, inactiveCount, uploadCount, planCount };
}
