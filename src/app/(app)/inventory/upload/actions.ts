"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { readSheet, MAX_UPLOAD_BYTES } from "@/lib/well-import/parse";
import { checkRows } from "@/lib/well-import/rows";
import { stageUpload, commitUpload as commit } from "@/lib/well-import/server";

const EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);
const id = z.string().min(1).max(64);

async function editor() {
  const session = await requireSession();
  if (!session.tenantId) throw new Error("Session has no tenant.");
  if (!EDIT_ROLES.has(session.role)) throw new Error("Your role can view uploads but not change them.");
  return session;
}

export type UploadState = { error: string | null };

export async function uploadWells(_prev: UploadState, form: FormData): Promise<UploadState> {
  const session = await editor();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to upload." };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "That file is over 5 MB. Split it into smaller files." };

  const sheet = await readSheet({ name: file.name, bytes: await file.arrayBuffer() });
  if ("error" in sheet) return { error: sheet.error };
  const checked = checkRows(sheet);
  if ("error" in checked) return { error: checked.error };

  const upload = await stageUpload({
    tenantId: session.tenantId,
    userId: session.userId,
    filename: file.name,
    rows: checked.rows,
  });
  revalidatePath("/inventory/upload");
  redirect(`/inventory/upload/${upload.id}`);
}

async function reviewable(tenantId: string, uploadId: string) {
  const upload = await db.upload.findFirst({ where: { id: uploadId, tenantId, status: "REVIEW" }, select: { id: true } });
  if (!upload) throw new Error("This upload has already been imported or discarded.");
}

export async function decideRow(uploadId: string, rowId: string, decision: "ACCEPTED" | "SKIPPED") {
  const session = await editor();
  const u = id.parse(uploadId);
  await reviewable(session.tenantId, u);
  await db.uploadRow.updateMany({
    where: { id: id.parse(rowId), uploadId: u, tenantId: session.tenantId, ...(decision === "ACCEPTED" ? { errors: { isEmpty: true } } : {}) },
    data: { decision: z.enum(["ACCEPTED", "SKIPPED"]).parse(decision) },
  });
  revalidatePath(`/inventory/upload/${u}`);
}

// Pick a different AER wellbore from the row's alternatives.
export async function chooseCandidate(uploadId: string, rowId: string, aerUwi: string) {
  const session = await editor();
  const u = id.parse(uploadId);
  await reviewable(session.tenantId, u);
  const row = await db.uploadRow.findFirst({ where: { id: id.parse(rowId), uploadId: u, tenantId: session.tenantId } });
  if (!row || !row.candidates.includes(aerUwi) || row.aerUwi === null) return;
  await db.uploadRow.update({
    where: { id: row.id },
    data: {
      aerUwi,
      candidates: [row.aerUwi, ...row.candidates.filter((c) => c !== aerUwi)],
      match: "MEDIUM",
      matchReason: "AER wellbore chosen by you from the alternatives",
      decision: row.errors.length ? row.decision : "ACCEPTED",
    },
  });
  revalidatePath(`/inventory/upload/${u}`);
}

export async function acceptLevel(uploadId: string, level: "HIGH" | "MEDIUM") {
  const session = await editor();
  const u = id.parse(uploadId);
  await reviewable(session.tenantId, u);
  await db.uploadRow.updateMany({
    where: {
      uploadId: u,
      tenantId: session.tenantId,
      decision: "PENDING",
      errors: { isEmpty: true },
      match: { in: level === "HIGH" ? ["HIGH"] : ["HIGH", "MEDIUM"] },
    },
    data: { decision: "ACCEPTED" },
  });
  revalidatePath(`/inventory/upload/${u}`);
}

export async function importUpload(uploadId: string) {
  const session = await editor();
  const u = id.parse(uploadId);
  await commit(session.tenantId, u);
  revalidatePath("/inventory");
  revalidatePath("/closure");
  revalidatePath("/inventory/upload");
  redirect(`/inventory/upload/${u}`);
}

export async function discardUpload(uploadId: string) {
  const session = await editor();
  const u = id.parse(uploadId);
  await db.upload.updateMany({ where: { id: u, tenantId: session.tenantId, status: "REVIEW" }, data: { status: "DISCARDED" } });
  revalidatePath("/inventory/upload");
  redirect("/inventory/upload");
}
