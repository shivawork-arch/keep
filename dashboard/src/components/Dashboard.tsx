"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Graph from "@/components/Graph";
import { ask, get, logout, type AskAnswer, type GraphEdge, type GraphNode, type Stats } from "@/lib/api";
import { Markdown } from "@/lib/markdown";

const SHEETS = ["Map", "Decisions", "Health", "Onboarding"] as const;
type Sheet = (typeof SHEETS)[number];

export default function Dashboard() {
  const [sheet, setSheet] = useState<Sheet>("Map");
  const [stats, setStats] = useState<Stats | null>(null);
  const [graph, setGraph] = useState<{ nodes: GraphNode[]; edges: GraphEdge[] } | null>(null);
  const [health, setHealth] = useState("");
  const [onboarding, setOnboarding] = useState("");
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [error, setError] = useState("");
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [reply, setReply] = useState<{ q: string; a?: AskAnswer; err?: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (q.length < 3 || asking) return;
    setAsking(true); setSelected(null); setSheet("Map");
    try {
      setReply({ q, a: await ask(q) });
      load(); // the call shows up in today's Claude count
    } catch (err) {
      setReply({ q, err: (err as Error).message });
    } finally {
      setAsking(false);
    }
  };

  const load = useCallback(async () => {
    try {
      setError("");
      const [s, g, h, o] = await Promise.all([
        get<Stats>("/stats"),
        get<{ nodes: GraphNode[]; edges: GraphEdge[] }>("/graph"),
        get<{ markdown: string }>("/health-report"),
        get<{ markdown: string }>("/onboarding"),
      ]);
      setStats(s);
      setGraph((old) => (JSON.stringify(old) === JSON.stringify(g) ? old : g)); // same memory: keep the map as the reader left it
      setHealth(h.markdown); setOnboarding(o.markdown);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  const onSelect = useCallback((n: GraphNode | null) => setSelected(n), []);
  const lit = useMemo(() => (selected ? [selected.id] : reply?.a?.cited.map((c) => c.id) ?? []), [selected, reply]);
  const decisions = (graph?.nodes ?? []).filter((n) => n.kind === "decision")
    .sort((a, b) => a.id.localeCompare(b.id));

  const samples = decisions.filter((d) => d.sample).length;

  return (
    <main className={sheet === "Map" ? "chart mapview" : "chart"}>
      <header className="head">
        <h1 className="title">KEEP</h1>
        <nav className="index" aria-label="Pages">
          {SHEETS.map((s) => (
            <button key={s} aria-current={sheet === s ? "page" : undefined} onClick={() => setSheet(s)}>{s}</button>
          ))}
        </nav>
        {samples > 0 && (
          <span className="sample" title="The team and its decisions are made up.">
            {samples === decisions.length ? "Sample data" : "Includes sample data"}
          </span>
        )}
        <button className="quiet" onClick={load}>Refresh</button>
        <button className="quiet" onClick={() => logout().catch((e: Error) => setError(e.message))}>Log out</button>
      </header>

      {error && <p className="error">{error}</p>}

      {sheet === "Map" && graph && (
        <section className="map" aria-label="Decision map">
          <Legend />
          <Graph nodes={graph.nodes} edges={graph.edges} onSelect={onSelect} lit={lit} />
          {selected && <Callout n={selected} onClose={() => setSelected(null)} />}
          {!selected && reply && <Answer r={reply} onClose={() => setReply(null)}
            onOpen={(id) => setSelected(graph.nodes.find((n) => n.id === id) ?? null)} />}
        </section>
      )}

      {sheet === "Decisions" && (
        <section className="page" aria-label="Decisions">
          <table>
            <thead><tr><th>ID</th><th>Decision</th><th>Rule for future code</th><th>Confidence</th><th>Files</th></tr></thead>
            <tbody>
              {decisions.map((d) => (
                <tr key={d.id} className={d.status !== "active" ? "old" : ""}>
                  <td className="ref">{d.id}</td>
                  <td>{d.label}{d.status !== "active" && <><br /><span className="risk-HIGH">{d.status}</span></>}</td>
                  <td>{d.rule}</td>
                  <td className="confidence">{d.confidence?.toLowerCase()}{d.decay === "likely_outdated" && <><br /><span className="risk-MEDIUM">may be outdated</span></>}</td>
                  <td className="paths">{d.files?.map((f) => <span key={f}>{f}</span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {sheet === "Health" && <section className="page doc" aria-label="Health report"><Markdown text={health} /></section>}
      {sheet === "Onboarding" && <section className="page doc" aria-label="Onboarding guide"><Markdown text={onboarding} /></section>}

      <footer className="foot">
        <form className="ask" onSubmit={submit}>
          <label htmlFor="q">Ask the team&apos;s memory</label>
          <div className="askrow">
            <input id="q" value={question} onChange={(e) => setQuestion(e.target.value)}
                   placeholder="Why can't we use exponential backoff?" autoComplete="off" />
            <button type="submit" disabled={asking || question.trim().length < 3}>{asking ? "Asking…" : "Ask"}</button>
          </div>
        </form>
        {stats && <Totals s={stats} />}
      </footer>
    </main>
  );
}

function Legend() {
  return (
    <p className="legend" aria-label="What the marks mean">
      {["decision", "security", "superseded", "file", "person", "incident", "rule"].map((kind) => (
        <span key={kind}><i className={`mark ${kind}`} />{kind}</span>
      ))}
    </p>
  );
}

function Answer({ r, onClose, onOpen }: {
  r: { q: string; a?: AskAnswer; err?: string }; onClose: () => void; onOpen: (id: string) => void;
}) {
  return (
    <aside className="callout" aria-label="Answer" aria-live="polite">
      <button className="close" onClick={onClose} aria-label="Close answer">×</button>
      <div className="id">You asked</div>
      <h2>{r.q}</h2>
      {r.err && <p className="error">{r.err}</p>}
      {r.a && (
        <>
          <p>{r.a.answer}</p>
          {!!r.a.cited.length && (
            <dl><dt>From these decisions, lit up on the map</dt>
              {r.a.cited.map((c) => (
                <dd key={c.id}>
                  <button className="cite" onClick={() => onOpen(c.id)}>
                    {c.id} {c.title}{c.status !== "active" ? ` (${c.status})` : ""}
                  </button>
                </dd>
              ))}
            </dl>
          )}
        </>
      )}
    </aside>
  );
}

function Totals({ s }: { s: Stats }) {
  const counts: [number, string][] = [[s.active, "decision"], [s.superseded, "superseded"], [s.patterns, "coding rule"],
    [s.incidents, "incident"], [s.commits, "commit"]];
  return (
    <ul className="totals" aria-label="In memory">
      {counts.filter(([n]) => n > 0).map(([n, name]) => (
        <li key={name}><b>{n}</b> {name}{n === 1 || name === "superseded" ? "" : "s"}</li>
      ))}
      <li>{s.usage.calls} of {s.usage.call_cap} Claude calls today</li>
    </ul>
  );
}

function Callout({ n, onClose }: { n: GraphNode; onClose: () => void }) {
  return (
    <aside className="callout" aria-label="Details">
      <button className="close" onClick={onClose} aria-label="Close details">×</button>
      {n.kind === "decision" && (
        <>
          <div className="id">{n.id}</div>
          <h2>{n.label}</h2>
          <div className="badges">
            <span className={`badge ${n.status !== "active" ? "red" : ""}`}>{n.status}</span>
            <span className="badge">{n.confidence?.toLowerCase()} confidence</span>
            {n.security && <span className="badge red">security</span>}
            {n.decay === "likely_outdated" && <span className="badge amber">may be outdated</span>}
          </div>
          <dl>
            <dt>Decision</dt><dd>{n.decision}</dd>
            {n.rejected && <><dt>Rejected</dt><dd>{n.rejected}</dd></>}
            <dt>Why</dt><dd>{n.reason}</dd>
            <dt>Rule for future code</dt><dd>{n.rule}</dd>
            <dt>Decided by</dt><dd>{n.decided_by?.map((p) => "@" + p).join(", ")}</dd>
            {!!n.files?.length && <><dt>Files</dt><dd>{n.files.join(", ")}</dd></>}
            <dt>Where it was decided</dt><dd><a href={n.source} target="_blank" rel="noreferrer">{n.source}</a></dd>
          </dl>
          {!!n.history?.length && (
            <><h3>History</h3>
              <ol>{n.history.map((h, i) => <li key={i}>{h.at.slice(0, 10)}: {h.change}</li>)}</ol></>
          )}
        </>
      )}
      {n.kind === "pattern" && (
        <>
          <div className="id">{n.id}</div><h2>{n.label}</h2>
          <div className="badges"><span className="badge">{n.status}</span><span className="badge">{n.language}</span></div>
          <dl><dt>Why</dt><dd>{n.reason}</dd>
            {n.bad && <><dt>Instead of</dt><dd className="mono">{n.bad}</dd><dt>Write</dt><dd className="mono">{n.good}</dd></>}</dl>
        </>
      )}
      {n.kind === "incident" && (
        <>
          <div className="id">{n.id}</div><h2>{n.label}</h2>
          <dl><dt>What KEEP found</dt><dd>{n.summary}</dd>
            {!!n.suspects?.length && <><dt>Check these recent changes first</dt><dd>{n.suspects.join(", ")}</dd></>}
            {n.url && <><dt>Issue</dt><dd><a href={n.url} target="_blank" rel="noreferrer">{n.url}</a></dd></>}</dl>
        </>
      )}
      {(n.kind === "file" || n.kind === "person") && (
        <><div className="id">{n.kind}</div><h2 className={n.kind === "file" ? "path" : ""}>{n.label}</h2>
          <p>Highlighted on the map: every decision connected to this {n.kind}.</p></>
      )}
    </aside>
  );
}
