import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authkitMiddleware } from "@workos-inc/authkit-nextjs";

const workos = authkitMiddleware();

// AuthKit only runs in workos mode; stub mode needs no WorkOS env vars.
export default function middleware(request: NextRequest, event: NextFetchEvent) {
  if (process.env.AUTH_MODE !== "workos") return NextResponse.next();
  return workos(request, event);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/healthz).*)"],
};
