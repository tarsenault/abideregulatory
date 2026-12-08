"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { seedDemoWells } from "@/lib/demo-wells";
import { requireStaff, type Staff } from "@/lib/admin/staff";
import { adminEvent } from "@/lib/admin/audit";
import { invite, resend, revokePending, type InviteOutcome } from "@/lib/admin/invite";
import { ROLES, type RoleName } from "@/lib/admin/roles";

export type FormState = { status: "idle" | "saved" | "error"; message?: string };

const email = z.string().trim().toLowerCase().email("Enter a valid email address.").max(254);
const role = z.enum(ROLES);
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/, "Use 2–40 lowercase letters, numbers and dashes, like acme-resources.");
const licensee = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => v === "" || /^[A-Z0-9]{4,5}$/.test(v), "AER licensee codes are 4 or 5 letters and numbers, like A1B2.");
const checkbox = z.preprocess((v) => v === "on", z.boolean());

function firstError(err: z.ZodError) {
  return err.issues[0]?.message ?? "Check the form and try again.";
}

function inviteSentence(outcome: InviteOutcome, address: string) {
  if (outcome.kind === "invited") return `Invite emailed to ${address}.`;
  if (outcome.kind === "existing-login") return `${address} already has an Abide login and can sign in now.`;
  return outcome.reason;
}

// Adds the user row and membership, then sends the invite once the database
// change has committed, so a failed email never leaves a half-created member.
async function addMembership(staff: Staff, tenantId: string, address: string, memberRole: RoleName) {
  const user = await db.user.upsert({
    where: { email: address },
    update: {},
    create: { email: address, name: address.split("@")[0] ?? null },
    include: { memberships: { include: { tenant: { select: { name: true } } } } },
  });
  if (user.memberships.some((m) => m.tenantId === tenantId)) {
    return { ok: false as const, message: `${address} is already a member of this client.` };
  }
  const otherClients = user.memberships.map((m) => m.tenant.name);

  await db.$transaction([
    db.membership.create({ data: { userId: user.id, tenantId, role: memberRole } }),
    adminEvent(staff, tenantId, "member.added", { email: address, role: memberRole }),
  ]);

  let outcome: InviteOutcome;
  if (user.workosId) {
    outcome = { kind: "existing-login", workosId: user.workosId };
  } else {
    outcome = await invite(address, staff.workosId);
    if (outcome.kind === "existing-login") {
      await db.user.update({ where: { id: user.id }, data: { workosId: outcome.workosId } });
    }
    if (outcome.kind === "invited") await adminEvent(staff, tenantId, "invite.sent", { email: address });
  }

  const note =
    otherClients.length > 0
      ? ` They already belong to ${otherClients.join(", ")}. The portal opens their first client, so they won't see this one until client switching is added.`
      : "";
  return { ok: true as const, outcome, message: inviteSentence(outcome, address) + note };
}

const createClientSchema = z.object({
  name: z.string().trim().min(2, "Enter the client's name.").max(120),
  slug,
  licenseeCode: licensee,
  ownerEmail: email,
  ownerRole: role,
  seedDemo: checkbox,
  aiAddon: checkbox,
});

export async function createClient(_prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const parsed = createClientSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: firstError(parsed.error) };
  const input = parsed.data;

  if (await db.tenant.findUnique({ where: { slug: input.slug }, select: { id: true } })) {
    return { status: "error", message: `The ID ${input.slug} is already taken. Pick another.` };
  }
  if (input.licenseeCode && !(await db.aerWell.count({ where: { licenseeCode: input.licenseeCode } }))) {
    return { status: "error", message: `AER lists no wells under ${input.licenseeCode}. Check the code or leave it blank.` };
  }

  const tenant = await db.tenant.create({
    data: {
      name: input.name,
      slug: input.slug,
      aerLicenseeCode: input.licenseeCode || null,
      aiAddonEnabled: input.aiAddon,
    },
  });
  await adminEvent(staff, tenant.id, "client.created", {
    name: input.name,
    slug: input.slug,
    licenseeCode: input.licenseeCode || null,
    aiAddon: input.aiAddon,
  });

  const added = await addMembership(staff, tenant.id, input.ownerEmail, input.ownerRole);

  if (input.seedDemo) {
    const count = await seedDemoWells(db, tenant.id);
    await adminEvent(staff, tenant.id, "demo_wells.seeded", { count });
  }

  revalidatePath("/admin");
  const notice = added.ok ? added.message : "";
  redirect(`/admin/clients/${tenant.slug}?notice=${encodeURIComponent(`Client created. ${notice}`.trim())}`);
}

const addMemberSchema = z.object({ tenantId: z.string().min(1), email, role });

