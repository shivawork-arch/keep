"use client";

import type { AskAnswer, GraphNode } from "@/lib/api";
import Graph from "@/components/Graph";
import type { PageProps } from "@/components/Dashboard";
import { Broken, CommitList, DecisionCard, Diff, Id, Panel, ReviewList } from "@/components/ui";

export interface Reply { question: string; answer?: AskAnswer; error?: string }

export default function MapPage({ memory: m, open, selected, onSelect, reply, closeReply, lit, readDecision }: PageProps & {
  selected: GraphNode | null; onSelect: (n: GraphNode | null) => void; reply: Reply | null; closeReply: () => void;
  lit: string[]; readDecision: (id: string) => void;
}) {
  const [worst, times] = [...m.broken][0] ?? [];
  const repeated = m.decisions.find((d) => d.id === worst);
  return (
    <div className="page map">
      <Panel title="Knowledge graph" note={<Legend />} className="graphpanel">
        <Graph nodes={m.nodes} edges={m.edges} onSelect={onSelect} lit={lit} />
      </Panel>
      <div className="stack rail">
        {selected ? <Details n={selected} onClose={() => onSelect(null)} open={open} readDecision={readDecision} />
          : reply && <Answer r={reply} onClose={closeReply} open={open} />}
        <Panel title="Latest reviews" note="conflicts KEEP caught"><ReviewList reviews={m.reviews.slice(0, 5)} now={m.now} open={open} mixed={m.mixed} /></Panel>
        {repeated && <Panel title="Most repeated mistake"><DecisionCard d={repeated} open={open} tag={<Broken times={times} />} /></Panel>}
        <Panel title="Latest commits"><CommitList commits={m.commits.slice(0, 3)} now={m.now} mixed={m.mixed} /></Panel>
      </div>
    </div>
  );
}

function Legend() {
  return (
    <span className="legend">
      {["decision", "security", "superseded", "file", "person", "incident"].map((kind) => <span key={kind}><i className={kind} />{kind}</span>)}
    </span>
  );
}

function Close({ what, onClose }: { what: string; onClose: () => void }) {
  return <button className="close" onClick={onClose} aria-label={`Close ${what}`}>×</button>;
}

function Answer({ r, onClose, open }: { r: Reply; onClose: () => void; open: (id: string) => void }) {
  return (
    <Panel title="Answer from memory" note={<Close what="answer" onClose={onClose} />} className="focus">
      <div aria-live="polite">
        <h3 className="question">{r.question}</h3>
        {r.error && <p className="error">{r.error}</p>}
        {r.answer && <p>{r.answer.answer}</p>}
        {!!r.answer?.cited.length && (
          <><h4>From these decisions, lit up on the map</h4>
            <ul className="cited">{r.answer.cited.map((c) => (
              <li key={c.id}><Id id={c.id} open={open} old={c.status !== "active"} />{c.title}{c.status !== "active" && ` (${c.status})`}</li>
            ))}</ul></>
        )}
      </div>
    </Panel>
  );
}

function Details({ n, onClose, open, readDecision }: { n: GraphNode; onClose: () => void; open: (id: string) => void; readDecision: (id: string) => void }) {
  const close = <Close what="details" onClose={onClose} />;
  if (n.kind === "decision") return (
    <Panel title={n.id} note={close} className="focus">
      <h3 className="question">{n.label}</h3>
      <Tags d={n} />
      <Diff no={n.rejected} yes={n.decision} />
      <h4>Why</h4><p>{n.reason}</p>
      <h4>Rule for future code</h4><p>{n.rule}</p>
      <h4>Decided by</h4><p>{n.decided_by?.map((p) => "@" + p).join(", ")}</p>
      <button className="action" onClick={() => readDecision(n.id)}>Links, reviews and history</button>
    </Panel>
  );
  if (n.kind === "incident") return (
    <Panel title={n.id} note={close} className="focus">
      <h3 className="question">{n.label}</h3>
      <h4>What KEEP found</h4><p>{n.summary}</p>
      {!!n.suspects?.length && <><h4>Check these recent changes first</h4><p className="ids">{n.suspects.map((id) => <Id key={id} id={id} open={open} />)}</p></>}
      {n.url && <p><a href={n.url} target="_blank" rel="noreferrer">Open the issue</a></p>}
    </Panel>
  );
  return (
    <Panel title={n.kind === "file" ? "File" : "Person"} note={close} className="focus">
      <h3 className="question">{n.kind === "file" ? <code>{n.label}</code> : n.label}</h3>
      <p>Lit up on the map: every decision connected to this {n.kind}.</p>
    </Panel>
  );
}

export function Tags({ d }: { d: GraphNode }) {
  return (
    <p className="tags">
      <span className={`tag ${d.status === "active" ? "green" : "red"}`}>{d.status}</span>
      <span className="tag">{d.confidence?.toLowerCase()} confidence</span>
      {d.security && <span className="tag amber">security</span>}
      {d.decay === "likely_outdated" && <span className="tag amber">may be outdated</span>}
    </p>
  );
}
