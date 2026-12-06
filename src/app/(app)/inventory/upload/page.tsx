import Link from "next/link";
import { getTenantContext } from "@/lib/tenant";
import { db } from "@/lib/db";
import { PageHeader, Section, MetaChip } from "@/components/page-chrome";
import { UploadForm } from "@/components/upload/upload-form";
import { TEMPLATE_COLUMNS } from "@/lib/well-import/template";
import { latestAerRelease } from "@/lib/well-import/server";

const EDIT_ROLES = new Set(["OWNER", "OPERATOR", "COMPLIANCE"]);
const STATUS_COPY = { REVIEW: "Waiting for review", IMPORTED: "Imported", DISCARDED: "Discarded" } as const;

export default async function UploadPage() {
  const ctx = await getTenantContext();
  const [release, uploads] = await Promise.all([
    latestAerRelease(),
    db.upload.findMany({ where: { tenantId: ctx.tenantId }, orderBy: { uploadedAt: "desc" }, take: 20 }),
  ]);
  const canEdit = EDIT_ROLES.has(ctx.role);

  return (
    <div>
      <PageHeader
        eyebrow="Well inventory · Upload"
        title="Bring in your well list"
        italicTail="— matched to the AER before it lands."
        lede="Fill in the template, upload it, and each row is checked and matched to the AER's ST37 list of wells in Alberta. You review the matches before anything is added to your inventory."
        meta={
          <>
            <MetaChip>
              <Link href="/inventory" className="underline underline-offset-4 hover:text-ink">
                Back to well inventory
              </Link>
            </MetaChip>
            <MetaChip>
              {release ? `AER data · ${release.release} · ${release.rowCount.toLocaleString("en-CA")} wellbores` : "AER data · not loaded yet"}
            </MetaChip>
          </>
        }
      />

      {!release ? (
        <p role="status" className="mt-8 max-w-2xl rounded-md bg-flag-tint px-4 py-3 text-sm leading-relaxed text-flag">
          The AER well list hasn&apos;t been loaded yet, so uploads can be checked but every row will show as not
          matched. Matching starts working once the ST37 import has run.
        </p>
      ) : null}

      <div className="mt-10 grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="step-template" className="flex flex-col gap-4">
          <h2 id="step-template" className="text-[28px] font-light leading-tight tracking-[-0.015em]">
            1. Download the template
          </h2>
          <div className="flex flex-wrap gap-3">
            <a href="/api/well-template" className="inline-flex items-center rounded-full bg-ink px-4 py-2 text-sm text-paper-soft hover:bg-ink-soft">
              Excel template (.xlsx)
            </a>
            <a href="/api/well-template?format=csv" className="inline-flex items-center rounded-full border border-ink/20 bg-paper-soft px-4 py-2 text-sm text-ink hover:border-ink/40">
              CSV template
            </a>
          </div>
          <dl className="divide-y divide-ink/10 rounded-md border border-ink/10 bg-paper-soft">
            {TEMPLATE_COLUMNS.map((c) => (
              <div key={c.key} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:gap-4">
                <dt className="w-56 shrink-0 text-sm text-ink">
                  {c.header}
                  {c.required ? <span className="ml-2 font-mono text-[11px] text-flag">required</span> : null}
                </dt>
                <dd className="text-sm leading-relaxed text-ink-60">{c.help}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm leading-relaxed text-ink-60">
            Your own column names work too, as long as they&apos;re close (for example &quot;License #&quot; or
            &quot;Well ID&quot;).
          </p>
        </section>

        <section aria-labelledby="step-upload" className="flex flex-col gap-4">
          <h2 id="step-upload" className="text-[28px] font-light leading-tight tracking-[-0.015em]">
            2. Upload it
          </h2>
          {canEdit ? (
            <UploadForm />
          ) : (
            <p className="rounded-md border border-ink/10 bg-paper-soft p-6 text-sm text-ink-60">
              Your role can view uploads but not add wells. Ask an owner or operator to upload.
            </p>
          )}
        </section>
      </div>

      <Section eyebrow="History" title="Recent uploads">
        {uploads.length === 0 ? (
          <p className="text-sm text-ink-60">No uploads yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border border-ink/10 bg-paper-soft">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-ink/10 font-mono text-[11px] uppercase tracking-[0.04em] text-ink-45">
                <tr>
                  <th scope="col" className="px-4 py-3 font-normal">File</th>
                  <th scope="col" className="px-4 py-3 font-normal">Uploaded</th>
                  <th scope="col" className="px-4 py-3 text-right font-normal">Rows</th>
                  <th scope="col" className="px-4 py-3 text-right font-normal">Imported</th>
                  <th scope="col" className="px-4 py-3 font-normal">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/10">
                {uploads.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <Link href={`/inventory/upload/${u.id}`} className="underline underline-offset-4 hover:text-ink-60">
                        {u.filename}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-ink-60">{u.uploadedAt.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}</td>
                    <td className="px-4 py-3 text-right font-mono">{u.rowCount}</td>
                    <td className="px-4 py-3 text-right font-mono">{u.status === "IMPORTED" ? u.importedCount : "—"}</td>
                    <td className="px-4 py-3 text-ink-60">{STATUS_COPY[u.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}
