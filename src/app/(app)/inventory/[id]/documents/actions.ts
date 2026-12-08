"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { del, put } from "@vercel/blob";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { DOCUMENT_KINDS, MAX_DOCUMENT_BYTES, MAX_DOCUMENTS_PER_WELL, type DocumentKindValue } from "@/lib/documents/kinds";
import { documentPathname, sniffDocument } from "@/lib/documents/server";

const EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);
const id = z.string().regex(/^[a-z0-9]{1,64}$/i);
const KIND_VALUES = new Set<string>(DOCUMENT_KINDS.map((k) => k.value));

async function editor() {
  const session = await requireSession();
  if (!session.tenantId) throw new Error("Session has no tenant.");
  if (!EDIT_ROLES.has(session.role)) throw new Error("Your role can view documents but not change them.");
  return session;
}

function parseDocumentDate(raw: FormDataEntryValue | null): Date | null | "invalid" {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "invalid";
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "invalid";
  const tomorrow = Date.now() + 24 * 60 * 60 * 1000;
  if (d.getUTCFullYear() < 1900 || d.getTime() > tomorrow) return "invalid";
  return d;
}

export type DocumentFormState = { error: string | null; ok: string | null };

export async function uploadDocument(
  wellId: string,
  _prev: DocumentFormState,
  form: FormData,
): Promise<DocumentFormState> {
  const session = await editor();
  const w = id.safeParse(wellId);
  if (!w.success) return { error: "That well wasn't found.", ok: null };

  const well = await db.well.findFirst({ where: { id: w.data, tenantId: session.tenantId }, select: { id: true } });
  if (!well) return { error: "That well wasn't found.", ok: null };

  const count = await db.wellDocument.count({ where: { tenantId: session.tenantId, wellId: well.id } });
  if (count >= MAX_DOCUMENTS_PER_WELL) {
    return { error: `This well already has ${MAX_DOCUMENTS_PER_WELL} documents. Remove one before adding more.`, ok: null };
  }

  const kind = form.get("kind");
  if (typeof kind !== "string" || !KIND_VALUES.has(kind)) return { error: "Choose what kind of document this is.", ok: null };

  const documentDate = parseDocumentDate(form.get("documentDate"));
  if (documentDate === "invalid") return { error: "Enter a real date that isn't in the future.", ok: null };

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to attach.", ok: null };
  if (file.size > MAX_DOCUMENT_BYTES) return { error: "That file is over 4 MB. Compress it or split it.", ok: null };

  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = sniffDocument(file.name, bytes);
  if (!contentType) {
    return { error: "Attach a PDF, JPEG, PNG, Word (.docx) or Excel (.xlsx) file.", ok: null };
  }

  const rawTitle = form.get("title");
  const title = (typeof rawTitle === "string" && rawTitle.trim() ? rawTitle.trim() : file.name).slice(0, 160);
  const pathname = documentPathname(session.tenantId, well.id, file.name);

  await put(pathname, Buffer.from(bytes), {
    access: "private",
    contentType,
    addRandomSuffix: false,
    allowOverwrite: false,
  });

  try {
    await db.wellDocument.create({
      data: {
        tenantId: session.tenantId,
        wellId: well.id,
        kind: kind as DocumentKindValue,
        title,
        documentDate,
        filename: file.name.slice(0, 200),
        contentType,
        sizeBytes: bytes.length,
        blobPathname: pathname,
        uploadedByUserId: session.userId,
        uploadedByEmail: session.email,
      },
    });
  } catch (err) {
    await del(pathname).catch(() => {});
    throw err;
  }

  revalidatePath(`/inventory/${well.id}/documents`);
  revalidatePath("/inventory");
  return { error: null, ok: `Attached ${title}.` };
}

export async function deleteDocument(wellId: string, documentId: string) {
  const session = await editor();
  const doc = await db.wellDocument.findFirst({
    where: { id: id.parse(documentId), wellId: id.parse(wellId), tenantId: session.tenantId },
    select: { id: true, blobPathname: true },
  });
  if (!doc) return;
  await db.wellDocument.delete({ where: { id: doc.id } });
  await del(doc.blobPathname).catch((err) => console.error("Blob delete failed", doc.id, err));
  revalidatePath(`/inventory/${wellId}/documents`);
  revalidatePath("/inventory");
}
