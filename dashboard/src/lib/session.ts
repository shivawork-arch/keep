// Dashboard login: one shared password, and a signed cookie that proves you typed it.
// Runs only on the dashboard's server (node:crypto does not exist in the browser).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "keep_session";
export const SESSION_SECONDS = 7 * 24 * 60 * 60;

const MIN_PASSWORD_LENGTH = 16;
const MIN_KEY_LENGTH = 32;
const MAX_FAILURES = 5;
const FAILURE_WINDOW_MS = 60_000;

interface Secrets { password: string; apiKey: string }

/** Throws when a secret is missing or weak, so a half-configured dashboard stays locked. */
export function secrets(env: Record<string, string | undefined> = process.env): Secrets {
  const password = env.DASHBOARD_PASSWORD ?? "";
  const apiKey = env.KEEP_API_KEY ?? "";
  if (password.length < MIN_PASSWORD_LENGTH)
    throw new Error(`DASHBOARD_PASSWORD in dashboard/.env.local needs ${MIN_PASSWORD_LENGTH}+ characters`);
  if (apiKey.length < MIN_KEY_LENGTH)
    throw new Error(`KEEP_API_KEY in dashboard/.env.local needs ${MIN_KEY_LENGTH}+ characters`);
  return { password, apiKey };
}

function sameText(a: string, b: string): boolean {
  // Hash first: timingSafeEqual needs equal lengths, and must not reveal the real one.
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function isPassword(typed: string, s: Secrets): boolean {
  return sameText(typed, s.password);
}

function sign(expiresAt: string, s: Secrets): string {
  // The password is part of what is signed, so changing it logs everyone out.
  return createHmac("sha256", s.apiKey).update(`keep-session\n${expiresAt}\n${s.password}`).digest("hex");
}

export function createSession(s: Secrets, now = Date.now()): string {
  const expiresAt = String(now + SESSION_SECONDS * 1000);
  return `${expiresAt}.${sign(expiresAt, s)}`;
}

export function isValidSession(cookie: string | undefined, s: Secrets, now = Date.now()): boolean {
  const [expiresAt, signature, ...rest] = (cookie ?? "").split(".");
  if (!expiresAt || !signature || rest.length) return false;
  return sameText(signature, sign(expiresAt, s)) && Number(expiresAt) > now;
}

/** Slows password guessing: after 5 wrong tries in a minute, every try is refused until the minute passes.
 *  Counted for everyone together, because behind a proxy the caller's address can be faked. */
export class LoginLimiter {
  private failures: number[] = [];

  isBlocked(now = Date.now()): boolean {
    this.failures = this.failures.filter((t) => now - t < FAILURE_WINDOW_MS);
    return this.failures.length >= MAX_FAILURES;
  }

  recordFailure(now = Date.now()): void {
    this.failures.push(now);
  }
}
