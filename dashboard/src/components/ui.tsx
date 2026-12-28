// The small parts every page is built from.
import type { ReactNode } from "react";
import type { Commit, GraphNode, Outcome, Review } from "@/lib/api";
import { ago, shortId } from "@/lib/insights";

export type Open = (id: string) => void;

export function Logo() {
  return <h1 className="logo"><i aria-hidden="true" className="del">-</i><i aria-hidden="true" className="add">+</i>KEEP</h1>;
}

export function Panel({ title, note, className = "", children }: { title: string; note?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`panel ${className}`}>
      <header><h2>{title}</h2>{note && <span>{note}</span>}</header>
      <div className="body">{children}</div>
    </section>
  );
}

/** A KEEP ID that opens the record it names. */
export function Id({ id, open, old }: { id: string; open: Open; old?: boolean }) {
  return <button className={`id ${old ? "I" : id.charAt(5)}`} onClick={() => open(id)} aria-label={`Open ${id}`}>{shortId(id)}</button>;
}

/** A choice, written the way code review shows one: what was rejected, then what was decided. */
export function Diff({ no, yes, code = false }: { no?: string | null; yes?: string; code?: boolean }) {
  return (
    <div className={code ? "diff code" : "diff"}>
      {no && <p className="del"><span className="sr">{code ? "Instead of: " : "Rejected: "}</span>{no}</p>}
      {yes && <p className="add"><span className="sr">{code ? "Write: " : "Decided: "}</span>{yes}</p>}
    </div>
  );
}

export function DecisionCard({ d, open, lead, why = true, tag }: { d: GraphNode; open: Open; lead?: string; why?: boolean; tag?: ReactNode }) {
  return (
    <article className="card">
      {lead && <small>{lead}</small>}
      <div className="cardhead"><Id id={d.id} open={open} old={d.status !== "active"} /><h3>{d.label}</h3>{tag}</div>
      <Diff no={d.rejected} yes={d.decision} />
      {why && <p className="why">{d.reason}</p>}
    </article>
  );
}

export function Broken({ times }: { times: number }) {
  return <span className="tag red" title={`${times} reviewed pull request(s) broke this decision`}>broken {times}×</span>;
}

const OUTCOMES: [Outcome, string, string][] = [["open", "to fix", "red"], ["fixed", "fixed", "green"], ["kept", "kept on purpose", "amber"], ["answered", "answered", ""]];

export function ReviewList({ reviews, now, open, mixed, showIds = true, empty = "No pull request reviewed yet. KEEP adds one here each time a pull request opens." }: {
  reviews: Review[]; now: number; open: Open; mixed: boolean; showIds?: boolean; empty?: string;
}) {
  if (!reviews.length) return <p className="empty">{empty}</p>;
  return (
    <ul className="rows reviews">
      {reviews.map((r) => {
        const name = r.title ?? "Title not recorded", ids = [...new Set(r.conflicts.map((c) => c.id))];
        return (
          <li key={r.id}>
            <code>PR {r.number}</code>
            <div>
              <h3>{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{name}</a> : name}{mixed && r.sample && <Sample />}</h3>
              {showIds && ids.length > 0 && <p className="ids">{ids.map((id) => <Id key={id} id={id} open={open} />)}</p>}
            </div>
            <p className="tags">
              {!ids.length && <span className="tag">no conflicts</span>}
              {OUTCOMES.map(([outcome, words, tone]) => {
                const n = r.conflicts.filter((c) => c.outcome === outcome).length;
                return n > 0 && <span key={outcome} className={`tag ${tone}`}>{n} {words}</span>;
              })}
            </p>
            <time dateTime={r.reviewed_at}>{ago(r.reviewed_at, now)}</time>
          </li>
        );
      })}
    </ul>
  );
}

export function CommitList({ commits, now, mixed }: { commits: Commit[]; now: number; mixed: boolean }) {
  if (!commits.length) return <p className="empty">No commit recorded yet. KEEP adds one here on each push.</p>;
  return (
    <ul className="rows commits">
      {commits.map((c) => (
        <li key={c.id}>
          <code>{c.id}</code>
          <div>{c.summary}{mixed && c.sample && <Sample />}<small>{c.authors.map((a) => "@" + a).join(", ")}, {ago(c.date, now)}</small></div>
          <span className={`risk ${c.risk}`}>{c.risk.toLowerCase()} risk</span>
        </li>
      ))}
    </ul>
  );
}

export function IncidentList({ incidents, broken, open, mixed }: {
  incidents: GraphNode[]; broken: (incident: string) => string[]; open: Open; mixed: boolean;
}) {
  if (!incidents.length) return <p className="empty">No incident recorded. Label a GitHub issue “incident” and KEEP links it to the decisions behind it.</p>;
  return (
    <ul className="rows incidents">
      {incidents.map((i) => (
        <li key={i.id}>
          <Id id={i.id} open={open} />
          <div><h3>{i.label}{mixed && i.sample && <Sample />}</h3><small>{i.summary}</small>
            <p className="ids">{broken(i.id).map((id) => <Id key={id} id={id} open={open} />)}</p></div>
        </li>
      ))}
    </ul>
  );
}

export function Bars({ rows, tone, empty }: { rows: { key: string; label: ReactNode; n: number }[]; tone: "red" | "amber" | "green"; empty: string }) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  const most = Math.max(...rows.map((r) => r.n));
  return (
    <ul className={`bars ${tone}`}>
      {rows.map((r) => <li key={r.key}><span>{r.label}</span><i aria-hidden="true"><b style={{ width: `${(100 * r.n) / most}%` }} /></i><em>{r.n}</em></li>)}
    </ul>
  );
}

/** Marks one made-up record where real ones stand beside it. */
export function Sample() {
  return <span className="tag amber sampletag">sample</span>;
}
