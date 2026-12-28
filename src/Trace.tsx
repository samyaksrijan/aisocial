import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Snapshot } from "../server/engine";
import type { Event } from "../server/network";

export type Agent = Snapshot["agents"][number];
export type Discovery = {
  assignment: {
    assigneeId: string;
    stageId: string;
    requiredCapability: string;
  };
  candidates: { id: string; reason: string; score: number }[];
  input: unknown;
};
export function discoveries(events: Event[]) {
  return events
    .filter((e) => e.type === "Discovery")
    .map((e) => e.evidence as Discovery);
}
export function artifact(event?: Event) {
  return (event?.evidence as { envelope?: { payload: { result: unknown } } })
    ?.envelope?.payload.result;
}
export function Rankings({ record }: { record: Discovery }) {
  return (
    <div className="ranking">
      <h3>At selection · {record.assignment.stageId}</h3>
      {record.candidates.map((p) => (
        <div
          key={p.id}
          className={p.id === record.assignment.assigneeId ? "winner" : ""}
        >
          <b>{p.id}</b>
          <span>{p.score}</span>
          <span>{p.reason}</span>
        </div>
      ))}
      <small>Eligible first, then highest trust. Ties use descending ID.</small>
    </div>
  );
}
export function Profile({ agent, events }: { agent: Agent; events: Event[] }) {
  const history = events.filter((e) => e.receipt?.agent === agent.id);
  return (
    <div className="profile">
      <div className="row">
        <h2>{agent.id}</h2>
        <span className="pill">{agent.status}</span>
      </div>
      <p>
        {agent.owner} · {agent.capability.replaceAll("_", " ")}
      </p>
      <div className="trustbar">
        <span>Capability trust</span>
        <b>{agent.score} / 100</b>
      </div>
      <meter
        aria-label="Capability trust"
        min={0}
        max={100}
        low={40}
        optimum={100}
        value={agent.score}
      />
      <h3>Permission</h3>
      <code>{agent.scope}</code>
      <h3>Ed25519 fingerprint</h3>
      <code>{agent.fingerprint}</code>
      <h3>Work history</h3>
      {history.length ? (
        history.map((e) => <Activity key={e.receipt!.id} event={e} />)
      ) : (
        <p>No receipts in this run.</p>
      )}
    </div>
  );
}
export function Activity({ event }: { event: Event }) {
  const receipt = event.receipt;
  const evidence = event.evidence as {
    checks?: { signerValid: boolean; principalValid: boolean };
    before?: number;
    after?: number;
    candidates?: { id: string; reason: string; score: number }[];
    target?: string;
  };
  return (
    <details className={"event " + event.type}>
      <summary>
        <div className="row">
          <b>{event.agent}</b>
          <small>{event.type}</small>
          <time>{event.time.slice(11, 19)}</time>
          {receipt && (
            <span className={receipt.delta > 0 ? "green" : "redText"}>
              {receipt.before} → {receipt.after}
            </span>
          )}
        </div>
        <div className="reason">{event.summary}</div>
        <ChevronDown className="expand" />
        {evidence.checks && event.type === "Rejected" && (
          <small>
            Assignment signature{" "}
            {evidence.checks.signerValid ? "valid" : "invalid"} · Actor{" "}
            {evidence.checks.principalValid ? "authenticated" : "unverified"}
          </small>
        )}
        {evidence.before !== undefined && (
          <small>
            {evidence.target ?? event.agent} trust {evidence.before} →{" "}
            {evidence.after}
          </small>
        )}
      </summary>
      <div className="evidence">
        <small>{event.time}</small>
        {evidence.candidates && (
          <div className="ranking">
            {evidence.candidates.map((p) => (
              <div key={p.id}>
                <b>{p.id}</b> {p.score} · {p.reason}
              </div>
            ))}
          </div>
        )}
        {receipt && (
          <p>
            Receipt <code>{receipt.id}</code> · {receipt.delta > 0 ? "+" : ""}
            {receipt.delta}
          </p>
        )}
        <details>
          <summary>Raw evidence</summary>
          <pre>
            {JSON.stringify({ evidence: event.evidence, receipt }, null, 2)}
          </pre>
        </details>
      </div>
    </details>
  );
}

