"use client";

import { useActionState } from "react";
import { uploadWells, type UploadState } from "@/app/(app)/inventory/upload/actions";
import { SubmitButton } from "@/components/submit-button";

export function UploadForm() {
  const [state, action] = useActionState<UploadState, FormData>(uploadWells, { error: null });
  return (
    <form action={action} className="flex flex-col gap-4 rounded-md border border-ink/10 bg-paper-soft p-6">
      <label htmlFor="file" className="eyebrow">
        Well list file
      </label>
      <input
        id="file"
        name="file"
        type="file"
        required
        accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        aria-describedby="file-help"
        className="block w-full text-sm text-ink file:mr-4 file:rounded-full file:border file:border-ink/20 file:bg-paper file:px-4 file:py-2 file:text-sm file:text-ink hover:file:border-ink/40"
      />
      <p id="file-help" className="text-sm leading-relaxed text-ink-60">
        .xlsx or .csv, up to 5 MB and 5,000 wells. Nothing is added to your well list until you review the matches and
        choose Import.
      </p>
      {state.error ? (
        <p role="alert" className="rounded-md bg-flag-tint px-4 py-3 text-sm text-flag">
          {state.error}
        </p>
      ) : null}
      <div>
        <SubmitButton pendingLabel="Checking and matching…">Upload and match</SubmitButton>
      </div>
    </form>
  );
}
