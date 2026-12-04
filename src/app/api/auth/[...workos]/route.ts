// WorkOS AuthKit route handler.
// Active only when AUTH_MODE=workos. In stub mode this returns 404 so the
// surface exists but doesn't advertise a real auth path.

import { NextResponse } from "next/server";
import { env } from "@/lib/env";

export async function GET(req: Request) {
  if (env.AUTH_MODE !== "workos") {
    return NextResponse.json({ error: "WorkOS auth disabled" }, { status: 404 });
  }
  const { handleAuth } = await import("@workos-inc/authkit-nextjs");
  return handleAuth()(req);
}
