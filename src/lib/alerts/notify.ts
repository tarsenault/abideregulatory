import "server-only";
import { db } from "@/lib/db";
import { LOOKAHEAD_DAYS, type WeeklyAlerts } from "./compute";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function alertLines(a: WeeklyAlerts) {
  const lines: string[] = [];
  for (const m of [10, 5] as const) {
    const n = a.reachingInactive[m];
    if (n) lines.push(`${plural(n, "well")} will reach ${m} years inactive in the next ${LOOKAHEAD_DAYS} days.`);
  }
  if (a.missingFromAer) lines.push(`${plural(a.missingFromAer, "matched well")} no longer appear on the latest AER well list. Check whether the licence was transferred or the record changed.`);
  if (a.uploadsInReview) lines.push(`${plural(a.uploadsInReview, "upload")} ${a.uploadsInReview === 1 ? "is" : "are"} waiting for review (${plural(a.pendingRows, "row")} undecided).`);
  if (a.newAerRelease) lines.push(`The AER published a new well list (${a.newAerRelease}). Your well matches use it from now on.`);
  return lines;
}

// Like the report email, this carries counts and a link only, never well identifiers.
export async function sendWeeklyAlerts(tenantId: string, alerts: WeeklyAlerts, weekKey: string) {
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

  const lines = alertLines(alerts);
  const url = `${appUrl.replace(/\/$/, "")}/`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `weekly-alerts-${tenantId}-${weekKey}`,
    },
    body: JSON.stringify({
      from: `Abide <alerts@${domain}>`,
      to,
      subject: `Abide weekly check: ${plural(lines.length, "item")} need attention`,
      text: `This week's compliance check found:\n\n${lines.map((l) => `- ${l}`).join("\n")}\n\nOpen Abide for the details:\n${url}`,
    }),
  });
  if (!res.ok) {
    console.error("weekly alert email failed", res.status, await res.text().catch(() => ""));
    return { sent: 0, skipped: `Email failed (${res.status})` };
  }
  return { sent: to.length };
}
