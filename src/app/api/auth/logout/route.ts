import { NextResponse, type NextRequest } from "next/server";
import { clearSession } from "@/lib/auth";

export async function POST(request: NextRequest) {
  await clearSession();
  // Redirect on the host that served the request so sign-out stays on the portal.
  // 303 turns the POST into a GET for /login.
  return NextResponse.redirect(new URL("/login", request.url), 303);
}
