"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { setActiveTenant } from "@/lib/auth";

const TENANT_ID = /^[A-Za-z0-9_-]{1,64}$/;

export async function switchClient(formData: FormData) {
  const tenantId = formData.get("tenantId");
  if (typeof tenantId === "string" && TENANT_ID.test(tenantId)) {
    await setActiveTenant(tenantId);
    revalidatePath("/", "layout");
  }
  redirect("/dashboard");
}
