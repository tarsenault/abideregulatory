// Creates (or updates) a customer login: a WorkOS user with an email + password,
// and the database rows that decide which tenant they see and their role.
//
//   npx tsx scripts/create-customer.ts --email a@b.com --password '...' \
//     --tenant acme-resources --name "Acme Resources" --role OPERATOR [--seed-demo]
//
// Needs WORKOS_API_KEY and DATABASE_URL in the environment.
import { WorkOS } from "@workos-inc/node";
import { PrismaClient, type Role } from "@prisma/client";
import { seedDemoWells } from "../src/lib/demo-wells";

const ROLES: Role[] = ["OWNER", "OPERATOR", "COMPLIANCE", "CONSULTANT_READONLY", "VIEWER"];

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const password = arg("password");
  const slug = arg("tenant")?.trim().toLowerCase();
  const tenantName = arg("name") ?? slug;
  const role = (arg("role") ?? "OPERATOR").toUpperCase() as Role;
  if (!email || !password || !slug || !tenantName) {
    throw new Error("Required: --email --password --tenant [--name] [--role] [--seed-demo]");
  }
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error("--tenant must be lowercase letters, numbers, dashes");
  if (!ROLES.includes(role)) throw new Error(`--role must be one of ${ROLES.join(", ")}`);
  if (!process.env.WORKOS_API_KEY) throw new Error("WORKOS_API_KEY is not set");

  const workos = new WorkOS(process.env.WORKOS_API_KEY);
  const existing = await workos.userManagement.listUsers({ email });
  const workosUser = existing.data[0]
    ? await workos.userManagement.updateUser({ userId: existing.data[0].id, password })
    : await workos.userManagement.createUser({ email, password, emailVerified: true });

  const db = new PrismaClient();
  try {
    const tenant = await db.tenant.upsert({
      where: { slug },
      update: { name: tenantName },
      create: { slug, name: tenantName },
    });
    const user = await db.user.upsert({
      where: { email },
      update: { workosId: workosUser.id },
      create: { email, workosId: workosUser.id, name: email.split("@")[0] ?? null },
    });
    await db.membership.upsert({
      where: { userId_tenantId: { userId: user.id, tenantId: tenant.id } },
      update: { role },
      create: { userId: user.id, tenantId: tenant.id, role },
    });
    if (process.argv.includes("--seed-demo") && (await db.well.count({ where: { tenantId: tenant.id } })) === 0) {
      await seedDemoWells(db, tenant.id);
    }
    console.log(`Ready: ${email} -> ${tenant.slug} (${role})`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