export function Evidence({
  run,
  initial,
}: {
  run?: Snapshot;
  initial?: number;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("All");
  const [cursor, setCursor] = useState<number>();
  const [selected, setSelected] = useState<number | undefined>(initial);
  if (!run) return <p>Start a mission or an attack to inspect its evidence.</p>;
  const events = run.events;
  const count = cursor ?? events.length;
  const visible = events.slice(0, count);
  const current = events[selected ?? count - 1] ?? events[count - 1];
  const results = visible
    .map((event, index) => ({ event, index }))
    .filter(
      ({ event }) =>
        (filter === "All" ||
          event.type === filter ||
          (filter === "Receipts" && !!event.receipt)) &&
        [
          event.agent,
          event.summary,
          event.type,
          event.receipt?.id,
          event.receipt?.stageId,
          event.receipt?.taskId,
        ]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    );
  const latest = new Map<string, number>();
  for (const e of visible)
    if (e.receipt) latest.set(e.receipt.agent, e.receipt.after);
  const change = (step: number) => {
    setCursor(step);
    setSelected(undefined);
  };
  const record = discoveries(visible).find(
    (d) => d.assignment.stageId === current?.receipt?.stageId,
  );
  const data = current?.evidence as {
    checks?: { signerValid: boolean; principalValid: boolean };
    envelope?: { payload: { assignment: unknown; result: unknown } };
    claim?: unknown;
  };
  return (
    <>
      <div className="bar replay">
        <button
          aria-label="Previous event"
          disabled={count <= 1}
          onClick={() => change(count - 1)}
        >
          <ChevronLeft />
        </button>
        <input
          type="range"
          aria-label="Replay position"
          min={1}
          max={events.length}
          value={count}
          onChange={(e) => change(+e.target.value)}
        />
        <button
          aria-label="Next event"
          disabled={count === events.length}
          onClick={() => change(count + 1)}
        >
          <ChevronRight />
        </button>
        <span>
          {count} / {events.length} events
        </span>
        <button
          onClick={() => {
            setCursor(undefined);
            setSelected(undefined);
          }}
        >
          Latest
        </button>
      </div>
      <div className="scoreline">
        {[...latest].map(([id, score]) => (
          <span key={id}>
            {id} <b>{score}</b>
          </span>
        ))}
      </div>
      <div className="split evidenceLayout">
        <section>
          <div className="search">
            <Search />
            <input
              placeholder="Search agent, task or receipt"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="filters">
            {["All", "Discovery", "Verified", "Rejected", "Receipts"].map(
              (f) => (
                <button
                  key={f}
                  className={filter === f ? "selected" : ""}
                  onClick={() => setFilter(f)}
                >
                  {f}
                </button>
              ),
            )}
          </div>
          {results.length === 0 && <p>No matching events.</p>}
          {results.reverse().map(({ event, index }) => (
            <button
              className={"eventRow " + (current === event ? "selected" : "")}
              key={index}
              onClick={() => setSelected(index)}
            >
              <span>
                {event.agent} · {event.type}
              </span>
              <small>{event.summary}</small>
            </button>
          ))}
        </section>
        <section className="inspector">
          <small>{current.time}</small>
          <h2>
            {current.agent} · {current.type}
          </h2>
          <p>{current.summary}</p>
          {current.receipt && (
            <>
              <div className="trustbar">
                <span>Trust change</span>
                <b>
                  {current.receipt.before} → {current.receipt.after}
                </b>
              </div>
              <h3>Receipt</h3>
              <code>{current.receipt.id}</code>
              <h3>Task · {current.receipt.stageId}</h3>
              <code>{current.receipt.taskId}</code>
            </>
          )}
          {data.checks && (
            <p>
              Assignment signature{" "}
              {data.checks.signerValid ? "valid" : "invalid"} · Principal{" "}
              {data.checks.principalValid ? "authenticated" : "unverified"}
            </p>
          )}
          {record && (
            <details>
              <summary>Task input</summary>
              <pre>{JSON.stringify(record.input, null, 2)}</pre>
            </details>
          )}
          {current.type === "Discovery" && (
            <Rankings record={current.evidence as Discovery} />
          )}
          {Boolean(data.envelope || data.claim) && (
            <details open>
              <summary>Signed result</summary>
              <pre>
                {JSON.stringify(artifact(current) ?? data.claim, null, 2)}
              </pre>
            </details>
          )}
          <details>
            <summary>Raw JSON</summary>
            <pre>{JSON.stringify(current, null, 2)}</pre>
          </details>
        </section>
      </div>
    </>
  );
}
