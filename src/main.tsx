import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  FlaskConical,
  Network,
  Map,
  Download,
  Square,
  RotateCcw,
  ArrowRight,
} from "lucide-react";
import type { Snapshot } from "../server/engine";
import { Opening, Mark } from "./Mark";
import { Mission } from "./Mission";
import { NetworkView } from "./Network";
import { Lab } from "./Lab";
import { Evidence } from "./Evidence";
import { cases, labels, type Start, type Info } from "./trace";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "./styles.css";

const nav = [
  { id: "missions", name: "Missions", icon: Map },
  { id: "network", name: "Network", icon: Network },
  { id: "lab", name: "Attack lab", icon: FlaskConical },
  { id: "evidence", name: "Evidence", icon: Activity },
];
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
function App() {
  const [info, setInfo] = useState<Info>();
  const [run, setRun] = useState<Snapshot>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hash, setHash] = useState(location.hash);
  const [section, selection = ""] = hash.slice(1).split("/");
  const view = nav.some((item) => item.id === section) ? section : "missions";
  const workspace = useRef<HTMLElement>(null);
  useEffect(() => {
    const change = () => {
      setHash(location.hash);
      workspace.current?.scrollTo(0, 0);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const token = useRef("");
  const active = run?.status === "running";
  const id = run?.id;
  useEffect(() => {
    request<Info>("network")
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
  const start: Start = async (scenario, changes) => {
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
      location.hash = scenario === "teamwork" ? "missions" : "lab/" + scenario;
      workspace.current?.scrollTo(0, 0);
      window.scrollTo(0, 0);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  };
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
  const status = run?.status ?? "ready";
  return (
    <>
      <Opening />
      <header>
        <a className="brand" href="#missions">
          <Mark />
          PactMesh
        </a>
        <div className="runtime">
          <span />
          Deterministic tools
        </div>
        <div className="controls">
          <span className={"badge " + status} role="status">
            {status}
          </span>
          {active ? (
            <button className="stop" disabled={busy} onClick={stop}>
              <Square fill="currentColor" />
              Stop
            </button>
          ) : (
            run && (
              <>
                <button
                  aria-label="Reset"
                  title="Reset"
                  disabled={busy}
                  onClick={() => {
                    setRun(undefined);
                    setError("");
                    token.current = "";
                    location.hash = "missions";
                  }}
                >
                  <RotateCcw />
                </button>
                <button
                  aria-label="Export evidence"
                  title="Export evidence"
                  onClick={() => download(run)}
                >
                  <Download />
                  <span>Export evidence</span>
                </button>
              </>
            )
          )}
        </div>
      </header>
      <aside>
        <nav aria-label="Workspace">
          {nav.map(({ id, name, icon: Icon }) => (
            <a
              key={id}
              href={"#" + id}
              aria-current={id === view ? "page" : undefined}
            >
              <Icon />
              {name}
            </a>
          ))}
        </nav>
        <div className="quick">
          <h3>Attack cases</h3>
          {cases.map((s) => (
            <a
              href={"#lab/" + s}
              key={s}
              aria-current={
                view === "lab" && selection === s ? "page" : undefined
              }
            >
              {labels[s]}
              <ArrowRight />
            </a>
          ))}
        </div>
        <small className="sidebarNote">Synthetic data · Ed25519</small>
      </aside>
      <main ref={workspace}>
        <div className="workspace">
          {error && <p role="alert">{error}</p>}
          {!info && !error && <p role="status">Loading the network…</p>}
          {info && view === "missions" && (
            <Mission
              info={info}
              run={run}
              start={start}
              disabled={active || busy}
            />
          )}
          {info && view === "network" && (
            <NetworkView info={info} run={run} selection={selection} />
          )}
          {view === "lab" && (
            <Lab
              run={run}
              selection={selection}
              start={start}
              disabled={active || busy}
            />
          )}
          {view === "evidence" && (
            <Evidence run={run} selection={selection} key={run?.id} />
          )}
        </div>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
