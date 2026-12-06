import "server-only";
import { db } from "@/lib/db";

export type AiEntitlement = {
  enabled: boolean;
  monthlyLimit: number;
  usedThisMonth: number;
  remaining: number;
};

function startOfMonthUtc(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export async function getAiEntitlement(tenantId: string): Promise<AiEntitlement> {
  const [tenant, usage] = await Promise.all([
    db.tenant.findUnique({
      where: { id: tenantId },
      select: { aiAddonEnabled: true, aiMonthlyTokenLimit: true },
    }),
    db.aiQuery.aggregate({
      where: { tenantId, createdAt: { gte: startOfMonthUtc() } },
      _sum: { inputTokens: true, outputTokens: true },
    }),
  ]);
  const used = (usage._sum.inputTokens ?? 0) + (usage._sum.outputTokens ?? 0);
  const limit = tenant?.aiMonthlyTokenLimit ?? 0;
  return {
    enabled: tenant?.aiAddonEnabled ?? false,
    monthlyLimit: limit,
    usedThisMonth: used,
    remaining: Math.max(0, limit - used),
  };
}
