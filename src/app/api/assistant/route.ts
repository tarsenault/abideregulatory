import { createAgentUIStreamResponse, validateUIMessages, type UIMessage } from "ai";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { createComplianceAgent } from "@/lib/ai/agent";
import { getAiEntitlement } from "@/lib/ai/entitlement";
import { CHAT_MODEL } from "@/lib/ai/models";
import { IdentifierMask } from "@/lib/ai/masking";
import { getAiPrivacy, isZeroRetentionError, privacySnapshot } from "@/lib/ai/privacy";

export const maxDuration = 60;

const MAX_HISTORY = 20;
const MAX_QUESTION_CHARS = 4000;

const bodySchema = z.object({ messages: z.array(z.unknown()).min(1).max(200) });

function lastUserText(messages: UIMessage[]) {
  const last = [...messages].reverse().find((m) => m.role === "user");
  return (last?.parts ?? [])
    .map((p) => (p.type === "text" ? p.text : ""))
    .join(" ")
    .trim();
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Sign in to use the assistant." }, { status: 401 });

  const entitlement = await getAiEntitlement(session.tenantId);
  if (!entitlement.enabled) {
    return Response.json({ error: "The AI add-on isn't enabled for your organization." }, { status: 403 });
  }
  if (entitlement.remaining <= 0) {
    return Response.json({ error: "This month's assistant allowance is used up." }, { status: 429 });
  }

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid request." }, { status: 400 });

  let messages: UIMessage[];
  try {
    messages = await validateUIMessages({ messages: parsed.data.messages.slice(-MAX_HISTORY) });
  } catch {
    return Response.json({ error: "Invalid messages." }, { status: 400 });
  }
  if (messages[messages.length - 1]?.role !== "user") {
    return Response.json({ error: "The last message must be a question." }, { status: 400 });
  }
  const question = lastUserText(messages);
  if (!question) return Response.json({ error: "Ask a question." }, { status: 400 });
  if (question.length > MAX_QUESTION_CHARS) {
    return Response.json({ error: `Keep questions under ${MAX_QUESTION_CHARS} characters.` }, { status: 413 });
  }

  const privacy = privacySnapshot(await getAiPrivacy(session.tenantId));
  const identities = privacy.maskIdentifiers
    ? await db.well.findMany({
        where: { tenantId: session.tenantId },
        select: { id: true, licenceNumber: true, uwi: true },
      })
    : [];
  const mask = new IdentifierMask(session.tenantId, identities, privacy.maskIdentifiers);

  // The user's own typed identifiers are swapped for codes too, so nothing
  // identifying reaches the model even if the question names a well.
  const modelMessages = mask.enabled
    ? messages.map((m) =>
        m.role === "user"
          ? ({
              ...m,
              parts: m.parts.map((p) => (p.type === "text" ? { ...p, text: mask.scrub(p.text) } : p)),
            } as UIMessage)
          : m,
      )
    : messages;

  const agent = createComplianceAgent({
    tenantId: session.tenantId,
    tenantSlug: session.tenantSlug,
    privacy,
    mask,
  });
  const toolNames = new Set<string>();
  let inputTokens = 0;
  let outputTokens = 0;
  let logged = false;
  const logUsage = async () => {
    if (logged) return;
    logged = true;
    await db.aiQuery
      .create({
        data: {
          tenantId: session.tenantId,
          userId: session.userId,
          question: question.slice(0, 2000),
          toolNames: [...toolNames],
          model: CHAT_MODEL,
          inputTokens,
          outputTokens,
          privacy,
        },
      })
      .catch((err) => console.error("assistant usage log failed", err));
  };

  return createAgentUIStreamResponse({
    agent,
    uiMessages: modelMessages,
    abortSignal: req.signal,
    onStepEnd: (step) => {
      inputTokens += step.usage?.inputTokens ?? 0;
      outputTokens += step.usage?.outputTokens ?? 0;
      for (const call of step.toolCalls ?? []) toolNames.add(call.toolName);
    },
    onFinish: logUsage,
    onError: (error) => {
      console.error("assistant stream failed", error);
      void logUsage();
      if (privacy.zeroRetention && isZeroRetentionError(error)) {
        return "Zero data retention is required in your privacy settings, but no eligible AI provider was available. It needs a Vercel Pro or Enterprise plan. An owner can change this in Settings.";
      }
      return "The assistant couldn't finish that answer. Try again.";
    },
  });
}
