import { get } from "@vercel/blob";
import { db } from "@/lib/db";
import { getTenantContext } from "@/lib/tenant";
import { safeFilename } from "@/lib/documents/server";

const ID = /^[a-z0-9]{1,64}$/i;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; documentId: string }> }) {
  const ctx = await getTenantContext();
  const { id, documentId } = await params;
  if (!ID.test(id) || !ID.test(documentId)) return Response.json({ error: "Not found." }, { status: 404 });

  const doc = await db.wellDocument.findFirst({
    where: { id: documentId, wellId: id, tenantId: ctx.tenantId },
    select: { blobPathname: true, filename: true, contentType: true },
  });
  if (!doc) return Response.json({ error: "Not found." }, { status: 404 });

  const result = await get(doc.blobPathname, { access: "private" });
  if (!result || result.statusCode !== 200 || !result.stream) {
    return Response.json({ error: "The file is missing from storage." }, { status: 404 });
  }

  return new Response(result.stream, {
    headers: {
      "Content-Type": doc.contentType,
      "Content-Disposition": `attachment; filename="${safeFilename(doc.filename)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
