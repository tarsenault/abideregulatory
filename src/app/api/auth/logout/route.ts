import { NextResponse, type NextRequest } from "next/server";
import { clearSession, workosLogoutUrl } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const loginUrl = new URL("/login", request.url);
  await clearSession();
  const workosUrl = await workosLogoutUrl(loginUrl.toString());
  // 303 turns the POST into a GET. Redirect on the serving host so sign-out stays on the portal.
  return NextResponse.redirect(workosUrl ?? loginUrl, 303);
}