export async function addMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const parsed = addMemberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: firstError(parsed.error) };
  const tenant = await db.tenant.findUnique({ where: { id: parsed.data.tenantId }, select: { id: true, slug: true } });
  if (!tenant) return { status: "error", message: "That client no longer exists." };

  const added = await addMembership(staff, tenant.id, parsed.data.email, parsed.data.role);
  if (!added.ok) return { status: "error", message: added.message };
  revalidatePath(`/admin/clients/${tenant.slug}`);
  revalidatePath("/admin");
  return { status: "saved", message: added.message };
}

const memberSchema = z.discriminatedUnion("intent", [
  z.object({ intent: z.literal("role"), membershipId: z.string().min(1), role }),
  z.object({ intent: z.literal("remove"), membershipId: z.string().min(1) }),
  z.object({ intent: z.literal("resend"), membershipId: z.string().min(1) }),
]);

export async function updateMember(_prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const parsed = memberSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: firstError(parsed.error) };
  const input = parsed.data;

  const membership = await db.membership.findUnique({
    where: { id: input.membershipId },
    include: { user: true, tenant: { select: { id: true, slug: true } } },
  });
  if (!membership) return { status: "error", message: "That member was already removed. Refresh the page." };
  const { user, tenant } = membership;

  const losingOwner =
    membership.role === "OWNER" && (input.intent === "remove" || (input.intent === "role" && input.role !== "OWNER"));
  if (losingOwner) {
    const owners = await db.membership.count({ where: { tenantId: tenant.id, role: "OWNER" } });
    if (owners <= 1) return { status: "error", message: "Every client needs an owner. Make someone else an owner first." };
  }

  let message: string;
  if (input.intent === "role") {
    if (input.role === membership.role) return { status: "saved", message: "No change." };
    await db.$transaction([
      db.membership.update({ where: { id: membership.id }, data: { role: input.role } }),
      adminEvent(staff, tenant.id, "member.role_changed", { email: user.email, from: membership.role, to: input.role }),
    ]);
    message = "Role updated.";
  } else if (input.intent === "remove") {
    await db.$transaction([
      db.membership.delete({ where: { id: membership.id } }),
      adminEvent(staff, tenant.id, "member.removed", { email: user.email, role: membership.role }),
    ]);
    const remaining = await db.membership.count({ where: { userId: user.id } });
    if (!user.workosId && remaining === 0) await revokePending(user.email);
    message = `${user.email} removed. Their login stays, but they no longer see this client.`;
  } else {
    if (user.workosId) return { status: "saved", message: `${user.email} already has a login.` };
    const outcome = await resend(user.email, staff.workosId);
    if (outcome.kind === "existing-login") {
      await db.user.update({ where: { id: user.id }, data: { workosId: outcome.workosId } });
    }
    if (outcome.kind === "invited") await adminEvent(staff, tenant.id, "invite.resent", { email: user.email });
    if (outcome.kind === "not-sent") return { status: "error", message: outcome.reason };
    message = inviteSentence(outcome, user.email);
  }

  revalidatePath(`/admin/clients/${tenant.slug}`);
  revalidatePath("/admin");
  return { status: "saved", message };
}

const aiSchema = z.object({
  tenantId: z.string().min(1),
  enabled: checkbox,
  limit: z.coerce.number().int("Use a whole number of tokens.").min(0).max(1_000_000_000),
});

export async function updateAiAddon(_prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await requireStaff();
  const parsed = aiSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: firstError(parsed.error) };
  const { tenantId, enabled, limit } = parsed.data;

  const tenant = await db.tenant.findUnique({
    where: { id: tenantId },
    select: { slug: true, aiAddonEnabled: true, aiMonthlyTokenLimit: true },
  });
  if (!tenant) return { status: "error", message: "That client no longer exists." };
  if (tenant.aiAddonEnabled === enabled && tenant.aiMonthlyTokenLimit === limit) {
    return { status: "saved", message: "No changes to save." };
  }

  await db.$transaction([
    db.tenant.update({ where: { id: tenantId }, data: { aiAddonEnabled: enabled, aiMonthlyTokenLimit: limit } }),
    adminEvent(staff, tenantId, "ai_addon.updated", {
      from: { enabled: tenant.aiAddonEnabled, limit: tenant.aiMonthlyTokenLimit },
      to: { enabled, limit },
    }),
  ]);
  revalidatePath(`/admin/clients/${tenant.slug}`);
  revalidatePath("/admin");
  revalidatePath("/assistant");
  return { status: "saved", message: enabled ? "Ask Abide is on for this client." : "Ask Abide is off for this client." };
}
