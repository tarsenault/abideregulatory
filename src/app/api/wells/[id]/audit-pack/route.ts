import { requireSession } from "@/lib/auth";
import { getTenantContext } from "@/lib/tenant";
import { buildAuditPackPdf, loadAuditPack } from "@/lib/audit-pack/build";
import { MERGEABLE_TYPES, readDocumentBytes } from "@/lib/documents/server";

export const maxDuration = 60;

// Keeps a pack with many large scans from exhausting function memory.
const MAX_ATTACHED_BYTES = 40 * 1024 * 1024;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getTenantContext();
  const session = await requireSession();
  const { id } = await params;
  if (!/^[a-z0-9]{1,64}$/i.test(id)) {
    return Response.json({ error: "Invalid well." }, { status: 400 });
  }

  const pack = await loadAuditPack(ctx.tenantId, id);
  if (!pack) return Response.json({ error: "Well not found." }, { status: 404 });

  const files = new Map<string, Uint8Array | string>();
  let total = 0;
  for (const d of pack.documents) {
    if (!MERGEABLE_TYPES.has(d.contentType)) continue;
    if (total + d.sizeBytes > MAX_ATTACHED_BYTES) {
      files.set(d.id, "pack size limit reached; download from the portal");
      continue;
    }
    try {
      const bytes = await readDocumentBytes(d.blobPathname);
      if (!bytes) {
        files.set(d.id, "file missing from storage");
        continue;
      }
      total += bytes.length;
      files.set(d.id, bytes);
    } catch (err) {
      console.error("Audit pack attachment fetch failed", d.id, err);
      files.set(d.id, "file could not be fetched; download from the portal");
    }
  }

  const bytes = await buildAuditPackPdf(pack, session.email, new Date(), files);
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `abide-audit-pack-${pack.well.licenceNumber}-${stamp}`.replace(/[^a-z0-9-]/gi, "");

  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
