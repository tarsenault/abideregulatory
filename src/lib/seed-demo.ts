import "server-only";
import { db } from "./db";
import { seedDemoWells } from "./demo-wells";

export function seedTenantDemoWells(tenantId: string): Promise<number> {
  return seedDemoWells(db, tenantId);
}
