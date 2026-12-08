"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { MAX_SPEND_CENTS, SPEND_CATEGORIES, albertaToday, spendYears, type SpendCategoryValue } from "@/lib/closure-spend/categories";

const EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);
const id = z.string().regex(/^[a-z0-9]{1,64}$/i);
const CATEGORY_VALUES = new Set<string>(SPEND_CATEGORIES.map((c) => c.value));

async function editor() {
  const session = await requireSession();
  if (!session.tenantId) throw new Error("Session has no tenant.");
  if (!EDIT_ROLES.has(session.role)) throw new Error("Your role can view closure spend but not change it.");
  return session;
}

function parseCents(raw: FormDataEntryValue | null): bigint | null {
  if (typeof raw !== "string") return null;
  const s = raw.replace(/[$,\s]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  const [whole = "0", frac = ""] = s.split(".");
  const cents = BigInt(whole) * 100n + BigInt(frac.padEnd(2, "0"));
  return cents > 0n && cents <= MAX_SPEND_CENTS ? cents : null;
}

function parseWorkDate(raw: FormDataEntryValue | null, year: number): Date | null | "invalid" {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "invalid";
  const d = new Date(`${raw}T00:00:00Z`);
  // JS rolls dates like Feb 31 over to March, so require the date to round-trip unchanged.
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) return "invalid";
  if (d.getUTCFullYear() !== year || raw > albertaToday()) return "invalid";
  return d;
}

const text = (raw: FormDataEntryValue | null, max: number) =>
  typeof raw === "string" && raw.trim() ? raw.trim().slice(0, max) : null;

export type SpendFormState = { error: string | null; ok: string | null };

export async function addSpend(_prev: SpendFormState, form: FormData): Promise<SpendFormState> {
  const session = await editor();

  const w = id.safeParse(form.get("wellId"));
  if (!w.success) return { error: "Choose a well.", ok: null };
  const well = await db.well.findFirst({
    where: { id: w.data, tenantId: session.tenantId },
    select: { id: true, licenceNumber: true },
  });
  if (!well) return { error: "That well wasn't found.", ok: null };

  const year = Number(form.get("spendYear"));
  if (!spendYears().includes(year)) return { error: "Choose a spend year.", ok: null };

  const category = form.get("category");
  if (typeof category !== "string" || !CATEGORY_VALUES.has(category)) {
    return { error: "Choose the type of closure work.", ok: null };
  }

  const amountCents = parseCents(form.get("amount"));
  if (amountCents === null) return { error: "Enter an amount above $0 and up to $100 million, e.g. 48250.00.", ok: null };

  const workDate = parseWorkDate(form.get("workDate"), year);
  if (workDate === "invalid") return { error: `The work date must be a real date in ${year}, not in the future.`, ok: null };

  await db.closureSpend.create({
    data: {
      tenantId: session.tenantId,
      wellId: well.id,
      spendYear: year,
      category: category as SpendCategoryValue,
      amountCents,
      workDate,
      reference: text(form.get("reference"), 80),
      notes: text(form.get("notes"), 500),
      recordedById: session.userId,
      recordedByEmail: session.email,
    },
  });

  revalidatePath("/closure/spend");
  return { error: null, ok: `Recorded ${year} spend against licence ${well.licenceNumber}.` };
}

export async function deleteSpend(spendId: string): Promise<void> {
  const session = await editor();
  const s = id.safeParse(spendId);
  if (!s.success) return;
  await db.closureSpend.deleteMany({ where: { id: s.data, tenantId: session.tenantId } });
  revalidatePath("/closure/spend");
}
