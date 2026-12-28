// Facts the pages work out from what KEEP stores. No guesses: everything here is counting and grouping.
import type { GraphEdge, GraphNode, Outcome, Review } from "@/lib/api";

const collator = new Intl.Collator("en", { numeric: true });
export const byId = (a: { id: string }, b: { id: string }) => collator.compare(a.id, b.id);

export const shortId = (id: string) => id.replace(/^KEEP-/, "");

export function folderOf(file: string): string {
  const end = file.lastIndexOf("/");
  return end < 0 ? "./" : file.slice(0, end + 1);
}

export interface Folder { path: string; decisions: number; files: { path: string; decisions: number }[] }

/** Every folder with a decision on one of its files, busiest first. */
export function folders(decisions: GraphNode[]): Folder[] {
  const files = [...new Set(decisions.flatMap((d) => d.files ?? []))].sort(collator.compare);
  const covering = (match: (file: string) => boolean) => decisions.filter((d) => d.files?.some(match)).length;
  return [...new Set(files.map(folderOf))].map((path) => ({
    path,
    decisions: covering((f) => folderOf(f) === path),
    files: files.filter((f) => folderOf(f) === path).map((f) => ({ path: f, decisions: covering((x) => x === f) })),
  })).sort((a, b) => b.decisions - a.decisions || collator.compare(a.path, b.path));
}

/** How many reviewed pull requests broke each decision. */
export function brokenCounts(reviews: Review[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const r of reviews)
    for (const id of new Set(r.conflicts.map((c) => c.id))) counts.set(id, (counts.get(id) ?? 0) + 1);
  return new Map([...counts].sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0])));
}

export function countOutcomes(reviews: Review[]): Record<Outcome, number> {
  const count = { open: 0, fixed: 0, kept: 0, answered: 0 };
  for (const r of reviews) for (const c of r.conflicts) count[c.outcome]++;
  return count;
}

export interface Expert { name: string; decisions: number; folders: string[] }

/** Who made the decisions that still count, and in which folders. */
export function experts(decisions: GraphNode[]): Expert[] {
  const active = decisions.filter((d) => d.status === "active");
  return [...new Set(active.flatMap((d) => d.decided_by ?? []))].map((name) => {
    const own = active.filter((d) => d.decided_by?.includes(name));
    return { name, decisions: own.length, folders: folders(own).map((f) => f.path) };
  }).sort((a, b) => b.decisions - a.decisions || collator.compare(a.name, b.name));
}

export interface Linked { why: string; node: GraphNode }

/** What a decision is tied to, in words that read well beside it. */
export function linkedTo(id: string, nodes: GraphNode[], edges: GraphEdge[]): Linked[] {
  const words: Partial<Record<GraphEdge["kind"], [string, string]>> = {
    SUPERSEDES: ["Replaces", "Replaced by"], DEPENDS_ON: ["Depends on", "Needed by"] };
  const rows = edges.flatMap((e) => {
    const pair = words[e.kind];
    if (!pair || (e.source !== id && e.target !== id)) return [];
    const node = nodes.find((n) => n.id === (e.source === id ? e.target : e.source));
    return node ? [{ why: e.source === id ? pair[0] : pair[1], node }] : [];
  });
  return rows.sort((a, b) => Number(b.why.startsWith("Repl")) - Number(a.why.startsWith("Repl")) || byId(a.node, b.node));
}

/** Active decisions for the same folders, leaving out the ones already linked. */
export function neighbours(d: GraphNode, decisions: GraphNode[], linked: Linked[]): GraphNode[] {
  const near = new Set(d.files?.map(folderOf)), skip = new Set([d.id, ...linked.map((l) => l.node.id)]);
  return decisions.filter((o) => !skip.has(o.id) && o.status === "active" && o.files?.some((f) => near.has(folderOf(f))));
}

export function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / (24 * 60))}d ago`;
}

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
