"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import DecisionsPage from "@/components/DecisionsPage";
import HealthPage from "@/components/HealthPage";
import MapPage, { type Reply } from "@/components/MapPage";
import OnboardingPage from "@/components/OnboardingPage";
import { Logo } from "@/components/ui";
import { ask, get, logout, type Activity, type GraphEdge, type GraphNode, type Stats } from "@/lib/api";
import { brokenCounts, byId, countOutcomes, folders, plural, type Folder } from "@/lib/insights";

const PAGES = ["Map", "Decisions", "Health", "Onboarding"] as const;
type Page = (typeof PAGES)[number];
interface GraphData { nodes: GraphNode[]; edges: GraphEdge[] }

/** Everything the pages show, worked out once from what the backend sent. */
export interface Memory extends Activity, GraphData {
  now: number;
  decisions: GraphNode[];
  replaced: GraphNode[];
  rules: GraphNode[];
  incidents: GraphNode[];
  folders: Folder[];
  broken: Map<string, number>;
  behind: (incident: string) => string[];
  mixed: boolean; // sample records stand beside real ones, so each is marked
  sampleNote: string | null;
  outOfStep: number | null;
  callCap: number;
}
export interface PageProps { memory: Memory; open: (id: string) => void }

function remember(stats: Stats, graph: GraphData, activity: Activity, now: number): Memory {
  const of = (kind: GraphNode["kind"]) => graph.nodes.filter((n) => n.kind === kind).sort(byId);
  const decisions = of("decision"), incidents = of("incident");
  const records = [...decisions, ...incidents, ...activity.reviews, ...activity.commits];
  const made = records.filter((r) => r.sample).length, mixed = made > 0 && made < records.length;
  return { ...graph, ...activity, now, decisions, incidents, mixed,
    replaced: decisions.filter((d) => d.status !== "active"),
    rules: of("pattern").filter((r) => r.status === "active"),
    folders: folders(decisions),
    broken: brokenCounts(activity.reviews),
    behind: (id) => graph.edges.filter((e) => e.source === id).map((e) => e.target),
    sampleNote: made === 0 ? null : mixed ? "Includes sample data" : "Sample data",
    outOfStep: activity.out_of_step, callCap: stats.usage.call_cap };
}

async function fetchMemory() {
  const [s, g, a] = await Promise.all([get<Stats>("/stats"), get<GraphData>("/graph"), get<Activity>("/activity")]);
  return { s, g, a, at: Date.now() };
}

