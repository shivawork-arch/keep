import type { PageProps } from "@/components/Dashboard";
import { Broken, CommitList, DecisionCard, Diff, Id, IncidentList, Panel } from "@/components/ui";
import { experts, plural, shortId } from "@/lib/insights";

export default function OnboardingPage({ memory: m, open }: PageProps) {
  const security = m.decisions.filter((d) => d.security && d.status === "active");
  const repeated = [...m.broken].flatMap(([id, times]) => {
    const d = m.decisions.find((x) => x.id === id && x.status === "active");
    return d && !d.security ? [{ d, times }] : []; // security decisions are already in step 1
  }).slice(0, 4);
  return (
    <div className="page onboarding">
      <div className="stack">
        <Panel title="1. Keep it secure" note={plural(security.length, "decision")}>
          {security.map((d) => <DecisionCard key={d.id} d={d} open={open} />)}
          {!security.length && <p className="empty">No security decision on record yet.</p>}
        </Panel>
        <Panel title="2. Know who to ask">
          <ul className="rows people">{experts(m.decisions).slice(0, 7).map((p) => (
            <li key={p.name}><h3>@{p.name}</h3><em>{plural(p.decisions, "decision")}</em><small>{p.folders.slice(0, 4).join("  ")}</small></li>))}</ul>
        </Panel>
      </div>
      <div className="stack">
        <Panel title="3. Write code like this" note="KEEP checks these on every pull request">
          {m.rules.map((r) => (
            <article className="card" key={r.id}>
              <div className="cardhead"><span className="id P">{shortId(r.id)}</span><h3>{r.label}</h3></div>
              {(r.bad || r.good) && <Diff code no={r.bad} yes={r.good} />}
              <p className="why">{r.reason}</p>
            </article>
          ))}
          {!m.rules.length && <p className="empty">No coding rule yet. KEEP proposes one when the same feedback shows up in three pull requests.</p>}
        </Panel>
        <Panel title="4. Avoid what others got wrong" note="from reviewed pull requests">
          {repeated.map(({ d, times }) => <DecisionCard key={d.id} d={d} open={open} tag={<Broken times={times} />} why={false} />)}
          {!repeated.length && <p className="empty">No reviewed pull request has broken a decision yet.</p>}
        </Panel>
      </div>
      <div className="stack">
        <Panel title="5. Learn from what broke"><IncidentList incidents={m.incidents} broken={m.behind} open={open} mixed={m.mixed} /></Panel>
        <Panel title="6. Catch up on recent changes"><CommitList commits={m.commits.slice(0, 6)} now={m.now} mixed={m.mixed} /></Panel>
        {m.replaced.length > 0 && <Panel title="7. Forget these old rules"><ul className="cited">{m.replaced.map((d) => (
          <li key={d.id}><Id id={d.id} open={open} old />{d.label}</li>))}</ul></Panel>}
      </div>
    </div>
  );
}
