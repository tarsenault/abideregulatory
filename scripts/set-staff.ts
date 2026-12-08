// Grants or removes access to the staff admin console at /admin.
//   npx tsx scripts/set-staff.ts you@abideregulatory.com on
//   npx tsx scripts/set-staff.ts you@abideregulatory.com off
// Staff status can only be changed here, never from the console.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const [rawEmail, state] = process.argv.slice(2);
  const email = rawEmail?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (state !== "on" && state !== "off")) {
    throw new Error("Usage: set-staff.ts <email> on|off");
  }
  const isStaff = state === "on";
  const user = isStaff
    ? await db.user.upsert({ where: { email }, update: { isStaff }, create: { email, isStaff, name: email.split("@")[0] ?? null } })
    : await db.user.update({ where: { email }, data: { isStaff } });
  console.log(`${user.email}: staff ${user.isStaff ? "on" : "off"}${user.workosId ? "" : " · no Abide login yet; invite them from a client page or create one in WorkOS"}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
