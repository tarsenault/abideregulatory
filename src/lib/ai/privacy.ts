import "server-only";
import { db } from "@/lib/db";

export type AiPrivacy = {
  shareFinancials: boolean;
  shareUploads: boolean;
  maskIdentifiers: boolean;
  zeroRetention: boolean;
};

export type AiPrivacyRecord = AiPrivacy & {
  updatedAt: Date | null;
  updatedBy: string | null;
};

export const AI_PRIVACY_DEFAULTS: AiPrivacy = {
  shareFinancials: false,
  shareUploads: false,
  maskIdentifiers: true,
  zeroRetention: false,
};

export const PRIVACY_EDIT_ROLES = new Set(["OWNER"]);

export async function getAiPrivacy(tenantId: string): Promise<AiPrivacyRecord> {
  const t = await db.tenant.findUnique({
    where: { id: tenantId },
    select: {
      aiShareFinancials: true,
      aiShareUploads: true,
      aiMaskIdentifiers: true,
      aiZeroRetention: true,
      aiPrivacyUpdatedAt: true,
      aiPrivacyUpdatedBy: true,
    },
  });
  if (!t) return { ...AI_PRIVACY_DEFAULTS, updatedAt: null, updatedBy: null };
  return {
    shareFinancials: t.aiShareFinancials,
    shareUploads: t.aiShareUploads,
    maskIdentifiers: t.aiMaskIdentifiers,
    zeroRetention: t.aiZeroRetention,
    updatedAt: t.aiPrivacyUpdatedAt,
    updatedBy: t.aiPrivacyUpdatedBy,
  };
}

export function privacySnapshot(p: AiPrivacy): AiPrivacy {
  return {
    shareFinancials: p.shareFinancials,
    shareUploads: p.shareUploads,
    maskIdentifiers: p.maskIdentifiers,
    zeroRetention: p.zeroRetention,
  };
}

// Prompt training is always refused. Zero data retention is opt-in because
// request-level ZDR needs a Vercel Pro or Enterprise plan and fails otherwise.
export function gatewayProviderOptions(p: AiPrivacy) {
  return {
    gateway: {
      disallowPromptTraining: true,
      ...(p.zeroRetention ? { zeroDataRetention: true } : {}),
    },
  };
}

export function isZeroRetentionError(error: unknown) {
  const msg = error instanceof Error ? error.message : String(error ?? "");
  return /zero data retention|zeroDataRetention|\bzdr\b/i.test(msg);
}
