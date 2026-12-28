import { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import type { Snapshot } from "../server/engine";
import type { Scenario } from "../server/network";
import type { Changes } from "../server/changes";
import {
  Search,
  CircleHelp,
  X,
  Play,
  Square,
  RotateCcw,
  Download,
  MapPinned,
  Network,
  ShieldCheck,
  ScrollText,
} from "lucide-react";
import { Mission, Directory, Lab } from "./Workspace";
import { Evidence } from "./Trace";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "./styles.css";

type NetworkInfo = Pick<Snapshot, "agents" | "fixture">;
const pages = [
  ["mission", "Missions", MapPinned],
  ["network", "Network", Network],
  ["lab", "Attack lab", ShieldCheck],
  ["evidence", "Evidence", ScrollText],
] as const;
function locationState() {
  const [key, agent] = location.hash.slice(1).split("/");
  return { page: pages.find((p) => p[0] === key)?.[0] ?? "mission", agent };
}
function Intro() {
  const [visible, setVisible] = useState(
    () =>
      !sessionStorage.getItem("intro") &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    if (!visible) return;
    sessionStorage.setItem("intro", "1");
    const timer = setTimeout(() => setVisible(false), 1250);
    return () => clearTimeout(timer);
  }, [visible]);
  return visible ? (
    <button
      className="intro"
      onClick={() => setVisible(false)}
      aria-label="Skip intro"
    >
      <svg
        viewBox="0 0 64 64"
        fill="none"
        strokeWidth="6"
        strokeLinecap="round"
      >
        <path d="M32 32L16 32a11 11 0 1 1 11-11v6" stroke="#2454d4" />
        <path d="M32 32L40 18a11 11 0 1 1 4 15l-5-3" stroke="#039281" />
        <path d="M32 32L40 46a11 11 0 1 1-15-4l5-3" stroke="#ef6943" />
      </svg>
      <strong>PactMesh</strong>
    </button>
  ) : null;
}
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

function SearchBox({
  agents,
  run,
}: {
  agents: NetworkInfo["agents"];
  run?: Snapshot;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const results = [
    ...agents.map((a) => ({
      title: a.id,
      detail: a.owner,
      link: "#network/" + a.id,
      terms: [a.scope, a.capability, a.fingerprint, a.status].join(" "),
    })),
    ...(run?.events ?? [])
      .map((e, i) => ({
        title: e.agent + " · " + e.type,
        detail: e.summary,
        link: "#evidence/" + i,
        terms: [e.receipt?.id, e.receipt?.taskId].join(" "),
      }))
      .reverse(),
  ].filter((r) =>
    [r.title, r.detail, r.terms].join(" ").toLowerCase().includes(term),
  );
  return (
    <div
      className="search global"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setQuery("");
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setQuery("");
      }}
    >
      <Search />
      <input
        aria-label="Search agents and activity"
        placeholder="Search agents and activity"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && term && results[0]) {
            location.hash = results[0].link;
            setQuery("");
          }
        }}
      />
      {term && (
        <div className="results">
          {results.length ? (
            results.map((r) => (
              <a href={r.link} key={r.link} onClick={() => setQuery("")}>
                <b>{r.title}</b>
                <small>{r.detail}</small>
              </a>
            ))
          ) : (
            <p>No matches</p>
          )}
        </div>
      )}
    </div>
  );
}
function App() {
  const guide = useRef<HTMLDialogElement>(null);
  const [route, setRoute] = useState(locationState);
  useEffect(() => {
    const sync = () => {
      setRoute(locationState());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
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
  async function start(scenario: Scenario, changes?: Changes) {
    if (active || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await request<{ run: Snapshot; token: string }>("runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario, changes }),
      });
      token.current = result.token;
      setRun(result.run);
      window.scrollTo(0, 0);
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
  const { page, agent } = route;
  const status = run?.status ?? "ready";
  const agents = run?.agents ?? info.agents;
  const select = (id: string) => {
    location.hash = "network/" + id;
  };
  const disabled = busy || active;
  return (
    <>
      <Intro />
      <aside>
        <a className="brand" href="#mission">
          <img src="/mark.svg" alt="" />
          PactMesh
        </a>
        <button
          className="primary launch"
          disabled={disabled}
          onClick={() => {
            location.hash = "mission";
            start("teamwork");
          }}
        >
          <Play fill="currentColor" />
          Run mission
        </button>
        <nav>
          {pages.map(([id, title, Icon]) => (
            <a
              key={id}
              href={"#" + id}
              aria-current={page === id ? "page" : undefined}
            >
              <Icon />
              {title}
            </a>
          ))}
        </nav>
        <div className="runtime">
          <span />
          Deterministic tools
        </div>
      </aside>
      <main>
        <div className="topline">
          <SearchBox agents={agents} run={run} />
          <button
            aria-label="How PactMesh works"
            onClick={() => guide.current?.showModal()}
          >
            <CircleHelp />
          </button>
        </div>
        <header>
          <div>
            <small>
              {page === "mission"
                ? "Relief logistics simulation"
                : "Operation Last Mile"}
            </small>
            <div className="bar">
              <h1>
                {page === "mission"
                  ? "Operation Last Mile"
                  : pages.find((p) => p[0] === page)?.[1]}
              </h1>
              <span className={"pill " + status} role="status">
                {status}
              </span>
            </div>
          </div>
          <div className="controls">
            <button className="stop" disabled={busy || !active} onClick={stop}>
              <Square fill="currentColor" />
              Stop
            </button>
            <button
              disabled={disabled || !run}
              onClick={() => {
                setRun(undefined);
                setError("");
                token.current = "";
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
        </header>
        {error && (
          <p role="alert" className="redText">
            {error}
          </p>
        )}
        {page === "mission" && (
          <Mission
            key={run?.id}
            agents={agents}
            fixture={info.fixture}
            run={run}
            start={start}
            select={select}
            disabled={disabled}
          />
        )}
        {page === "network" && (
          <Directory
            agents={agents}
            events={run?.events ?? []}
            select={select}
            id={agent}
          />
        )}
        {page === "lab" && (
          <Lab
            fixture={info.fixture}
            run={run}
            start={start}
            disabled={disabled}
          />
        )}
        {page === "evidence" && (
          <Evidence
            key={run?.id + "-" + agent}
            run={run}
            initial={agent ? Number(agent) : undefined}
          />
        )}
        <dialog ref={guide} aria-labelledby="guide-title">
          <div className="bar">
            <h2 id="guide-title">How PactMesh works</h2>
            <button aria-label="Close" onClick={() => guide.current?.close()}>
              <X />
            </button>
          </div>
          <p>
            Run a mission or choose an attack. Select an agent to inspect its
            capabilities, permissions and ranking. Use What if? to compare two
            verified dispatches.
          </p>
          <p>
            Agents sign results with Ed25519. The supervisor checks identity and
            work. Verified contributions earn 5 points. Invalid work costs 15
            and authenticated abuse costs 10. Scores below 40 trigger
            quarantine.
          </p>
          <p>
            Stop cancels remaining work. Evidence lets you replay events and
            export the full trace as JSON.
          </p>
        </dialog>
        <footer>
          Planned allocations only · Ed25519 signatures · Temporary run history
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
