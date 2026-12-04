"use server";

import { redirect } from "next/navigation";
import { setStubSession } from "@/lib/auth";
import { env } from "@/lib/env";
import { db } from "@/lib/db";
import { seedTenantDemoWells } from "@/lib/seed-demo";
import type { Role } from "@prisma/client";

const VALID_ROLES: Role[] = [
  "OWNER",
  "OPERATOR",
  "COMPLIANCE",
  "CONSULTANT_READONLY",
  "VIEWER",
];

export async function stubLoginAction(formData: FormData) {
  if (env.AUTH_MODE !== "stub") {
    throw new Error("Stub login is only available when AUTH_MODE=stub");
  }

  const emailRaw = String(formData.get("email") ?? "").trim().toLowerCase();
  const slugRaw = String(formData.get("tenantSlug") ?? "").trim().toLowerCase();
  const roleRaw = String(formData.get("role") ?? "OWNER");

  const email = emailRaw || "hello@abideregulatory.com";
  const tenantSlug = (slugRaw || "demo-operator").replace(/[^a-z0-9-]/g, "-");
  const role: Role = (VALID_ROLES as string[]).includes(roleRaw)
    ? (roleRaw as Role)
    : "OWNER";

  // Upsert tenant + user + membership so a real DB row backs the session.
  const tenant = await db.tenant.upsert({
    where: { slug: tenantSlug },
    update: {},
    create: {
      slug: tenantSlug,
      name: tenantSlug
        .split("-")
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(" "),
    },
  });

  const user = await db.user.upsert({
    where: { email },
    update: {},
    create: { email, name: email.split("@")[0] ?? null },
  });

  await db.membership.upsert({
    where: { userId_tenantId: { userId: user.id, tenantId: tenant.id } },
    update: { role },
    create: { userId: user.id, tenantId: tenant.id, role },
  });

  // First time this tenant logs in with no wells yet: seed a small demo set so
  // the client has something to see. Idempotent — subsequent logins skip it.
  const wellCount = await db.well.count({ where: { tenantId: tenant.id } });
  if (wellCount === 0) {
    await seedTenantDemoWells(tenant.id);
  }

  await setStubSession({
    userId: user.id,
    email: user.email,
    name: user.name,
    tenantId: tenant.id,
    tenantSlug: tenant.slug,
    role,
  });
  redirect("/dashboard");
}