export default function Dashboard() {
  const [page, setPage] = useState<Page>("Map");
  const [stats, setStats] = useState<Stats | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [activity, setActivity] = useState<{ data: Activity; at: number } | null>(null);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  const [place, setPlace] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);

  const load = useCallback(() => fetchMemory().then(({ s, g, a, at }) => {
    setError("");
    setStats(s);
    setGraph((old) => (JSON.stringify(old) === JSON.stringify(g) ? old : g)); // same memory: keep the map as the reader left it
    setActivity({ data: a, at });
  }, (e: Error) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const memory = useMemo(() => (stats && graph && activity ? remember(stats, graph, activity.data, activity.at) : null), [stats, graph, activity]);
  const lit = useMemo(() => (selected ? [selected.id] : reply?.answer?.cited.map((c) => c.id) ?? []), [selected, reply]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 3 || asking) return;
    setAsking(true); setSelected(null); setPage("Map");
    try {
      setReply({ question: q, answer: await ask(q) });
      load(); // the call shows up in today's Claude count
    } catch (err) {
      setReply({ question: q, error: (err as Error).message });
    } finally {
      setAsking(false);
    }
  };

  const showOnMap = (id: string) => { setSelected(graph?.nodes.find((n) => n.id === id) ?? null); setPage("Map"); };
  const read = (id: string) => {
    if (page !== "Decisions") setPlace(null);
    setReading(id); setPage("Decisions");
  };
  /** An ID was clicked: the map lights it up, any other page opens the decision to read. */
  const open = (id: string) => (page === "Map" || !id.startsWith("KEEP-D-") ? showOnMap(id) : read(id));
  const browse = (path: string) => { setPlace(path); setReading(null); setPage("Decisions"); };

  const toFix = memory ? countOutcomes(memory.reviews).open : 0;
  const counts: Record<Page, string> = { Map: "", Decisions: memory ? String(memory.decisions.length) : "", Health: toFix ? `${toFix} to fix` : "", Onboarding: "" };

  return (
    <div className="app">
      <header className="top">
        <Logo />
        <form className="ask" onSubmit={submit}>
          <label className="sr" htmlFor="q">Ask the team&apos;s memory</label>
          <input id="q" value={question} onChange={(e) => setQuestion(e.target.value)}
                 placeholder="Ask why, for example: why can't we use exponential backoff?" autoComplete="off" />
          <button type="submit" disabled={asking || question.trim().length < 3}>{asking ? "Asking…" : "Ask"}</button>
        </form>
        {memory?.sampleNote && <span className="tag amber" title="The team and its decisions are made up.">{memory.sampleNote}</span>}
        <button className="quiet" onClick={load}>Refresh</button>
        <button className="quiet" onClick={() => logout().catch((e: Error) => setError(e.message))}>Log out</button>
      </header>

      <aside className="side">
        <nav aria-label="Pages">
          {PAGES.map((p) => <button key={p} aria-current={page === p ? "page" : undefined} onClick={() => setPage(p)}>{p}<em>{counts[p]}</em></button>)}
        </nav>
        {!!memory?.folders.length && <FileTree folders={memory.folders} place={page === "Decisions" ? place : null} browse={browse} />}
      </aside>

      <main>
        {error && <p className="error">{error}</p>}
        {!memory && !error && <p className="empty">Reading the team&apos;s memory…</p>}
        {memory && page === "Map" && <MapPage memory={memory} open={open} selected={selected} onSelect={setSelected} reply={reply}
          closeReply={() => setReply(null)} lit={lit} readDecision={read} />}
        {memory && page === "Decisions" && <DecisionsPage memory={memory} open={open} current={reading} place={place}
          clearPlace={() => setPlace(null)} startOver={() => setReading(null)} showOnMap={showOnMap} />}
        {memory && page === "Health" && <HealthPage memory={memory} open={open} />}
        {memory && page === "Onboarding" && <OnboardingPage memory={memory} open={open} />}
      </main>

      {stats && memory && (
        <footer className="status">
          <span className={memory.outOfStep === 0 ? "ok" : "bad"}>{memory.outOfStep === 0 ? "memory in step" : memory.outOfStep === null ? "graph database not answering" : `${plural(memory.outOfStep, "record")} out of step`}</span>
          <span>{plural(stats.active, "active decision")}</span><span>{plural(stats.patterns, "coding rule")}</span>
          <span>{plural(stats.incidents, "incident")}</span><span>{plural(stats.commits, "commit")}</span>
          <span>{stats.usage.calls} of {stats.usage.call_cap} Claude calls today</span>
        </footer>
      )}
    </div>
  );
}

function FileTree({ folders: list, place, browse }: { folders: Folder[]; place: string | null; browse: (path: string) => void }) {
  const row = (path: string, name: string, n: number) => (
    <button key={path} className={path.endsWith("/") ? "folder" : "file"} aria-current={path === place ? "true" : undefined}
            onClick={() => browse(path)} aria-label={`${path}, ${plural(n, "decision")}`}>{name}<em>{n}</em></button>
  );
  return (
    <div className="tree" role="group" aria-label="Files with decisions">
      <h2>Files with decisions</h2>
      {list.map((f) => [row(f.path, f.path, f.decisions), ...f.files.map((x) => row(x.path, x.path.slice(x.path.lastIndexOf("/") + 1), x.decisions))])}
    </div>
  );
}
