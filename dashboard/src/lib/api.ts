// The browser talks only to this dashboard's own server, which checks the login and passes the call on
// to the KEEP backend (src/app/api/keep).
const API = "/api/keep";

export type NodeKind = "decision" | "file" | "person" | "pattern" | "incident";

export interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  status?: string;
  confidence?: string;
  decision?: string;
  rejected?: string | null;
  reason?: string;
  rule?: string;
  source?: string;
  sample?: boolean;
  decided_by?: string[];
  files?: string[];
  created_at?: string;
  security?: boolean;
  decay?: string | null;
  history?: { at: string; change: string }[];
  language?: string;
  bad?: string;
  good?: string;
  url?: string;
  summary?: string;
  suspects?: string[];
}

export interface GraphEdge {
  source: string;
  target: string;
  kind: "GOVERNS" | "DECIDED" | "DEPENDS_ON" | "SUPERSEDES" | "RELATES_TO";
}

export interface Stats {
  active: number;
  superseded: number;
  patterns: number;
  incidents: number;
  commits: number;
  usage: { calls: number; call_cap: number; tokens: number; cost_usd: number };
}

export interface LedgerEntry {
  id: string;
  branch: string;
  authors: string[];
  date: string;
  domains: string[];
  breaking_risk: string;
  summary: string;
}

async function send<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: "no-store", ...init });
  if (r.ok) return r.json() as Promise<T>;
  const detail = await r.json().then((j) => j.detail).catch(() => null);
  throw new HttpError(typeof detail === "string" ? detail : `${url} failed (${r.status})`, r.status);
}

class HttpError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/** Calls to KEEP: an expired login goes back to the login page. */
async function keep<T>(path: string, init?: RequestInit): Promise<T> {
  try {
    return await send<T>(`${API}${path}`, init);
  } catch (e) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load clears team data from the page
    if (e instanceof HttpError && e.status === 401) window.location.assign("/login");
    throw e;
  }
}

function postJson(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export function get<T>(path: string): Promise<T> {
  return keep<T>(path);
}

export interface AskAnswer {
  answer: string;
  cited: { id: string; title: string; status: string }[];
}

export function ask(question: string): Promise<AskAnswer> {
  return keep<AskAnswer>("/ask", postJson({ question }));
}

export async function login(password: string): Promise<void> {
  await send("/api/login", postJson({ password }));
}

export async function logout(): Promise<void> {
  await send("/api/logout", { method: "POST" });
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load clears team data from the page
  window.location.assign("/login");
}
