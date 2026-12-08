import "server-only";
import { randomUUID } from "node:crypto";
import { get } from "@vercel/blob";

const TYPES = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

// PDFs and images can be merged into the audit pack; Office files are listed only.
export const MERGEABLE_TYPES = new Set<string>([TYPES.pdf, TYPES.jpg, TYPES.png]);

// The browser's declared type is not trusted: the extension must agree with the
// file's leading bytes, and the stored content type comes from this check.
export function sniffDocument(name: string, bytes: Uint8Array): string | null {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (ext === "pdf" && starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return TYPES.pdf;
  if ((ext === "jpg" || ext === "jpeg") && starts(0xff, 0xd8, 0xff)) return TYPES.jpg;
  if (ext === "png" && starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return TYPES.png;
  if ((ext === "docx" || ext === "xlsx") && starts(0x50, 0x4b, 0x03, 0x04)) return TYPES[ext];
  return null;
}

export function safeFilename(name: string) {
  const cleaned = name
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^[._]+/, "")
    .slice(-120);
  return cleaned || "file";
}

export function documentPathname(tenantId: string, wellId: string, filename: string) {
  return `tenants/${tenantId}/wells/${wellId}/${randomUUID()}-${safeFilename(filename)}`;
}

export async function readDocumentBytes(pathname: string): Promise<Uint8Array | null> {
  const result = await get(pathname, { access: "private" });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  return new Uint8Array(await new Response(result.stream).arrayBuffer());
}
