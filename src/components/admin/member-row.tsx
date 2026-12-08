"use client";

import { useActionState } from "react";
import { updateMember, type FormState } from "@/app/admin/actions";
import { ROLES, ROLE_LABELS } from "@/lib/admin/roles";
import { FormMessage, secondaryButton } from "./fields";

export type MemberView = {
  membershipId: string;
  email: string;
  role: string;
  hasLogin: boolean;
  addedOn: string;
  otherClients: number;
};

export function MemberRow({ member }: { member: MemberView }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateMember, { status: "idle" });
  const selectId = `role-${member.membershipId}`;

  return (
    <li className="flex flex-col gap-3 border-b border-ink/10 py-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="truncate text-base text-ink">{member.email}</span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] tracking-[0.02em] text-ink-45">
            <span className={member.hasLogin ? "text-moss" : "text-flag"}>{member.hasLogin ? "Active login" : "Invite pending"}</span>
            <span>Added {member.addedOn}</span>
            {member.otherClients > 0 ? <span>Also in {member.otherClients} other client{member.otherClients === 1 ? "" : "s"}</span> : null}
          </span>
        </div>

        <form action={action} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="membershipId" value={member.membershipId} />
          <label htmlFor={selectId} className="sr-only">
            Role for {member.email}
          </label>
          <select
            id={selectId}
            name="role"
            defaultValue={member.role}
            disabled={pending}
            className="rounded-md border border-ink/20 bg-paper px-3 py-2 text-sm text-ink focus:border-ink/50 focus:outline-none"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <button type="submit" name="intent" value="role" disabled={pending} className={secondaryButton}>
            Save role
          </button>
          {!member.hasLogin ? (
            <button type="submit" name="intent" value="resend" disabled={pending} className={secondaryButton}>
              Resend invite
            </button>
          ) : null}
          <button
            type="submit"
            name="intent"
            value="remove"
            disabled={pending}
            onClick={(e) => {
              if (!window.confirm(`Remove ${member.email} from this client? Their login stays, but they lose access to this client's data.`)) {
                e.preventDefault();
              }
            }}
            className="inline-flex items-center rounded-full px-3 py-2 text-sm text-flag transition-colors hover:bg-flag-tint disabled:opacity-60"
          >
            Remove
          </button>
        </form>
      </div>
      {state.message ? <FormMessage status={state.status} message={state.message} /> : null}
    </li>
  );
}
