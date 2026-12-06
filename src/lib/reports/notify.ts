import "server-only";
import { db } from "@/lib/db";
import { periodLabel } from "./period";

// Tells reviewers a draft is waiting. The email carries only a link, never
// report figures or well identifiers.
export async function notifyReviewers(tenantId: string, period: string) {
  const key = process.env.RESEND_API_KEY;
  const domain = process.env.RESEND_EMAIL_DOMAIN;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!key || !domain || !appUrl) return { sent: 0, skipped: "Email isn't configured" };

  const members = await db.membership.findMany({
    where: { tenantId, role: { in: ["OWNER", "COMPLIANCE"] } },
    select: { user: { select: { email: true } } },
  });
  const to = [...new Set(members.map((m) => m.user.email))];
  if (to.length === 0) return { sent: 0, skipped: "No owners or compliance leads" };

  const label = periodLabel(period);
  const url = `${appUrl.replace(/\/$/, "")}/reports/${period}`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `compliance-report-${tenantId}-${period}`,
    },
    body: JSON.stringify({
      from: `Abide <reports@${domain}>`,
      to,
      subject: `Your ${label} compliance report is ready for review`,
      text: `The ${label} compliance report draft is ready in Abide.\n\nReview the figures and the AI-drafted summary, edit anything that needs it, then approve it:\n${url}\n\nNothing is shared outside your organization until it's approved.`,
    }),
  });
  if (!res.ok) {
    console.error("report email failed", res.status, await res.text().catch(() => ""));
    return { sent: 0, skipped: `Email failed (${res.status})` };
  }
  return { sent: to.length };
}
