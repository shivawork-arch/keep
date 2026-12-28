// The browser asks this server, and this server asks the KEEP backend. The key is added here, so the
// browser never sees it. Only the calls the dashboard needs are passed on.
import { NextResponse, type NextRequest } from "next/server";
import { isValidSession, secrets, SESSION_COOKIE } from "@/lib/session";

const BACKEND = process.env.KEEP_API_URL ?? "http://localhost:8000";
const ALLOWED = new Set(["GET stats", "GET graph", "GET health-report", "GET onboarding", "POST ask"]);

async function forward(request: NextRequest, ctx: RouteContext<"/api/keep/[...path]">) {
  const s = secrets();
  // proxy.ts already checked this. Checked again here because this is where the key gets used.
  if (!isValidSession(request.cookies.get(SESSION_COOKIE)?.value, s))
    return NextResponse.json({ detail: "Log in first" }, { status: 401 });

  const path = (await ctx.params).path.join("/");
  if (!ALLOWED.has(`${request.method} ${path}`))
    return NextResponse.json({ detail: "Not found" }, { status: 404 });

  let reply: Response;
  try {
    reply = await fetch(`${BACKEND}/${path}`, {
      method: request.method,
      headers: { "X-KEEP-Key": s.apiKey, "Content-Type": "application/json" },
      body: request.method === "POST" ? await request.text() : undefined,
      cache: "no-store",
    });
  } catch {
    return NextResponse.json({ detail: "The KEEP backend is not answering. Start uvicorn, then refresh." }, { status: 502 });
  }
  if (reply.status === 401) // a 401 here means the two .env files disagree, not that the user is logged out
    return NextResponse.json({ detail: "The backend refused the dashboard's key. KEEP_API_KEY must match in .env and dashboard/.env.local." }, { status: 502 });
  return new NextResponse(await reply.text(), {
    status: reply.status,
    headers: { "Content-Type": reply.headers.get("content-type") ?? "application/json" },
  });
}

export { forward as GET, forward as POST };
