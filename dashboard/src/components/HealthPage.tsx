import type { PageProps } from "@/components/Dashboard";
import { Bars, CommitList, Id, IncidentList, Panel, ReviewList } from "@/components/ui";
import { countOutcomes, plural } from "@/lib/insights";

export default function HealthPage({ memory: m, open }: PageProps) {
  const active = m.decisions.filter((d) => d.status === "active"), old = m.decisions.length - active.length;
  const clear = m.reviews.filter((r) => !r.conflicts.length).length, outcome = countOutcomes(m.reviews);
  const caught = Object.values(outcome).reduce((a, b) => a + b, 0);
  const linked = new Set(m.incidents.flatMap((i) => m.behind(i.id))).size;
  const fates = [[outcome.fixed, "fixed"], [outcome.open, "to fix"], [outcome.kept, "kept"], [outcome.answered, "answered"]].filter(([n]) => n).map((x) => x.join(" "));
  const sync = m.outOfStep === null ? ["Unknown", "Neo4j did not answer"] : m.outOfStep ? [m.outOfStep, "run POST /sync/repair"] : ["In step", "checked just now"];
  const totals = [
    [active.length, "active decisions", `${old} superseded`], [m.reviews.length, "pull requests reviewed", `${clear} with no conflicts`],
    [caught, "conflicts caught", fates.join(", ") || "none so far"], [m.incidents.length, "incidents linked", `${plural(linked, "decision")} involved`],
    [sync[0], m.outOfStep ? "records out of step" : "MongoDB and Neo4j", sync[1]],
  ];
  const attention = [
    ...active.filter((d) => d.decay === "likely_outdated").map((d) => ({ d, why: "The code changed a lot since. It may be outdated." })),
    ...active.filter((d) => d.confidence === "LOW").map((d) => ({ d, why: "Low confidence: KEEP found little evidence for it." })),
    ...active.filter((d) => !d.files?.length).map((d) => ({ d, why: "Covers no file, so KEEP can only find it by meaning." })),
  ];
  const most = Math.max(...m.usage.map((u) => u.calls), 1);
  return (
    <div className="page health">
      <dl className="totals">{totals.map(([n, name, note]) => <div key={name}><dt>{name}</dt><dd>{n}</dd><small>{note}</small></div>)}</dl>
      <Panel title="Reviewed pull requests" note="what KEEP found, and what happened next"><ReviewList reviews={m.reviews.slice(0, 20)} now={m.now} open={open} mixed={m.mixed} /></Panel>
      <div className="stack">
        {attention.length > 0 && <Panel title="Needs a look"><ul className="rows incidents">{attention.map(({ d, why }) => (
          <li key={d.id + why}><Id id={d.id} open={open} /><div><h3>{d.label}</h3><small>{why}</small></div></li>))}</ul></Panel>}
        <Panel title="Decisions broken most often" note="pull requests">
          <Bars tone="red" empty="No conflict found yet." rows={[...m.broken].slice(0, 7).map(([id, n]) => (
            { key: id, n, label: <><Id id={id} open={open} /> {m.decisions.find((d) => d.id === id)?.label}</> }))} />
        </Panel>
        <Panel title="Busy files with no decision" note="recorded commits">
          <Bars tone="amber" empty="Every file in the recorded commits is covered by a decision." rows={m.gaps.map((g) => ({ key: g.file, n: g.commits, label: <code>{g.file}</code> }))} />
        </Panel>
        <Panel title="Decisions by folder"><Bars tone="green" empty="No decision covers a file yet." rows={m.folders.slice(0, 9).map((f) => ({ key: f.path, n: f.decisions, label: <code>{f.path}</code> }))} /></Panel>
      </div>
      <div className="stack">
        <Panel title="Claude calls, last 14 days" note={`limit ${m.callCap} a day`}>
          <ol className="columns">{m.usage.map((u) => (
            <li key={u.date} title={`${u.date}: ${plural(u.calls, "call")}`}><em>{u.calls}</em><i style={{ height: `${(100 * u.calls) / most}%` }} /><small>{Number(u.date.slice(8))}</small></li>))}</ol>
        </Panel>
        <Panel title="Incidents and the decisions behind them"><IncidentList incidents={m.incidents} broken={m.behind} open={open} mixed={m.mixed} /></Panel>
        <Panel title="Latest commits" note="risk judged by KEEP"><CommitList commits={m.commits.slice(0, 6)} now={m.now} mixed={m.mixed} /></Panel>
      </div>
    </div>
  );
}
