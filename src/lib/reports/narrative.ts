import "server-only";
import { generateText } from "ai";
import { db } from "@/lib/db";
import { CHAT_MODEL } from "@/lib/ai/models";
import { getAiEntitlement } from "@/lib/ai/entitlement";
import { getAiPrivacy, gatewayProviderOptions, isZeroRetentionError, privacySnapshot, type AiPrivacy } from "@/lib/ai/privacy";
import { IdentifierMask, type Legend } from "@/lib/ai/masking";
import type { ReportMetrics } from "./metrics";
import { periodLabel } from "./period";

export type NarrativeResult = { ok: true; text: string; model: string } | { ok: false; reason: string };

const INSTRUCTIONS = `You draft the written summary of a monthly AER compliance report for an Alberta oil and gas operator. A compliance lead reviews and edits it before anyone else sees it.

Rules:
- Use only the figures in the report data. Never invent wells, counts or dollar amounts. You may state simple differences against previousReport; don't compute anything else.
- If a section of data is missing, don't mention that topic. In particular, never mention or estimate costs or liability unless a liability section is present.
- Refer to wells exactly as they appear in the data (a code like W-7K2Q9A, or a licence/UWI).
- If usesDemoFigures is true, say the AER-derived figures are illustrative demo values.
- If previousReport is null, say this is the first monthly report, so there are no month-over-month changes.
- Structure: "## Summary" (2-3 sentences), "## Wells needing attention" (up to 5 "- " bullets: well, status, why, what's required), "## Changes since last month", "## Recommended next steps" (3-5 "- " bullets). Plain text otherwise; no tables, no bold.
- Under 350 words. Plain, direct language for an operations manager.
- Don't add a disclaimer; the portal adds one.`;

function modelInput(m: ReportMetrics, p: AiPrivacy, mask: IdentifierMask, legend: Legend) {
  const input: Record<string, unknown> = {
    reportingMonth: periodLabel(m.period),
    wells: m.wells,
    attention: m.attention.map((w) => ({
      ...mask.well({ id: w.wellId, licenceNumber: w.licenceNumber, uwi: w.uwi }, legend),
      status: w.status,
      inactiveYears: w.inactiveYears,
      priorityBand: w.priorityBand,
      requirement: w.requirement,
      ...(p.shareFinancials ? { planningCostDollars: w.planningCostDollars } : {}),
    })),
    closure: {
      year: m.closure.year,
      planCount: m.closure.planCount,
      quotaReportBy: m.closure.quota.reportBy,
      currentPlan: m.closure.plan
        ? {
            kind: m.closure.plan.kind,
            wellsPlannedThisYear: m.closure.plan.wells,
            ...(p.shareFinancials ? { plannedCostThisYear: m.closure.plan.costDollars } : {}),
          }
        : null,
    },
    aerData: { st37Release: m.aer.st37Release },
    previousReport: m.previous
      ? {
          period: m.previous.period,
          wellsTotal: m.previous.wellsTotal,
          inactive: m.previous.inactive,
          highPriority: m.previous.highPriority,
          inactiveOver5y: m.previous.inactiveOver5y,
          ...(p.shareFinancials
            ? { derivedTotal: m.previous.derivedTotal, operatorTotal: m.previous.operatorTotal }
            : {}),
        }
      : null,
  };
  if (p.shareFinancials) input.liability = m.liability;
  if (p.shareUploads) input.uploads = m.uploads;
  return input;
}

const TOKEN = /\b[WR]-[0-9A-Z]{6}\b/g;

// Drafts the summary under the organization's AI privacy settings. Figures the
// settings don't share are removed before the call; well codes are swapped back
// to real identifiers only after the text returns.
export async function draftNarrative(tenantId: string, metrics: ReportMetrics, userId: string): Promise<NarrativeResult> {
  const entitlement = await getAiEntitlement(tenantId);
  if (!entitlement.enabled) return { ok: false, reason: "The AI add-on isn't enabled, so the summary needs to be written by hand." };
  if (entitlement.remaining <= 0) return { ok: false, reason: "This month's AI allowance is used up, so the summary needs to be written by hand." };

  const privacy = privacySnapshot(await getAiPrivacy(tenantId));
  const identities = privacy.maskIdentifiers
    ? await db.well.findMany({ where: { tenantId }, select: { id: true, licenceNumber: true, uwi: true } })
    : [];
  const mask = new IdentifierMask(tenantId, identities, privacy.maskIdentifiers);
  const legend: Legend = {};
  const input = modelInput(metrics, privacy, mask, legend);

  try {
    const result = await generateText({
      model: CHAT_MODEL,
      instructions: INSTRUCTIONS,
      prompt: `Report data (JSON):\n${JSON.stringify(input)}`,
      providerOptions: gatewayProviderOptions(privacy),
      maxOutputTokens: 1200,
      abortSignal: AbortSignal.timeout(90_000),
    });
    await db.aiQuery
      .create({
        data: {
          tenantId,
          userId,
          question: `Monthly report draft ${metrics.period}`,
          toolNames: [],
          model: CHAT_MODEL,
          inputTokens: result.totalUsage.inputTokens ?? 0,
          outputTokens: result.totalUsage.outputTokens ?? 0,
          privacy,
        },
      })
      .catch((err) => console.error("report usage log failed", err));
    const text = result.text.replace(TOKEN, (t) => legend[t] ?? t).trim();
    if (!text) return { ok: false, reason: "The AI returned an empty summary. Write it by hand or try again." };
    return { ok: true, text, model: CHAT_MODEL };
  } catch (error) {
    console.error("report narrative failed", error);
    if (privacy.zeroRetention && isZeroRetentionError(error)) {
      return {
        ok: false,
        reason: "Zero data retention is required in your privacy settings, but no eligible AI provider was available. Write the summary by hand, or an owner can change the setting.",
      };
    }
    return { ok: false, reason: "The AI couldn't draft the summary. Write it by hand or try again." };
  }
}
