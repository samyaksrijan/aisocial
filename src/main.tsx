import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import type { Snapshot } from "../server/engine";
import type { Event, Scenario } from "../server/network";
import type { Fixture } from "../server/mission";
import { MapView } from "./Map";
import "./styles.css";

type NetworkInfo = Pick<Snapshot, "agents" | "fixture">;
const labels = {
  teamwork: "Run mission",
  impersonation: "Impersonation",
  "fake-reviews": "Fake reviews",
  "bad-work": "Bad work",
};
const explain = {
  teamwork: "Three agents coordinate a dispatch.",
  impersonation: "A different key claims Wayfinder’s assignment.",
  "fake-reviews":
    "Two accounts submit fabricated rewards and replay a receipt.",
  "bad-work":
    "A signed plan uses a blocked road. An eligible planner can retry.",
};
const stageNames = ["Normalize demand", "Plan dispatch", "Audit plan"];
const shelterNames: Record<string, string> = {
  N: "North",
  E: "East",
  S: "South",
};
async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch("/api/" + path, options);
  const body = await res.json();
  if (!res.ok) throw Error(body.error || "Connection failed");
  return body;
}
function download(run: Snapshot) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download =
    "pactmesh-" + run.scenario + "-" + run.id.slice(0, 8) + ".json";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Dispatch({ fixture, run }: { fixture: Fixture; run?: Snapshot }) {
  const plan = run?.plan;
  const demand = fixture.reports.reduce(
    (sum, r) => sum + Number(r.message.match(/(\d+) kits/)?.[1]),
    0,
  );
  return (
    <section className="dispatch">
      <div className="sectionHead">
        <h2>Dispatch map</h2>
        <div className="legend">
          <span className="line" /> {plan ? "Planned" : "Open"}{" "}
          <span className="line red" /> Blocked
        </div>
      </div>
      <div className="mapWrap">
        <MapView fixture={fixture} plan={plan} />
      </div>
      <div className="metrics">
        <div>
          <small>Stock</small>
          <strong>{fixture.stock}</strong>
        </div>
        <div>
          <small>Requested</small>
          <strong>{demand}</strong>
        </div>
        <div>
          <small>Planned</small>
          <strong className="green">{plan?.planned ?? "—"}</strong>
        </div>
        <div>
          <small>Unmet</small>
          <strong className="amber">{plan?.unmet ?? "—"}</strong>
        </div>
      </div>
      <div className="routes">
        {fixture.reports.map((r, i) => {
          const route = plan?.routes.find((item) => item.id === r.id);
          return (
            <div className="route" key={r.id}>
              <div>
                <b>{shelterNames[r.id]}</b>
                <small>Priority {r.message.match(/Priority (\d+)/)?.[1]}</small>
              </div>
              <div className="path">
                {route ? route.path.join(" → ") || "Unreachable" : r.source}
              </div>
              <div>
                {route
                  ? route.minutes === null
                    ? "—"
                    : route.minutes + " min"
                  : r.message.match(/\d+ kits/)?.[0]}
              </div>
              <div>
                {route ? <b>{route.kits} kits</b> : <small>Pending</small>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
function Handoffs({ events }: { events: Event[] }) {
  const selected = events
    .filter((e) => e.type === "Discovery")
    .map(
      (e) =>
        (e.evidence as { assignment: { assigneeId: string; stageId: string } })
          .assignment,
    );
  return (
    <div className="flow">
      {stageNames.map((title, i) => {
        const stage = selected
          .filter((a) =>
            a.stageId.startsWith(["normalize", "dispatch", "audit"][i]),
          )
          .at(-1);
        const agent = stage?.assigneeId;
        const result = events.find((e) => e.receipt?.agent === agent);
        const status =
          result?.type === "Verified"
            ? "verified"
            : result
              ? "rejected"
              : agent
                ? "working"
                : "";
        return (
          <div className={"step " + status} key={title}>
            <span className="dot">
              {status === "verified"
                ? "✓"
                : status === "rejected"
                  ? "×"
                  : i + 1}
            </span>
            <div>
              <small>{title}</small>
              <b>{agent ?? "Awaiting match"}</b>
            </div>
          </div>
        );
      })}
    </div>
  );
}
function Activity({ event }: { event: Event }) {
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
          {receipt && (
            <span className={receipt.delta > 0 ? "green" : "redText"}>
              {receipt.before} → {receipt.after}
            </span>
          )}
        </div>
        <div className="reason">{event.summary}</div>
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
        <pre>
          {JSON.stringify({ evidence: event.evidence, receipt }, null, 2)}
        </pre>
      </div>
    </details>
  );
}
function Directory({ agents }: { agents: Snapshot["agents"] }) {
  return (
    <section className="directory">
      <div className="sectionHead">
        <h2>Agent directory</h2>
        <small>Capability trust · quarantine below 40</small>
      </div>
      <div className="agents">
        {agents.map((a) => (
          <details key={a.id} className="agent">
            <summary>
              <span className="avatar">{a.id.slice(0, 2).toUpperCase()}</span>
              <div>
                <b>{a.id}</b>
                <small>{a.owner}</small>
              </div>
              <div className="score">
                <b
                  className={
                    a.score < 40 ? "redText" : a.score > 50 ? "green" : ""
                  }
                >
                  {a.score}
                </b>
                <small>{a.status}</small>
              </div>
            </summary>
            <div className="scope">
              {a.capability} · {a.scope}
              <small>Ed25519 fingerprint</small>
              <code>{a.fingerprint}</code>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
function App() {
  const [info, setInfo] = useState<NetworkInfo>();
  const [run, setRun] = useState<Snapshot>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const token = useRef("");
  const active = run?.status === "running";
  const id = run?.id;
  useEffect(() => {
    request<NetworkInfo>("network")
      .then(setInfo)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (!active || !id) return;
    let cancelled = false;
    let timer: number;
    async function poll() {
      try {
        const result = await request<Snapshot>("runs/" + id);
        if (cancelled) return;
        setRun((current) =>
          current?.status === "running" && current.id === id ? result : current,
        );
        setError("");
      } catch (e) {
        if (!cancelled) setError(String(e));
      }
      if (!cancelled) timer = window.setTimeout(poll, 350);
    }
    timer = window.setTimeout(poll, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [active, id]);
  async function start(scenario: Scenario) {
    if (active || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<{ run: Snapshot; token: string }>("runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario }),
      });
      token.current = result.token;
      setRun(result.run);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function stop() {
    if (!active || busy) return;
    setBusy(true);
    try {
      setRun(
        await request<Snapshot>("runs/" + id + "/stop", {
          method: "POST",
          headers: { Authorization: "Bearer " + token.current },
        }),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  if (!info)
    return <main role="status">{error || "Connecting to PactMesh…"}</main>;
  const status = run?.status ?? "ready";
  return (
    <>
      <header>
        <div className="container bar">
          <div className="brand">
            <span className="logo">
              <i />
              <i />
              <i />
            </span>
            PactMesh
          </div>
          <div className="runtime">
            <span />
            Deterministic tools
          </div>
          <a href="#directory">Agent directory ↓</a>
        </div>
      </header>
      <main className="container">
        <div className="title">
          <div>
            <div className="eyebrow">Relief logistics · Simulation</div>
            <h1>Operation Last Mile</h1>
          </div>
          <div className="controls">
            <button
              disabled={busy || active}
              className="primary"
              onClick={() => start("teamwork")}
            >
              ▶ Run mission
            </button>
            <button disabled={busy || !active} className="stop" onClick={stop}>
              ■ Stop
            </button>
            <button
              disabled={busy || active || !run}
              onClick={() => {
                setRun(undefined);
                setError("");
                token.current = "";
              }}
            >
              Reset
            </button>
            <button
              disabled={!run || active}
              onClick={() => run && download(run)}
            >
              Export evidence ↓
            </button>
          </div>
        </div>
        {error && (
          <p role="alert" className="redText">
            {error}
          </p>
        )}
        <div className="grid">
          <Dispatch fixture={info.fixture} run={run} />
          <section className="monitor">
            <div className="sectionHead">
              <h2>Mission activity</h2>
              <span className={"badge " + status} role="status">
                {status}
              </span>
            </div>
            <Handoffs events={run?.events ?? []} />
            <div className="feed">
              {run ? (
                <>
                  <div className="scenario">
                    {run.scenario === "teamwork"
                      ? "Teamwork"
                      : labels[run.scenario]}{" "}
                    · {run.receipts.length} receipts
                  </div>
                  {[...run.events].reverse().map((event, i) => (
                    <Activity
                      key={run.id + "-" + (run.events.length - i)}
                      event={event}
                    />
                  ))}
                </>
              ) : (
                <>
                  <h3>Shelter reports</h3>
                  {info.fixture.reports.map((r) => (
                    <div key={r.id} className="report">
                      <code>{r.source}</code> {r.message}
                    </div>
                  ))}
                  <p>
                    Agents select partners by capability, permission and trust.
                    Expand activity entries to inspect decisions and signed
                    results.
                  </p>
                </>
              )}
            </div>
          </section>
        </div>
        <section className="lab">
          <div>
            <h2>Attack lab</h2>
            <small>Each run starts at 50 trust</small>
          </div>
          {(["impersonation", "fake-reviews", "bad-work"] as const).map((s) => (
            <button
              title={explain[s]}
              className={run?.scenario === s ? "selected" : ""}
              disabled={busy || active}
              key={s}
              onClick={() => start(s)}
            >
              {labels[s]} <span>↗</span>
            </button>
          ))}
        </section>
        <div id="directory">
          <Directory agents={run?.agents ?? info.agents} />
        </div>
        <footer>
          Synthetic data · Planned allocations only · Ed25519 signatures ·
          In-memory run history
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
