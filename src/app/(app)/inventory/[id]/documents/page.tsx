import Link from "next/link";
import { notFound } from "next/navigation";
import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { PageHeader, MetaChip } from "@/components/page-chrome";
import { DocumentForm, RemoveDocumentForm } from "@/components/documents/document-form";
import { fmtBytes, kindLabel } from "@/lib/documents/kinds";
import { deleteDocument, uploadDocument } from "./actions";

const EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");

export default async function WellDocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await getTenantContext();
  const { id } = await params;
  if (!/^[a-z0-9]{1,64}$/i.test(id)) notFound();

  const well = await db.well.findFirst({
    where: { id, tenantId: ctx.tenantId },
    select: { id: true, licenceNumber: true, uwi: true },
  });
  if (!well) notFound();

  const documents = await db.wellDocument.findMany({
    where: { tenantId: ctx.tenantId, wellId: well.id },
    orderBy: [{ createdAt: "desc" }],
    select: {
      id: true,
      kind: true,
      title: true,
      documentDate: true,
      filename: true,
      sizeBytes: true,
      uploadedByEmail: true,
      createdAt: true,
    },
  });
  const canEdit = EDIT_ROLES.has(ctx.role);

  return (
    <div>
      <PageHeader
        eyebrow={`Well inventory · Licence ${well.licenceNumber}`}
        title="Well documents"
        italicTail="— kept with the well, included in its audit pack."
        lede="Attach inspection records, field reports, photos, corrective actions and AER correspondence. Files are private to your organisation."
        meta={
          <>
            <MetaChip>
              <Link href="/inventory" className="underline underline-offset-4 hover:text-ink">
                Back to well inventory
              </Link>
            </MetaChip>
            {well.uwi ? <MetaChip>UWI {well.uwi}</MetaChip> : null}
            <MetaChip>
              <a href={`/api/wells/${well.id}/audit-pack`} className="underline underline-offset-4 hover:text-ink">
                Audit pack (PDF)
              </a>
            </MetaChip>
          </>
        }
      />

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section aria-labelledby="add-doc" className="flex flex-col gap-4">
          <h2 id="add-doc" className="text-[28px] font-light leading-tight tracking-[-0.015em]">
            Add a document
          </h2>
          {canEdit ? (
            <DocumentForm action={uploadDocument.bind(null, well.id)} />
          ) : (
            <p className="text-sm leading-relaxed text-ink-60">
              Your role can view and download documents. Ask an owner, operator or compliance lead to add or remove them.
            </p>
          )}
        </section>

        <section aria-labelledby="doc-list" className="flex flex-col gap-4">
          <h2 id="doc-list" className="text-[28px] font-light leading-tight tracking-[-0.015em]">
            On file <span className="font-mono text-base text-ink-60">({documents.length})</span>
          </h2>
          {documents.length === 0 ? (
            <p className="rounded-md border border-dashed border-ink/15 px-4 py-6 text-sm leading-relaxed text-ink-60">
              No documents yet. Anything you attach here appears in section 7 of the audit pack.
            </p>
          ) : (
            <ul className="divide-y divide-ink/10 rounded-md border border-ink/10 bg-paper-soft">
              {documents.map((d) => (
                <li key={d.id} className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="eyebrow">{kindLabel(d.kind)}</span>
                    <span className="text-pretty text-sm text-ink">{d.title}</span>
                    <span className="break-all font-mono text-[11px] text-ink-60">
                      {d.filename} · {fmtBytes(d.sizeBytes)}
                    </span>
                    <span className="font-mono text-[11px] text-ink-45">
                      Dated {day(d.documentDate)} · added {day(d.createdAt)} by {d.uploadedByEmail}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <a
                      href={`/api/wells/${well.id}/documents/${d.id}`}
                      className="font-mono text-[11px] text-ink underline underline-offset-4 hover:text-ink-60"
                      aria-label={`Download ${d.title}`}
                    >
                      Download
                    </a>
                    {canEdit ? <RemoveDocumentForm action={deleteDocument.bind(null, well.id, d.id)} title={d.title} /> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
