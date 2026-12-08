"use client";

import { useActionState, useEffect, useRef } from "react";
import { addMember, type FormState } from "@/app/admin/actions";
import { FormMessage, RoleSelect, inputClass, primaryButton } from "./fields";

export function AddMemberForm({ tenantId }: { tenantId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addMember, { status: "idle" });
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "saved") formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-3">
      <input type="hidden" name="tenantId" value={tenantId} />
      <fieldset disabled={pending} className="flex flex-col gap-3 md:flex-row md:items-end">
        <legend className="sr-only">Invite someone</legend>
        <div className="flex flex-1 flex-col gap-2">
          <label htmlFor="member-email" className="text-sm font-medium text-ink">
            Email
          </label>
          <input id="member-email" name="email" type="email" required autoComplete="off" placeholder="name@company.com" className={inputClass} />
        </div>
        <div className="flex flex-col gap-2 md:w-80">
          <label htmlFor="member-role" className="text-sm font-medium text-ink">
            Role
          </label>
          <RoleSelect id="member-role" />
        </div>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Inviting…" : "Invite"}
        </button>
      </fieldset>
      <FormMessage status={state.status} message={state.message} />
    </form>
  );
}
