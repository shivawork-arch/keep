import type { PageProps } from "@/components/Dashboard";
import { CommitList, DecisionCard, Diff, Id, IncidentList, Panel } from "@/components/ui";
import { experts, plural, shortId } from "@/lib/insights";

export default function OnboardingPage({ memory: m, open }: PageProps) {
  const security = m.decisions.filter((d) => d.security && d.status === "active");
  const repeated = [...m.broken].flatMap(([id, times]) => {
    const d = m.decisions.find((x) => x.id === id && x.status === "active");
    return d && !d.security ? [{ d, times }] : []; // security decisions already have their own list
  }).slice(0, 4);
  return (
    <div className="page onboarding">
      <div className="stack">
        <Panel title="Security decisions">
          {security.map((d) => <DecisionCard key={d.id} d={d} open={open} />)}
          {!security.length && <p className="empty">No security decision on record yet.</p>}
        </Panel>
        <Panel title="Who to ask">
          <ul className="rows people">{experts(m.decisions).slice(0, 7).map((p) => (
            <li key={p.name}><h3>@{p.name}</h3><em>{plural(p.decisions, "decision")}</em><small>{p.folders.slice(0, 4).join("  ")}</small></li>))}</ul>
        </Panel>
      </div>
      <div className="stack">
        <Panel title="Coding rules">
          {m.rules.map((r) => (
            <article className="card" key={r.id}>
              <div className="cardhead"><span className="id">{shortId(r.id)}</span><h3>{r.label}</h3></div>
              {(r.bad || r.good) && <Diff code no={r.bad} yes={r.good} />}
              <p className="why">{r.reason}</p>
            </article>
          ))}
          {!m.rules.length && <p className="empty">No coding rule yet. KEEP proposes one when the same feedback shows up in three pull requests.</p>}
        </Panel>
        <Panel title="Decisions people break">
          {repeated.map(({ d, times }) => <DecisionCard key={d.id} d={d} open={open} broken={times} why={false} />)}
          {!repeated.length && <p className="empty">No reviewed pull request has broken a decision yet.</p>}
        </Panel>
      </div>
      <div className="stack">
        <Panel title="Past incidents"><IncidentList incidents={m.incidents} broken={m.behind} open={open} mixed={m.mixed} /></Panel>
        <Panel title="Recent commits"><CommitList commits={m.commits.slice(0, 6)} now={m.now} mixed={m.mixed} /></Panel>
        {m.replaced.length > 0 && <Panel title="Superseded decisions"><ul className="cited">{m.replaced.map((d) => (
          <li key={d.id}><Id id={d.id} open={open} old />{d.label}</li>))}</ul></Panel>}
      </div>
    </div>
  );
}
