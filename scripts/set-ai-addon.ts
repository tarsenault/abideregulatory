// Turns the AI compliance add-on on or off for a tenant.
//   npx tsx scripts/set-ai-addon.ts <tenant-slug> on [--limit 2000000]
//   npx tsx scripts/set-ai-addon.ts <tenant-slug> off
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const [slug, state, flag, value] = process.argv.slice(2);
  if (!slug || (state !== "on" && state !== "off")) {
    throw new Error("Usage: set-ai-addon.ts <tenant-slug> on|off [--limit <tokens per month>]");
  }
  const limit = flag === "--limit" ? Number(value) : undefined;
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 0)) throw new Error("--limit must be a whole number");
  const tenant = await db.tenant.update({
    where: { slug },
    data: { aiAddonEnabled: state === "on", ...(limit !== undefined ? { aiMonthlyTokenLimit: limit } : {}) },
    select: { slug: true, aiAddonEnabled: true, aiMonthlyTokenLimit: true },
  });
  console.log(`${tenant.slug}: AI add-on ${tenant.aiAddonEnabled ? "on" : "off"} · ${tenant.aiMonthlyTokenLimit.toLocaleString()} tokens/month`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
