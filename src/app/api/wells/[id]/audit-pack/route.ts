import { requireSession } from "@/lib/auth";
import { getTenantContext } from "@/lib/tenant";
import { buildAuditPackPdf, loadAuditPack } from "@/lib/audit-pack/build";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getTenantContext();
  const session = await requireSession();
  const { id } = await params;
  if (!/^[a-z0-9]{1,64}$/i.test(id)) {
    return Response.json({ error: "Invalid well." }, { status: 400 });
  }

  const pack = await loadAuditPack(ctx.tenantId, id);
  if (!pack) return Response.json({ error: "Well not found." }, { status: 404 });

  const bytes = await buildAuditPackPdf(pack, session.email);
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
