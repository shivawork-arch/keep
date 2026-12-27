// Runs before every page and API route (Next.js calls this file "proxy"; it used to be "middleware").
// Everything needs a login unless it is listed here, so new routes are locked by default.
import { NextResponse, type NextRequest } from "next/server";
import { isValidSession, secrets, SESSION_COOKIE } from "@/lib/session";

const OPEN_PATHS = new Set(["/login", "/api/login"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (OPEN_PATHS.has(pathname)) return NextResponse.next();
  if (isValidSession(request.cookies.get(SESSION_COOKIE)?.value, secrets())) return NextResponse.next();
  if (pathname.startsWith("/api/")) return NextResponse.json({ detail: "Log in first" }, { status: 401 });
  return NextResponse.redirect(new URL("/login", request.url));
}

// Skip the built CSS, JS and icon: the login page needs them, and they hold no team data.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
