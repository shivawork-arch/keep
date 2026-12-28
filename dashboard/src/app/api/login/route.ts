import { NextResponse, type NextRequest } from "next/server";
import { createSession, isPassword, LoginLimiter, secrets, SESSION_COOKIE, SESSION_SECONDS } from "@/lib/session";

const limiter = new LoginLimiter();

export async function POST(request: NextRequest) {
  const s = secrets();
  if (limiter.isBlocked())
    return NextResponse.json({ detail: "Too many wrong passwords. Wait a minute, then try again." }, { status: 429 });

  const body: unknown = await request.json().catch(() => null);
  const password = (body as { password?: unknown } | null)?.password;
  if (typeof password !== "string" || !isPassword(password, s)) {
    limiter.recordFailure();
    return NextResponse.json({ detail: "Wrong password." }, { status: 401 });
  }

  const response = NextResponse.json({ status: "ok" });
  response.cookies.set(SESSION_COOKIE, createSession(s), {
    httpOnly: true, // page scripts cannot read it
    secure: process.env.NODE_ENV === "production", // sent over HTTPS only (browsers also allow localhost)
    sameSite: "lax", // other websites cannot use it to send requests
    maxAge: SESSION_SECONDS,
    path: "/",
  });
  return response;
}
