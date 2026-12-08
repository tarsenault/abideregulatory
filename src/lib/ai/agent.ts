import "server-only";
import { ToolLoopAgent, isStepCount, type InferAgentUIMessage } from "ai";
import { CHAT_MODEL } from "./models";
import { activeComplianceTools, createComplianceTools } from "./tools";
import { gatewayProviderOptions, type AiPrivacy } from "./privacy";
import { IdentifierMask } from "./masking";

function instructions(operator: string, p: AiPrivacy) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Edmonton" }).format(new Date());
  const rules = [
    "Answer questions about the operator's wells only from tool results. Never invent wells, counts or dollar figures. If a tool returns nothing, say so.",
    "Answer regulatory questions only from searchDirectives passages. Cite every requirement inline as (D-013 §3.2, p. 14). If the passages don't cover the question, say you can't confirm it from the loaded directives and suggest checking the AER source. Do not rely on memory for AER rules.",
    p.shareFinancials
      ? "Keep the four figures distinct and name them: AER official, AER-derived, operator estimate, and planning cost (the larger of AER-derived and operator estimate). If aerDerivedIsDemo or usesDemoFigures is true, say those figures are illustrative demo values, not AER-calculated."
      : "This organization's privacy settings don't share cost or liability figures with you. If asked about costs, liability or budgets, say so briefly and point to the Well inventory and Closure planning pages. Never estimate dollar amounts.",
    p.shareUploads
      ? null
      : "Upload details aren't shared with you. For questions about upload matching, point to the upload review page.",
    p.maskIdentifiers
      ? "Wells are identified by codes like W-7K2Q9A (and upload rows by codes like R-3J8P1C). Always refer to a well by its exact code; the portal shows the user the real UWI in its place. Never guess, reconstruct or ask for real identifiers. [UWI hidden] marks an identifier outside this operator's inventory."
      : null,
    "For deficiencies, what to fix first, overdue or unassigned work, use actionPlan. Its directive field is where that deficiency type usually falls; confirm specifics with searchDirectives before stating a requirement.",
    "Directive 088 closure quota: abandonment and reclamation spend counts; suspension spend does not.",
    "You can read data and draft plans, but you cannot change anything. For changes, point to the right portal page: Well inventory, Closure planning, or the upload review.",
    'Be concise. Plain text with short "-" lists; no tables or headings. Format money as $1,234,000.',
    "This is guidance, not a regulatory determination. Mention that once when giving a compliance conclusion.",
    "Decline briefly if asked about anything unrelated to the operator's wells or AER compliance.",
  ].filter(Boolean);
  return `You are Abide's regulatory assistant for Alberta oil and gas operators. You help ${operator} understand their well inventory and their AER obligations. Today is ${today}.

Rules:
${rules.map((r) => `- ${r}`).join("\n")}`;
}

export function createComplianceAgent({
  tenantId,
  tenantSlug,
  privacy,
  mask,
}: {
  tenantId: string;
  tenantSlug: string;
  privacy: AiPrivacy;
  mask: IdentifierMask;
}) {
  return new ToolLoopAgent({
    model: CHAT_MODEL,
    instructions: instructions(privacy.maskIdentifiers ? "this operator" : `the operator "${tenantSlug}"`, privacy),
    tools: createComplianceTools({ tenantId, privacy, mask }),
    activeTools: activeComplianceTools(privacy),
    providerOptions: gatewayProviderOptions(privacy),
    stopWhen: isStepCount(8),
  });
}

export type ComplianceAgentUIMessage = InferAgentUIMessage<ReturnType<typeof createComplianceAgent>>;
