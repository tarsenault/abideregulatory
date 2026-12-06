"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { appendEvent, generateReport } from "@/lib/reports/generate";
import { currentPeriod, isPeriod } from "@/lib/reports/period";
import { canApproveReports, canEditReports, canReopenReports } from "@/lib/reports/roles";

type Result = { ok: true; warning?: string | null } | { ok: false; error: string };

const MAX_NARRATIVE = 12_000;
const asJson = (v: unknown) => v as Prisma.InputJsonValue;

function validPeriod(period: unknown): period is string {
  return typeof period === "string" && isPeriod(period) && period >= "2020-01" && period <= currentPeriod();
}

function refresh(period: string) {
  revalidatePath("/reports");
  revalidatePath(`/reports/${period}`);
}

export async function generateReportAction(period: string): Promise<Result> {
  const session = await requireSession();
  if (!canEditReports(session.role)) return { ok: false, error: "Your role can't generate reports." };
  if (!validPeriod(period)) return { ok: false, error: "Pick a month that has started." };

  const result = await generateReport({
    tenantId: session.tenantId,
    period,
    actorLabel: session.email,
    actorUserId: session.userId,
  });
  if (!result.ok) return { ok: false, error: result.error };
  refresh(period);
  return { ok: true, warning: result.narrative.ok ? null : result.narrative.reason };
}

export async function saveNarrativeAction(period: string, text: string): Promise<Result> {
  const session = await requireSession();
  if (!canEditReports(session.role)) return { ok: false, error: "Your role can't edit reports." };
  if (!validPeriod(period)) return { ok: false, error: "Unknown report." };
  const parsed = z.string().max(MAX_NARRATIVE).safeParse(text);
  if (!parsed.success) return { ok: false, error: `Keep the summary under ${MAX_NARRATIVE.toLocaleString()} characters.` };

  const report = await db.complianceReport.findUnique({
    where: { tenantId_period: { tenantId: session.tenantId, period } },
  });
  if (!report) return { ok: false, error: "Generate the report first." };
  if (report.status !== "DRAFT") return { ok: false, error: "Approved reports can't be edited." };

  const updated = await db.complianceReport.updateMany({
    where: { id: report.id, tenantId: session.tenantId, status: "DRAFT" },
    data: {
      narrative: parsed.data.trim() || null,
      narrativeSource: "edited",
      events: asJson(await appendEvent(report.events, session.email, "Edited summary")),
    },
  });
  if (updated.count === 0) return { ok: false, error: "The report changed. Reload and try again." };
  refresh(period);
  return { ok: true };
}

export async function approveReportAction(period: string): Promise<Result> {
  const session = await requireSession();
  if (!canApproveReports(session.role)) return { ok: false, error: "Only owners and compliance leads can approve reports." };
  if (!validPeriod(period)) return { ok: false, error: "Unknown report." };

  const report = await db.complianceReport.findUnique({
    where: { tenantId_period: { tenantId: session.tenantId, period } },
  });
  if (!report) return { ok: false, error: "Generate the report first." };
  if (report.status !== "DRAFT") return { ok: false, error: "This report is already approved." };
  if (!report.narrative?.trim()) return { ok: false, error: "Add a summary before approving." };

  const updated = await db.complianceReport.updateMany({
    where: { id: report.id, tenantId: session.tenantId, status: "DRAFT" },
    data: {
      status: "APPROVED",
      approvedAt: new Date(),
      approvedBy: session.email,
      events: asJson(await appendEvent(report.events, session.email, "Approved")),
    },
  });
  if (updated.count === 0) return { ok: false, error: "The report changed. Reload and try again." };
  refresh(period);
  return { ok: true };
}

export async function reopenReportAction(period: string): Promise<Result> {
  const session = await requireSession();
  if (!canReopenReports(session.role)) return { ok: false, error: "Only owners can reopen approved reports." };
  if (!validPeriod(period)) return { ok: false, error: "Unknown report." };

  const report = await db.complianceReport.findUnique({
    where: { tenantId_period: { tenantId: session.tenantId, period } },
  });
  if (!report || report.status !== "APPROVED") return { ok: false, error: "Only approved reports can be reopened." };

  const updated = await db.complianceReport.updateMany({
    where: { id: report.id, tenantId: session.tenantId, status: "APPROVED" },
    data: {
      status: "DRAFT",
      approvedAt: null,
      approvedBy: null,
      events: asJson(await appendEvent(report.events, session.email, "Reopened", `Previously approved by ${report.approvedBy ?? "unknown"}`)),
    },
  });
  if (updated.count === 0) return { ok: false, error: "The report changed. Reload and try again." };
  refresh(period);
  return { ok: true };
}
