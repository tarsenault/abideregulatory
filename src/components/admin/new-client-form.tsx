"use client";

import { useActionState, useState } from "react";
import { createClient, type FormState } from "@/app/admin/actions";
import { Field, FormMessage, RoleSelect, inputClass, primaryButton } from "./fields";

function toSlug(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

export function NewClientForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createClient, { status: "idle" });
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);

  return (
    <form action={action} className="flex flex-col gap-12">
      <fieldset disabled={pending} className="flex flex-col gap-6">
        <legend className="eyebrow mb-6">The client</legend>
        <Field id="name" label="Company name">
          <input
            id="name"
            name="name"
            required
            maxLength={120}
            autoComplete="organization"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!slugEdited) setSlug(toSlug(e.target.value));
            }}
            placeholder="Acme Resources Ltd."
            className={inputClass}
          />
        </Field>
        <Field id="slug" label="Client ID" hint="Lowercase letters, numbers and dashes. It shows in the portal and can't be changed later.">
          <input
            id="slug"
            name="slug"
            required
            maxLength={40}
            spellCheck={false}
            autoComplete="off"
            aria-describedby="slug-hint"
            value={slug}
            onChange={(e) => {
              setSlugEdited(true);
              setSlug(e.target.value.toLowerCase());
            }}
            placeholder="acme-resources"
            className={`${inputClass} font-mono`}
          />
        </Field>
        <Field id="licenseeCode" label="AER licensee (BA) code" hint="Optional. The client can add it later in Settings.">
          <input
            id="licenseeCode"
            name="licenseeCode"
            maxLength={5}
            spellCheck={false}
            autoComplete="off"
            aria-describedby="licenseeCode-hint"
            placeholder="A1B2"
            className={`${inputClass} w-32 font-mono uppercase`}
          />
        </Field>
      </fieldset>

      <fieldset disabled={pending} className="flex flex-col gap-6 border-t border-ink/10 pt-10">
        <legend className="eyebrow mb-6">First user</legend>
        <Field id="ownerEmail" label="Work email" hint="We email them a WorkOS invite to set up their own login. It expires after 7 days.">
          <input
            id="ownerEmail"
            name="ownerEmail"
            type="email"
            required
            autoComplete="off"
            aria-describedby="ownerEmail-hint"
            placeholder="name@company.com"
            className={inputClass}
          />
        </Field>
        <Field id="ownerRole" label="Role">
          <RoleSelect id="ownerRole" name="ownerRole" defaultValue="OWNER" />
        </Field>
      </fieldset>

      <fieldset disabled={pending} className="flex flex-col border-t border-ink/10 pt-10">
        <legend className="eyebrow mb-4">Options</legend>
        <label className="flex cursor-pointer items-start gap-4 border-b border-ink/10 py-5">
          <input type="checkbox" name="aiAddon" className="mt-1 size-4 shrink-0 accent-ink" />
          <span className="flex flex-col gap-1">
            <span className="text-base font-medium text-ink">Turn on Ask Abide</span>
            <span className="text-sm leading-relaxed text-ink-60">The AI add-on, with 2,000,000 tokens a month. You can change the limit after.</span>
          </span>
        </label>
        <label className="flex cursor-pointer items-start gap-4 border-b border-ink/10 py-5">
          <input type="checkbox" name="seedDemo" className="mt-1 size-4 shrink-0 accent-ink" />
          <span className="flex flex-col gap-1">
            <span className="text-base font-medium text-ink">Add sample wells</span>
            <span className="text-sm leading-relaxed text-ink-60">For demo and trial accounts only. Leave this off for a real client.</span>
          </span>
        </label>
      </fieldset>

      <div className="flex flex-col gap-3">
        <div>
          <button type="submit" disabled={pending} className={primaryButton}>
            {pending ? "Creating client…" : "Create client and send invite"}
          </button>
        </div>
        <FormMessage status={state.status} message={state.message} />
      </div>
    </form>
  );
}
