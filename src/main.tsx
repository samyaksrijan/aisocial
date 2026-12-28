import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import type { Snapshot } from "../server/engine";
import type { Event, Scenario } from "../server/network";
import type { Fixture } from "../server/mission";
import {
  Activity as Pulse,
  ArrowRight,
  Search,
  Menu,
  CircleHelp,
  FileCheck2,
  ChevronRight,
  FlaskConical,
  Boxes,
  ListFilter,
  Check,
  ChevronDown,
  ClipboardList,
  Download,
  Fingerprint,
  Layers,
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
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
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
        <h2>Dispatch plan</h2>
        <div className="legend">
          <span className="line" /> {plan ? "Planned" : "Open"}{" "}
          <span className="line red" /> Blocked
        </div>
      </div>
      <div className="dispatchBody">
        <div className="mapWrap">
          <MapView fixture={fixture} plan={plan} />
        </div>
        <div className="allocation">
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
            <div className="route heading">
              <span>Shelter</span>
              <span>{plan ? "Route" : "Report"}</span>
              <span>{plan ? "Time" : "Demand"}</span>
              <span>Planned</span>
            </div>
            {fixture.reports.map((r) => {
              const route = plan?.routes.find((item) => item.id === r.id);
              return (
                <div className="route" key={r.id}>
                  <div>
                    <b>{shelterNames[r.id]}</b>
                    <small>
                      Priority {r.message.match(/Priority (\d+)/)?.[1]}
                    </small>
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
        </div>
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
              <span className="stepText">
                <b>{title}</b>
                <small>
                  {agent
                    ? agent + " · " + score + " trust"
                    : stopped
                      ? "Unassigned"
                      : "Awaiting match"}
                </small>
              </span>
              <ChevronRight className="stepArrow" />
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
function Activity({ event, open }: { event: Event; open?: boolean }) {
  const receipt = event.receipt;
  const evidence = event.evidence as {
    checks?: { signerValid: boolean; principalValid: boolean };
    before?: number;
    after?: number;
    candidates?: { id: string; reason: string; score: number }[];
    target?: string;
  };
  return (
    <details open={open} className={"event " + event.type}>
      <summary>
        <div className="row">
          <b>{event.agent}</b>
          <small>{event.type}</small>
          <time dateTime={event.time}>
            {new Date(event.time).toLocaleTimeString("en-GB")}
          </time>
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
type View = "mission" | "directory" | "activity" | "lab";
const navigation = [
  { id: "mission", title: "Mission control", icon: Layers },
  { id: "directory", title: "Agent directory", icon: Network },
  { id: "activity", title: "Activity log", icon: Pulse },
  { id: "lab", title: "Attack lab", icon: FlaskConical },
] as const;
const attacks = ["impersonation", "fake-reviews", "bad-work"] as const;
const capabilityLabel = {
  normalize_demand: "Normalize demand",
  plan_dispatch: "Plan dispatch",
  verify_dispatch: "Verify dispatch",
  review: "Submit claims",
};

function Directory({
  agents,
  selected,
}: {
  agents: Agent[];
  selected?: string;
}) {
  return (
    <section className="directory">
      <div className="sectionHead">
        <h2>Registered agents</h2>
        <small>Quarantine below 40 trust</small>
      </div>
      <div className="agentRow heading">
        <span>Agent</span>
        <span>Capability</span>
        <span>Trust</span>
        <span>Status</span>
      </div>
      {agents.map((a) => (
        <details className="agent" key={a.id} open={selected === a.id}>
          <summary className="agentRow">
            <span className="agentName">
              <span className="avatar">{a.id.slice(0, 2).toUpperCase()}</span>
              <span>
                <b>{a.id}</b>
                <small>{a.owner}</small>
              </span>
            </span>
            <span className="capability">{capabilityLabel[a.capability]}</span>
            <span className="score">
              <b
                className={
                  a.score < 40 ? "redText" : a.score > 50 ? "green" : ""
                }
              >
                {a.score}
              </b>
              <meter
                aria-label={a.id + " capability trust"}
                min={0}
                max={100}
                value={a.score}
                low={40}
                optimum={100}
              />
            </span>
            <span className="agentStatus">
              {a.status}
              <ChevronDown className="expand" />
            </span>
          </summary>
          <div className="scope">
            {a.capability} · {a.scope}
            <small>Ed25519 fingerprint</small>
            <code>{a.fingerprint}</code>
          </div>
        </details>
      ))}
    </section>
  );
}

function Timeline({
  run,
  fixture,
  selected,
}: {
  run?: Snapshot;
  fixture: Fixture;
  selected?: number;
}) {
  const [filter, setFilter] = useState("All");
  const events =
    run?.events.map((event, index) => ({ event, index })).reverse() ?? [];
  const filtered = events.filter(
    ({ event }) =>
      filter === "All" ||
      (filter === "Receipts" ? event.receipt : event.type === filter),
  );
  return (
    <section className="feed">
      <div className="sectionHead">
        <h2>{run ? "Execution timeline" : "Shelter reports"}</h2>
        {run ? (
          <label className="filter">
            <ListFilter />
            <select
              aria-label="Filter events"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              {["All", "Discovery", "Receipts", "Rejected"].map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        ) : (
          <small>Source messages</small>
        )}
      </div>
      {run ? (
        filtered.length ? (
          filtered.map(({ event, index }) => (
            <Activity key={index} event={event} open={selected === index} />
          ))
        ) : (
          <p>No matching events.</p>
        )
      ) : (
        fixture.reports.map((r) => (
          <div key={r.id} className="report">
            <ClipboardList />
            <code>{r.source}</code>
            <span>{r.message}</span>
          </div>
        ))
      )}
    </section>
  );
}

function SearchBox({
  agents,
  run,
  choose,
}: {
  agents: Agent[];
  run?: Snapshot;
  choose: (view: View, selection?: string | number) => void;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const matches = (value: string) => value.toLowerCase().includes(term);
  const results = [
    ...navigation
      .filter((item) => matches(item.title))
      .map((item) => ({
        label: item.title,
        info: "Workspace",
        icon: item.icon,
        view: item.id,
        selection: undefined,
      })),
    ...agents
      .filter((a) =>
        matches(
          [
            a.id,
            a.owner,
            capabilityLabel[a.capability],
            a.scope,
            a.fingerprint,
          ].join(" "),
        ),
      )
      .map((a) => ({
        label: a.id,
        info: a.owner,
        icon: Network,
        view: "directory" as const,
        selection: a.id,
      })),
    ...(run?.events ?? [])
      .map((event, index) => ({ event, index }))
      .reverse()
      .filter(({ event }) =>
        matches(
          [event.summary, event.agent, event.type, event.receipt?.id].join(" "),
        ),
      )
      .map(({ event, index }) => ({
        label: event.agent + " · " + event.type,
        info: event.summary,
        icon: FileCheck2,
        view: "activity" as const,
        selection: index,
      })),
  ];
  const clear = () => setQuery("");
  function openResult(result: (typeof results)[number]) {
    choose(result.view, result.selection);
    clear();
  }
  return (
    <div
      className="search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) clear();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") clear();
      }}
    >
      <Search />
      <input
        aria-label="Search agents and activity"
        placeholder="Search agents and activity"
        value={query}
        onKeyDown={(event) => {
          if (event.key === "Enter" && term && results.length) {
            event.preventDefault();
            openResult(results[0]);
          }
        }}
        onChange={(e) => setQuery(e.target.value)}
      />
      {query && (
        <button aria-label="Clear search" onClick={clear}>
          <X />
        </button>
      )}
      {term && (
        <div className="results">
          {results.length ? (
            results.map((r, index) => (
              <button key={index} onClick={() => openResult(r)}>
                <r.icon />
                <span>
                  <b>{r.label}</b>
                  <small>{r.info}</small>
                </span>
              </button>
            ))
          ) : (
            <p>No matches for “{query}”</p>
          )}
        </div>
      )}
    </div>
  );
}
function App() {
  const [info, setInfo] = useState<NetworkInfo>();
  const [run, setRun] = useState<Snapshot>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("mission");
  const [selection, setSelection] = useState<string | number>();
  const [menu, setMenu] = useState(false);
  const guide = useRef<HTMLDialogElement>(null);
  const workspace = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selection === undefined) return;
    const match =
      workspace.current?.querySelector<HTMLDetailsElement>("details[open]");
    match?.scrollIntoView({ block: "center" });
    match?.querySelector("summary")?.focus({ preventScroll: true });
  }, [selection, view]);
  function choose(next: View, item?: string | number) {
    setView(next);
    setSelection(item);
    setMenu(false);
    workspace.current?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }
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
      choose("mission");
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
  const agents = run?.agents ?? info.agents;
  const title =
    view === "mission"
      ? "Operation Last Mile"
      : navigation.find((item) => item.id === view)?.title;
  const attackEvents =
    run?.events.filter((e) =>
      ["Rejected", "Protection", "Quarantine"].includes(e.type),
    ) ?? [];
  return (
    <>
      <header>
        <button
          className="menuButton"
          aria-label="Navigation menu"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          <Menu />
        </button>
        <div className="brand">
          <span className="logo">
            <i />
            <i />
            <i />
          </span>
          PactMesh
        </div>
        <SearchBox agents={agents} run={run} choose={choose} />
        <button
          className="mobileRun"
          disabled={busy || active}
          onClick={() => start("teamwork")}
        >
          <Play fill="currentColor" /> Run mission
        </button>
        <div className="runtime">
          <span />
          Deterministic tools
        </div>
        <button
          className="help"
          aria-label="How PactMesh works"
          title="How PactMesh works"
          onClick={() => guide.current?.showModal()}
        >
          <CircleHelp />
        </button>
      </header>
      <dialog ref={guide} aria-labelledby="guide-title">
        <div className="dialogBody">
          <div className="sectionHead">
            <h2 id="guide-title">How PactMesh works</h2>
            <button aria-label="Close" onClick={() => guide.current?.close()}>
              <X />
            </button>
          </div>
          <p>
            Run a fictional relief mission or choose an attack. Each run starts
            with 50 trust per agent. Select a stage to inspect its candidates
            and permissions.
          </p>
          <p>
            Agents sign results with Ed25519. The supervisor checks the
            signature and the work. Verified contributions earn 5 points.
            Invalid work costs 15 and authenticated abuse costs 10. Scores below
            40 trigger quarantine.
          </p>
          <p>
            Stop cancels remaining work. Expand activity entries to inspect
            assignments and receipts, or export the full run as JSON.
          </p>
        </div>
      </dialog>
      {menu && (
        <button
          className="backdrop"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "visible" : ""}>
        <button
          className="primary"
          disabled={busy || active}
          onClick={() => start("teamwork")}
        >
          <Play fill="currentColor" />
          Run mission
        </button>
        <nav aria-label="Workspace">
          {navigation.map(({ id, icon: Icon, title }) => (
            <button
              key={id}
              aria-current={id === view ? "page" : undefined}
              onClick={() => choose(id)}
            >
              <Icon />
              {title}
            </button>
          ))}
        </nav>
        <div className="quick">
          <h3>Simulate an attack</h3>
          {attacks.map((s) => {
            const Icon = attackIcons[s];
            return (
              <button
                key={s}
                disabled={busy || active}
                className={run?.scenario === s ? "selected" : ""}
                onClick={() => start(s)}
              >
                <Icon />
                {labels[s]}
              </button>
            );
          })}
        </div>
        <div className="sidebarNote">
          <Boxes />
          <span>Fictional logistics simulation</span>
        </div>
      </aside>
      <main ref={workspace}>
        <div className="title">
          <div className="headingLine">
            <h1>{title}</h1>
            {(view === "mission" || run) && (
              <span className={"badge " + status} role="status">
                {status}
              </span>
            )}
          </div>
          <div className="controls">
            <button disabled={busy || !active} className="stop" onClick={stop}>
              <Square fill="currentColor" />
              Stop
            </button>
            <button
              disabled={busy || active || !run}
              onClick={() => {
                setRun(undefined);
                setError("");
                token.current = "";
                choose("mission");
              }}
            >
              <RotateCcw />
              Reset
            </button>
            <button
              disabled={!run || active}
              onClick={() => run && download(run)}
            >
              <Download />
              Export evidence
            </button>
          </div>
        </div>
        {error && (
          <p role="alert" className="redText">
            {error}
          </p>
        )}
        {view === "mission" && (
          <>
            {attackEvents.length > 0 && (
              <section className="attackResults">
                <div className="sectionHead">
                  <h2>
                    <ShieldX />
                    {run && labels[run.scenario]}
                  </h2>
                  <small>{run?.receipts.length} receipts</small>
                </div>
                {attackEvents.map((event, index) => (
                  <Activity event={event} key={index} />
                ))}
              </section>
            )}
            <section className="network">
              <div className="sectionHead">
                <h2>Agent handoffs</h2>
                <button onClick={() => choose("directory")}>
                  View agents
                  <ArrowRight />
                </button>
              </div>
              <Handoffs events={run?.events ?? []} agents={agents} />
            </section>
            <Dispatch fixture={info.fixture} run={run} />
          </>
        )}
        {view === "directory" && (
          <Directory
            key={String(selection)}
            agents={agents}
            selected={typeof selection === "string" ? selection : undefined}
          />
        )}
        {view === "lab" && (
          <section className="lab">
            <p>Each attack starts a fresh mission with 50 trust per agent.</p>
            {attacks.map((s) => {
              const Icon = attackIcons[s];
              return (
                <button
                  key={s}
                  disabled={busy || active}
                  onClick={() => start(s)}
                >
                  <Icon />
                  <span>
                    <b>{labels[s]}</b>
                    <small>{explain[s]}</small>
                  </span>
                  <ArrowRight />
                </button>
              );
            })}
          </section>
        )}
        {(view === "mission" || view === "activity") && (
          <Timeline
            key={run?.id + ":" + selection}
            fixture={info.fixture}
            run={run}
            selected={typeof selection === "number" ? selection : undefined}
          />
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
