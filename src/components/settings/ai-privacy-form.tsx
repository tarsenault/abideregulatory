"use client";

import { useActionState } from "react";
import { updateAiPrivacy, type PrivacyFormState } from "@/app/(app)/settings/actions";

type Values = {
  shareFinancials: boolean;
  shareUploads: boolean;
  maskIdentifiers: boolean;
  zeroRetention: boolean;
};

const TOGGLES: { name: keyof Values; title: string; body: string; note?: string }[] = [
  {
    name: "maskIdentifiers",
    title: "Hide well identifiers",
    body: "The assistant sees codes like W-7K2Q9A instead of licence numbers and UWIs, including any you type into a question. Your screen still shows the real identifiers.",
    note: "Recommended",
  },
  {
    name: "shareFinancials",
    title: "Share cost and liability figures",
    body: "Lets the assistant see AER official, AER-derived, operator estimate and planning costs, and draft closure programs within a budget. When off, it answers status, inactivity and priority questions only.",
  },
  {
    name: "shareUploads",
    title: "Share upload review details",
    body: "Lets the assistant explain why uploaded wells didn't match the AER well list, using the rows and reasons from your uploads.",
  },
  {
    name: "zeroRetention",
    title: "Require zero data retention",
    body: "Only uses AI providers that keep nothing once they've answered. Needs a Vercel Pro or Enterprise plan. If no eligible provider is available, questions fail rather than fall back.",
  },
];

const ALWAYS_ON = [
  {
    title: "Never used to train AI models",
    body: "Questions only go to providers that agree not to train on them. This can't be turned off.",
  },
  {
    title: "Read-only, your data only",
    body: "The assistant reads your organization's data through fixed tools and can't change anything.",
  },
];

export function AiPrivacyForm({
  values,
  canEdit,
  updated,
}: {
  values: Values;
  canEdit: boolean;
  updated: string | null;
}) {
  const [state, action, pending] = useActionState<PrivacyFormState, FormData>(updateAiPrivacy, {
    status: "idle",
  });

  return (
    <form action={action} className="flex flex-col gap-8 border-t border-ink/10 pt-8">
      <fieldset disabled={!canEdit || pending} className="flex flex-col">
        <legend className="sr-only">What the assistant can see</legend>
        {TOGGLES.map((t) => (
          <label
            key={t.name}
            className="flex cursor-pointer items-start gap-4 border-b border-ink/10 py-5 has-[:disabled]:cursor-default"
          >
            <input
              type="checkbox"
              name={t.name}
              defaultChecked={values[t.name]}
              className="mt-1 size-4 shrink-0 accent-ink"
            />
            <span className="flex flex-col gap-1">
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base font-medium text-ink">
                {t.title}
                {t.note ? (
                  <span className="font-mono text-[11px] font-normal tracking-[0.02em] text-ink-45">{t.note}</span>
                ) : null}
              </span>
              <span className="max-w-2xl text-sm leading-relaxed text-ink-60">{t.body}</span>
            </span>
          </label>
        ))}
        {ALWAYS_ON.map((t) => (
          <div key={t.title} className="flex items-start gap-4 border-b border-ink/10 py-5">
            <span className="mt-0.5 shrink-0 font-mono text-[11px] tracking-[0.02em] text-ink-45">Always</span>
            <span className="flex flex-col gap-1">
              <span className="text-base font-medium text-ink">{t.title}</span>
              <span className="max-w-2xl text-sm leading-relaxed text-ink-60">{t.body}</span>
            </span>
          </div>
        ))}
      </fieldset>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="font-mono text-[11px] tracking-[0.02em] text-ink-45">
          {updated ?? "Using the default settings"}
        </p>
        {canEdit ? (
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            {state.message ? (
              <p
                role={state.status === "error" ? "alert" : "status"}
                className={`text-sm ${state.status === "error" ? "text-prairie-field" : "text-ink-60"}`}
              >
                {state.message}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={pending}
              className="self-start rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper disabled:opacity-40"
            >
              {pending ? "Saving…" : "Save privacy settings"}
            </button>
          </div>
        ) : (
          <p className="text-sm text-ink-60">Only an owner can change these settings.</p>
        )}
      </div>
    </form>
  );
}
