"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { SubmitButton } from "@/components/submit-button";
import { DOCUMENT_ACCEPT, DOCUMENT_KINDS } from "@/lib/documents/kinds";
import type { DocumentFormState } from "@/app/(app)/inventory/[id]/documents/actions";

type UploadAction = (prev: DocumentFormState, form: FormData) => Promise<DocumentFormState>;

const field =
  "w-full rounded-md border border-ink/15 bg-paper px-3 py-2 text-sm text-ink focus:border-ink/40 focus:outline-none";

export function DocumentForm({ action }: { action: UploadAction }) {
  const [state, formAction] = useActionState(action, { error: null, ok: null });
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);

  return (
    <form ref={form} action={formAction} className="flex flex-col gap-4 rounded-md border border-ink/10 bg-paper-soft p-6">
      <div className="flex flex-col gap-2">
        <label htmlFor="doc-file" className="eyebrow">
          File
        </label>
        <input
          id="doc-file"
          name="file"
          type="file"
          required
          accept={DOCUMENT_ACCEPT}
          aria-describedby="doc-file-help"
          className="block w-full text-sm text-ink file:mr-4 file:rounded-full file:border file:border-ink/20 file:bg-paper file:px-4 file:py-2 file:text-sm file:text-ink hover:file:border-ink/40"
        />
        <p id="doc-file-help" className="text-sm leading-relaxed text-ink-60">
          PDF, JPEG, PNG, Word or Excel, up to 4 MB. PDFs and images are included in the well&apos;s audit pack.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label htmlFor="doc-kind" className="eyebrow">
            Kind
          </label>
          <select id="doc-kind" name="kind" required defaultValue="" className={field}>
            <option value="" disabled>
              Choose…
            </option>
            {DOCUMENT_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="doc-date" className="eyebrow">
            Document date <span className="normal-case text-ink-45">(optional)</span>
          </label>
          <input id="doc-date" name="documentDate" type="date" className={field} />
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="doc-title" className="eyebrow">
          Title <span className="normal-case text-ink-45">(optional, defaults to the file name)</span>
        </label>
        <input id="doc-title" name="title" type="text" maxLength={160} className={field} />
      </div>

      {state.error ? (
        <p role="alert" className="rounded-md bg-flag-tint px-4 py-3 text-sm text-flag">
          {state.error}
        </p>
      ) : null}
      {state.ok ? (
        <p role="status" className="text-sm text-prairie-field">
          {state.ok}
        </p>
      ) : null}
      <div>
        <SubmitButton pendingLabel="Uploading…">Attach document</SubmitButton>
      </div>
    </form>
  );
}

function RemoveButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={label}
      onClick={(e) => {
        if (!window.confirm("Remove this document? The file is deleted and can't be recovered.")) e.preventDefault();
      }}
      className="font-mono text-[11px] text-ink-60 underline underline-offset-4 hover:text-flag disabled:opacity-60"
    >
      {pending ? "Removing…" : "Remove"}
    </button>
  );
}

export function RemoveDocumentForm({ action, title }: { action: () => Promise<void>; title: string }) {
  return (
    <form action={action}>
      <RemoveButton label={`Remove ${title}`} />
    </form>
  );
}
