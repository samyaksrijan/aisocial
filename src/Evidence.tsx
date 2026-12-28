import { useState } from "react";
import { ChevronLeft, ChevronRight, Search, Code2 } from "lucide-react";
import type { Snapshot } from "../server/engine";
import { discoveries, facts, labels, roadId, names } from "./trace";

function Inspector({ run, index }: { run: Snapshot; index: number }) {
  const event = run.events[index];
  const evidence = facts(event);
  const receipt = event.receipt;
  const assignment = evidence.envelope?.payload.assignment;
  const taskId = assignment?.taskId ?? receipt?.taskId;
  const discovery = discoveries(run.events.slice(0, index + 1)).find(
    (d) => d.assignment.taskId === taskId,
  );
  const input =
    discovery?.input ??
    (event.type === "Discovery"
      ? (event.evidence as { input: unknown }).input
      : undefined);
  const result =
    evidence.envelope?.payload.result ??
    evidence.claim ??
    evidence.original ??
    (event.type === "Complete" ? event.evidence : undefined);
  const taskIndex = run.events.findIndex(
    (e) =>
      e.type === "Discovery" &&
      (e.evidence as { assignment: { taskId: string } }).assignment.taskId ===
        taskId,
  );
  return (
    <section className="inspector">
      <div className="sectionHead">
        <h2>{event.type}</h2>
        <small>{new Date(event.time).toLocaleTimeString("en-GB")}</small>
      </div>
      <p>
        {event.agent === "Supervisor" ? (
          event.agent
        ) : (
          <a href={"#network/" + event.agent}>{event.agent}</a>
        )}{" "}
        · {event.summary}
      </p>
      {receipt && (
        <div className="receipt">
          <h3>Trust change</h3>
          <strong>
            {receipt.before} → {receipt.after} ({receipt.delta > 0 ? "+" : ""}
            {receipt.delta})
          </strong>
          <small>Receipt</small>
          <code>{receipt.id}</code>
          <small>Task · {receipt.stageId}</small>
          <a href={"#evidence/" + taskIndex}>
            <code>{receipt.taskId}</code>
          </a>
        </div>
      )}
      {evidence.checks && (
        <div className="checks">
          <h3>Verification</h3>
          <p>Expected signer · {evidence.checks.expectedSigner}</p>
          <p>
            Assignment signature ·{" "}
            {evidence.checks.signerValid ? "Valid" : "Invalid"}
          </p>
          <p>
            Actor identity ·{" "}
            {evidence.checks.principalValid ? "Authenticated" : "Unverified"}
          </p>
          <p>Supervisor · {evidence.supervisor ?? evidence.checks.error}</p>
          <details>
            <summary>Signed envelope</summary>
            <pre>{JSON.stringify(evidence.envelope, null, 2)}</pre>
          </details>
        </div>
      )}
      {evidence.authenticated && (
        <p>Claim signature valid · Supervisor issuance missing</p>
      )}
      {evidence.before !== undefined && (
        <p>
          {evidence.target ?? event.agent} trust · {evidence.before} →{" "}
          {evidence.after}
        </p>
      )}
      {evidence.decisions && (
        <>
          <h3>Allocation decisions</h3>
          <small>
            Excluded roads ·{" "}
            {run.fixture.roads
              .filter((r) => !r.open)
              .map(roadId)
              .join(", ") || "None"}
          </small>
          {evidence.decisions.map((d) => (
            <div className="decision" key={d.id}>
              <b>
                {names[d.id]} · Priority {d.priority}
              </b>
              <p>
                {d.path.join(" → ") || "Unreachable"}{" "}
                {d.minutes !== null && " · " + d.minutes + " min"}
              </p>
              <p>
                Stock {d.before} → {d.after} · {d.kits} planned · {d.unmet}{" "}
                unmet
              </p>
              <small>{d.reason}</small>
            </div>
          ))}
        </>
      )}
      {event.type === "Discovery" && (
        <a
          href={
            "#network/" +
            (event.evidence as { assignment: { assigneeId: string } })
              .assignment.assigneeId
          }
        >
          Inspect candidates
        </a>
      )}
      {input !== undefined && (
        <details>
          <summary>Inputs</summary>
          <pre>{JSON.stringify(input, null, 2)}</pre>
        </details>
      )}
      {result !== undefined && (
        <details>
          <summary>Output</summary>
          <pre>{JSON.stringify(result, null, 2)}</pre>
        </details>
      )}
      <details>
        <summary>
          <Code2 />
          Raw JSON
        </summary>
        <pre>{JSON.stringify(event, null, 2)}</pre>
      </details>
    </section>
  );
}
export function Evidence({
  run,
  selection,
}: {
  run?: Snapshot;
  selection: string;
}) {
  const [filter, setFilter] = useState("All");
  const [query, setQuery] = useState("");
  const [replay, setReplay] = useState(false);
  if (!run)
    return (
      <>
        <h1>Evidence</h1>
        <p>Run a mission or attack to inspect signed results and receipts.</p>
        <a className="primary" href="#missions">
          Open missions
        </a>
      </>
    );
  const index =
    selection !== "" &&
    Number.isInteger(Number(selection)) &&
    run.events[+selection]
      ? +selection
      : run.events.length - 1;
  const events = run.events
    .map((event, index) => ({ event, index }))
    .filter((entry) => !replay || entry.index <= index);
  const filtered = events.filter(
    ({ event }) =>
      (filter === "All" ||
        (filter === "Receipts" ? event.receipt : event.type === filter)) &&
      [
        event.agent,
        event.type,
        event.summary,
        event.receipt?.id,
        event.receipt?.taskId,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const scores = new Map<string, number>();
  for (const { event } of events)
    if (event.receipt) scores.set(event.agent, event.receipt.after);
  return (
    <>
      <div className="intro">
        <div>
          <small className="caption">
            {labels[run.scenario]} · {run.id.slice(0, 8)}
          </small>
          <h1>Evidence</h1>
          <p>
            {run.events.length} events · {run.receipts.length} receipts
          </p>
        </div>
        <button
          disabled={run.status === "running"}
          onClick={() => {
            setReplay(!replay);
            setFilter("All");
            setQuery("");
            location.hash = replay ? "evidence" : "evidence/0";
          }}
        >
          {replay ? "End replay" : "Replay events"}
        </button>
      </div>
      {replay && (
        <div className="replay">
          <button
            disabled={index === 0}
            onClick={() => (location.hash = "evidence/" + (index - 1))}
            aria-label="Previous event"
          >
            <ChevronLeft />
          </button>
          <b>
            Event {index + 1} / {run.events.length}
          </b>
          <button
            disabled={index === run.events.length - 1}
            onClick={() => (location.hash = "evidence/" + (index + 1))}
            aria-label="Next event"
          >
            <ChevronRight />
          </button>
          <small>
            {[...scores].map(([id, score]) => id + " " + score).join(" · ") ||
              "All agents at 50"}
          </small>
        </div>
      )}
      <div className="evidenceLayout">
        <section className="timeline">
          <label className="search">
            <Search />
            <input
              aria-label="Search events"
              placeholder="Search events or receipts"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="filters">
            {["All", "Discovery", "Verified", "Rejected", "Receipts"].map(
              (label) => (
                <button
                  key={label}
                  aria-pressed={label === filter}
                  onClick={() => setFilter(label)}
                >
                  {label}
                </button>
              ),
            )}
          </div>
          {filtered.map(({ event, index: i }) => (
            <a
              className={"event " + event.type}
              key={i}
              href={"#evidence/" + i}
              aria-current={i === index}
            >
              <b>
                {event.agent} · {event.type}
              </b>
              <small>{event.summary}</small>
              {event.receipt && (
                <strong>
                  {event.receipt.before} → {event.receipt.after}
                </strong>
              )}
            </a>
          ))}
          {!filtered.length && <p>No matching events.</p>}
        </section>
        <Inspector key={index} run={run} index={index} />
      </div>
    </>
  );
}
