import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import type { Snapshot } from "../server/engine";
import type { Event, Scenario } from "../server/network";
import type { Fixture } from "../server/mission";
import {
  Activity as Pulse,
  ArrowUpRight,
  Check,
  ChevronDown,
  ClipboardList,
  Download,
  Fingerprint,
  Layers,
  MapPinned,
  Network,
  Play,
  RotateCcw,
  Route,
  ShieldCheck,
  ShieldX,
  Square,
  Users,
  X,
} from "lucide-react";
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
  impersonation: "Mimic signs a plan as Wayfinder.",
  "fake-reviews": "Two accounts try to inflate trust.",
  "bad-work": "Slip signs a route through a closure.",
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
        <h2>
          <MapPinned />
          Dispatch map
        </h2>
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
        {fixture.reports.map((r) => {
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
const icons = [ClipboardList, Route, ShieldCheck];
const attackIcons = {
  impersonation: Fingerprint,
  "fake-reviews": Users,
  "bad-work": ShieldX,
};
type Agent = Snapshot["agents"][number];
function Handoffs({ events, agents }: { events: Event[]; agents: Agent[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState(0);
  const steps = ["normalize", "dispatch", "audit"];
  const discovery = events.filter((e) => e.type === "Discovery");
  const stageEvents = discovery.filter((e) =>
    (
      e.evidence as { assignment: { stageId: string } }
    ).assignment.stageId.startsWith(steps[selection]),
  );
  const chosen = stageEvents.at(-1)?.evidence as
    | {
        assignment: { assigneeId: string };
        candidates: { id: string; reason: string; score: number }[];
      }
    | undefined;
  const matches = agents.filter(
    (a) =>
      a.capability ===
      ["normalize_demand", "plan_dispatch", "verify_dispatch"][selection],
  );

  const selected = discovery.map(
    (e) =>
      (e.evidence as { assignment: { assigneeId: string; stageId: string } })
        .assignment,
  );
  return (
    <>
      <div className="flow" aria-label="Agent network">
        {stageNames.map((title, i) => {
          const stage = selected
            .filter((a) =>
              a.stageId.startsWith(["normalize", "dispatch", "audit"][i]),
            )
            .at(-1);
          const agent = stage?.assigneeId;
          const score = agents.find((a) => a.id === agent)?.score;
          const Icon = icons[i];
          const result =
            stage &&
            events.find(
              (e) =>
                e.receipt?.stageId === stage.stageId &&
                e.receipt.agent === agent,
            );
          const stopped = events.some(
            (e) => e.type === "Stopped" || e.type === "Failure",
          );
          const status =
            result?.type === "Verified"
              ? "verified"
              : result
                ? "rejected"
                : agent && !stopped
                  ? "working"
                  : "";
          return (
            <button
              className={"step " + status}
              key={title}
              onClick={() => {
                setSelection(i);
                dialog.current?.showModal();
              }}
            >
              <span className="dot">
                <Icon />
                {status === "verified" && <Check className="result" />}
                {status === "rejected" && <X className="result" />}
              </span>
              <small>{title}</small>
              <b>{agent ?? (stopped ? "Unassigned" : "Awaiting match")}</b>
              {agent && <small className="trust">{score} trust</small>}
            </button>
          );
        })}
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="stage-title"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="dialogBody">
          <div className="sectionHead">
            <h2 id="stage-title">{stageNames[selection]}</h2>
            <button aria-label="Close" onClick={() => dialog.current?.close()}>
              <X />
            </button>
          </div>
          <p>
            {chosen
              ? "Selected " +
                chosen.assignment.assigneeId +
                " · Ranked by eligibility, trust, then descending ID"
              : "Registered agents for this capability"}
          </p>
          {matches.map((a) => (
            <div className="profile" key={a.id}>
              <div className="row">
                <b>{a.id}</b>
                <small>{a.owner}</small>
                <span>{a.score} trust</span>
              </div>
              <small>
                {a.scope} ·{" "}
                {chosen?.candidates.find((c) => c.id === a.id)?.reason ??
                  a.status}
              </small>
              <code>{a.fingerprint}</code>
            </div>
          ))}
          {stageEvents.map((e) => (
            <Activity event={e} key={e.time + e.summary} />
          ))}
        </div>
      </dialog>
    </>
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
        <h2>
          <Network />
          Agent directory
        </h2>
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
            <meter
              aria-label={a.id + " capability trust"}
              min={0}
              max={100}
              value={a.score}
              low={40}
              optimum={100}
            />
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
      if (scenario !== "teamwork")
        document.getElementById("mission")?.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
        });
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
          <nav>
            <a href="#mission">
              <Layers />
              Mission control
            </a>
            <a href="#lab">
              <ShieldCheck />
              Attack lab
            </a>
            <a href="#directory">
              <Network />
              Agent directory
            </a>
          </nav>
          <div className="runtime">
            <span />
            Deterministic tools
          </div>
        </div>
      </header>
      <main className="container" id="mission">
        <div className="title">
          <div>
            <h1>Operation Last Mile</h1>
            <p>
              Relief logistics simulation · {info.fixture.reports.length}{" "}
              shelters · {info.fixture.roads.filter((r) => !r.open).length}{" "}
              blocked road
              {info.fixture.roads.filter((r) => !r.open).length === 1
                ? ""
                : "s"}
            </p>
          </div>
          <div className="controls">
            <button
              disabled={busy || active}
              className="primary"
              onClick={() => start("teamwork")}
            >
              <Play fill="currentColor" /> Run mission
            </button>
            <button disabled={busy || !active} className="stop" onClick={stop}>
              <Square fill="currentColor" /> Stop
            </button>
            <button
              disabled={busy || active || !run}
              onClick={() => {
                setRun(undefined);
                setError("");
                token.current = "";
              }}
            >
              <RotateCcw /> Reset
            </button>
            <button
              disabled={!run || active}
              onClick={() => run && download(run)}
            >
              <Download /> Export evidence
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
              <h2>
                <Pulse />
                Mission activity
              </h2>
              <span className={"badge " + status} role="status">
                {status}
              </span>
            </div>
            <Handoffs
              events={run?.events ?? []}
              agents={run?.agents ?? info.agents}
            />
            <div className="feed" key={run?.id}>
              {run ? (
                <>
                  <div className="scenario">
                    {run.scenario === "teamwork"
                      ? "Teamwork"
                      : labels[run.scenario]}{" "}
                    · {run.receipts.length} receipts
                  </div>
                  {run.events.some((e) => e.type === "Rejected") && (
                    <div className="attackResults">
                      {run.events
                        .filter(
                          (e) =>
                            e.type === "Rejected" ||
                            e.type === "Protection" ||
                            e.type === "Quarantine",
                        )
                        .map((event, index) => (
                          <Activity key={index} event={event} />
                        ))}
                    </div>
                  )}
                  <h3>Execution timeline</h3>
                  {run.events
                    .map((event, index) => ({ event, index }))
                    .reverse()
                    .map(({ event, index }) => (
                      <Activity key={index} event={event} />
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
                    Select a stage to inspect its candidates. Run the mission to
                    see signed handoffs and trust changes here.
                  </p>
                </>
              )}
            </div>
          </section>
        </div>
        <section className="lab" id="lab">
          <div className="sectionHead">
            <h2>
              <ShieldCheck />
              Attack lab
            </h2>
            <small>Each simulation starts with fresh scores of 50</small>
          </div>
          <div className="attackCards">
            {(["impersonation", "fake-reviews", "bad-work"] as const).map(
              (s) => {
                const Icon = attackIcons[s];
                const rejected =
                  run?.scenario === s
                    ? run.events.filter(
                        (e) => e.type === "Rejected" && e.receipt,
                      )
                    : [];
                return (
                  <button
                    className={run?.scenario === s ? "selected" : ""}
                    disabled={busy || active}
                    key={s}
                    onClick={() => start(s)}
                  >
                    <span className="attackIcon">
                      <Icon />
                    </span>
                    <span>
                      <b>{labels[s]}</b>
                      <small>{explain[s]}</small>
                      {rejected.length > 0 && (
                        <small className="outcome">
                          {rejected
                            .map(
                              (e) =>
                                e.agent +
                                " " +
                                e.receipt?.before +
                                " → " +
                                e.receipt?.after,
                            )
                            .join(" · ")}
                        </small>
                      )}
                    </span>
                    <ArrowUpRight />
                  </button>
                );
              },
            )}
          </div>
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
