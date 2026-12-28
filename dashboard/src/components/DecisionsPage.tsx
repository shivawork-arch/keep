"use client";

import { useEffect, useRef, useState } from "react";
import type { GraphNode } from "@/lib/api";
import type { Memory, PageProps } from "@/components/Dashboard";
import { Tags } from "@/components/MapPage";
import { Broken, DecisionCard, Diff, IncidentList, Panel, ReviewList, Sample } from "@/components/ui";
import { folderOf, linkedTo, neighbours, plural, shortId } from "@/lib/insights";

const FILTERS: Record<string, (d: GraphNode, m: Memory) => boolean> = {
  All: () => true,
  Security: (d) => !!d.security,
  Superseded: (d) => d.status !== "active",
  Broken: (d, m) => m.broken.has(d.id),
};

/** `place` is a file, or a folder ending in "/", picked in the file list. */
export default function DecisionsPage({ memory: m, open, current, place, clearPlace, startOver, showOnMap }: PageProps & {
  current: string | null; place: string | null; clearPlace: () => void; startOver: () => void; showOnMap: (id: string) => void;
}) {
  const [filter, setFilter] = useState("All");
  const detail = useRef<HTMLDivElement>(null);
  const here = m.decisions.filter((d) => !place || d.files?.some((f) => (place.endsWith("/") ? folderOf(f) : f) === place));
  const shown = here.filter((d) => FILTERS[filter](d, m));
  const d = m.decisions.find((x) => x.id === current) ?? shown[0]; // an opened decision may be outside the filter

  useEffect(() => { // on a phone the details sit below the list, so bring them into view
    detail.current?.scrollTo({ top: 0 });
    if (current && window.matchMedia("(max-width: 860px)").matches) detail.current?.scrollIntoView();
  }, [current]);

  return (
    <div className="page decisions">
      <Panel title="All decisions" note={`${m.decisions.length} on record`} className="list">
        <div className="filters">
          {place && <button className="place" onClick={clearPlace} aria-label={`Stop showing only ${place}`}>{place} ×</button>}
          {Object.entries(FILTERS).map(([name, test]) => (
            <button key={name} aria-pressed={filter === name} onClick={() => { setFilter(name); startOver(); }}>{name} {here.filter((x) => test(x, m)).length}</button>
          ))}
        </div>
        <ul>
          {shown.map((x) => (
            <li key={x.id}>
              <button aria-current={x === d ? "true" : undefined} onClick={() => open(x.id)}>
                <span className={`id ${x.status === "active" ? "D" : "I"}`}>{shortId(x.id)}</span>
                <span className="name">{x.label}{m.mixed && x.sample && <Sample />}<small>{x.files?.join("  ")}</small></span>
                {m.broken.has(x.id) && <Broken times={m.broken.get(x.id)!} />}
              </button>
            </li>
          ))}
        </ul>
        {!shown.length && <p className="empty">No decision matches this filter.</p>}
      </Panel>
      <div className="stack detail" ref={detail}>{d && <Detail d={d} m={m} open={open} showOnMap={showOnMap} />}</div>
    </div>
  );
}

function Detail({ d, m, open, showOnMap }: { d: GraphNode; m: Memory; open: (id: string) => void; showOnMap: (id: string) => void }) {
  const linked = linkedTo(d.id, m.nodes, m.edges), near = neighbours(d, m.decisions, linked).slice(0, 3);
  const incidents = m.incidents.filter((i) => m.edges.some((e) => e.source === i.id && e.target === d.id));
  return (
    <>
      <Panel title={d.id} note={<button className="action" onClick={() => showOnMap(d.id)}>Show on the map</button>}>
        <div className="decisionhead"><h3>{d.label}</h3><Tags d={d} /></div>
        <div className="big"><Diff no={d.rejected} yes={d.decision} /></div>
        <div className="facts">
          <div><h4>Why</h4><p>{d.reason}</p><h4>Rule for future code</h4><p>{d.rule}</p></div>
          <div>
            <h4>Decided by</h4><p>{d.decided_by?.map((p) => "@" + p).join(", ")}</p>
            <h4>Files it covers</h4>{d.files?.length ? d.files.map((f) => <p key={f}><code>{f}</code></p>) : <p>No file: KEEP finds it by meaning only.</p>}
            {d.sample ? <><h4>Where it was decided</h4><p>Made up for the sample data</p></>
              : <><h4>Where it was decided</h4><p><a href={d.source} target="_blank" rel="noreferrer">{d.source}</a></p></>}
          </div>
        </div>
      </Panel>
      <div className="two">
        <Panel title="Linked decisions">
          {linked.map((l) => <DecisionCard key={l.why + l.node.id} d={l.node} lead={l.why} open={open} />)}
          {!linked.length && <p className="empty">No other decision depends on this one, and it depends on none.</p>}
        </Panel>
        <div className="stack">
          <Panel title="Pull requests that broke it">
            <ReviewList reviews={m.reviews.filter((r) => r.conflicts.some((c) => c.id === d.id))
              .map((r) => ({ ...r, conflicts: r.conflicts.filter((c) => c.id === d.id) }))} now={m.now} open={open} mixed={m.mixed} showIds={false}
              empty="No reviewed pull request has broken this decision." />
          </Panel>
          {incidents.length > 0 && <Panel title="Incidents behind it"><IncidentList incidents={incidents} open={open} mixed={m.mixed} broken={() => []} /></Panel>}
          <Panel title="History">
            <ul className="history">{d.history?.map((h, i) => <li key={i}><time dateTime={h.at}>{h.at.slice(0, 10)}</time>{h.change.replaceAll("KEEP-", "")}</li>)}</ul>
          </Panel>
        </div>
      </div>
      {near.length > 0 && (
        <Panel title="Also decided for the same folders" note={plural(near.length, "decision")}>
          <div className="three">{near.map((n) => <DecisionCard key={n.id} d={n} open={open} />)}</div>
        </Panel>
      )}
    </>
  );
}
