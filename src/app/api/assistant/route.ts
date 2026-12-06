import { createAgentUIStreamResponse, validateUIMessages, type UIMessage } from "ai";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { createComplianceAgent } from "@/lib/ai/agent";
import { getAiEntitlement } from "@/lib/ai/entitlement";
import { CHAT_MODEL } from "@/lib/ai/models";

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

  const agent = createComplianceAgent({ tenantId: session.tenantId, tenantSlug: session.tenantSlug });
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
        },
      })
      .catch((err) => console.error("assistant usage log failed", err));
  };

  return createAgentUIStreamResponse({
    agent,
    uiMessages: messages,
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
      return "The assistant couldn't finish that answer. Try again.";
    },
  });
}
