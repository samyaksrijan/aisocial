import { useState } from "react";
import { ArrowRight, Search, ChevronRight } from "lucide-react";
import type { Snapshot } from "../server/engine";
import { capabilities, discoveries, stages, type Info } from "./trace";
import type { Discovery } from "../server/network";

export function NetworkView({
  info,
  run,
  selection,
}: {
  info: Info;
  run?: Snapshot;
  selection: string;
}) {
  const [query, setQuery] = useState("");
  const roster = run?.agents ?? info.agents;
  const events = run?.events ?? [];
  const assignments = discoveries(events);
  const capability = Object.keys(capabilities).find(
    (stage) => stage === selection,
  );
  const selected =
    roster.find((a) => a.id === selection) ??
    roster.find(
      (a) =>
        a.id ===
        assignments
          .filter((d) => d.assignment.requiredCapability === capability)
          .at(-1)?.assignment.assigneeId,
    ) ??
    roster.find((a) => a.capability === capability) ??
    roster[0];
  const matches = assignments.filter(
    (d) => d.assignment.requiredCapability === selected.capability,
  );
  const work = events
    .map((event, index) => ({ event, index }))
    .filter(
      ({ event }) =>
        event.agent === selected.id ||
        (event.type === "Discovery" &&
          (event.evidence as Discovery).assignment.assigneeId === selected.id),
    );
  const eligible = (agent: (typeof roster)[number]) =>
    assignments
      .filter((d) => d.assignment.requiredCapability === agent.capability)
      .at(-1)
      ?.candidates.find((c) => c.id === agent.id)?.reason ??
    info.eligibility[agent.id];
  const visible = roster.filter((a) =>
    [a.id, a.owner, a.capability, a.scope]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  return (
    <>
      <div className="intro">
        <div>
          <small className="caption">Capability registry</small>
          <h1>Agent network</h1>
          <p>Inspect who was eligible and why each partner was selected.</p>
        </div>
        <label className="search">
          <Search />
          <input
            aria-label="Search agents"
            value={query}
            placeholder="Search agents"
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <div className="networkLayout">
        <section className="graph">
          <div className="sectionHead">
            <h2>Handoffs</h2>
            <small>{assignments.length} assignments</small>
          </div>
          {assignments.length > 0 && (
            <div className="links" aria-label="Recorded handoff graph">
              {assignments.map(({ assignment, requester }) => {
                const target = assignment.assigneeId;
                const rejected = run?.receipts.some(
                  (r) =>
                    r.agent === target &&
                    r.taskId === assignment.taskId &&
                    r.verdict === "invalid",
                );
                return (
                  <div
                    className={"linkRow " + (rejected ? "failedLink" : "")}
                    key={assignment.taskId}
                  >
                    {requester === "Supervisor" ? (
                      <span>{requester}</span>
                    ) : (
                      <a href={"#network/" + requester}>{requester}</a>
                    )}
                    <span className="edge">
                      <small>{assignment.stageId}</small>
                      <ArrowRight />
                    </span>
                    <a
                      href={"#network/" + target}
                      aria-current={selected.id === target}
                    >
                      {target}
                    </a>
                  </div>
                );
              })}
            </div>
          )}
          {!assignments.length && (
            <p>Run a mission to reveal the links between agents.</p>
          )}
          <div className="groups">
            {[...stages, "assess_impact" as const, "review" as const].map(
              (stage) => {
                const group = visible.filter((a) => a.capability === stage);
                if (!group.length) return null;
                return (
                  <div key={stage} className="group">
                    <h3>{capabilities[stage]}</h3>
                    {group.map((a) => {
                      const assigned = assignments.some(
                        (d) => d.assignment.assigneeId === a.id,
                      );
                      const reason = eligible(a);
                      return (
                        <a
                          key={a.id}
                          className="agentNode"
                          aria-current={selected.id === a.id}
                          href={"#network/" + a.id}
                        >
                          <b>{a.id}</b>
                          <span>{a.score}</span>
                          <small>
                            {a.status === "Quarantined"
                              ? "Quarantined"
                              : assigned
                                ? "Assigned"
                                : reason === "Eligible"
                                  ? "Eligible alternative"
                                  : reason}
                          </small>
                        </a>
                      );
                    })}
                  </div>
                );
              },
            )}
          </div>
          {!visible.length && <p>No matching agents.</p>}
        </section>
        <section className="inspector">
          <div className="sectionHead">
            <h2>{selected.id}</h2>
            <strong>{selected.score} trust</strong>
          </div>
          <p>
            {selected.owner} · {selected.status}
          </p>
          <p>
            {capabilities[selected.capability]} · <code>{selected.scope}</code>
          </p>
          <small>Ed25519 fingerprint</small>
          <code className="fingerprint">{selected.fingerprint}</code>
          <h3>Assigned work & receipts</h3>
          {work.length ? (
            work.map(({ event, index }) => (
              <a className="record" href={"#evidence/" + index} key={index}>
                {event.type} · {event.receipt?.stageId ?? event.summary}
                <ChevronRight />
              </a>
            ))
          ) : (
            <p>No recorded work in this run.</p>
          )}
        </section>
      </div>
      <div className="sectionHead timelineTitle">
        <h2>Candidate comparison</h2>
        <small>Scope and capability first, then trust and descending ID</small>
      </div>
      {matches.length ? (
        matches.map((d) => (
          <section className="ranking" key={d.assignment.taskId}>
            <h3>
              {d.assignment.stageId} · {d.requester} selected{" "}
              {d.assignment.assigneeId}
            </h3>
            <div className="rank heading">
              <span>Candidate</span>
              <span>At selection</span>
              <span>Now</span>
              <span>Decision</span>
            </div>
            {d.candidates
              .filter(
                (c) =>
                  roster.find((a) => a.id === c.id)?.capability ===
                  selected.capability,
              )
              .map((c) => (
                <div className="rank" key={c.id}>
                  <a href={"#network/" + c.id}>{c.id}</a>
                  <span>{c.score}</span>
                  <span>{roster.find((a) => a.id === c.id)?.score}</span>
                  <span>
                    {c.id === d.assignment.assigneeId ? "Selected" : c.reason}
                  </span>
                </div>
              ))}
          </section>
        ))
      ) : (
        <p>Run a mission to see the recorded ranking for this capability.</p>
      )}
    </>
  );
}
