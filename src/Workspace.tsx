import { useState } from "react";
import {
  ArrowRight,
  ClipboardList,
  Route,
  ShieldCheck,
  Search,
  ChevronRight,
  ShieldX,
  Fingerprint,
  Users,
  Check,
  MapPinned,
  SlidersHorizontal,
  GitCompare,
  Radio,
  Play,
} from "lucide-react";
import type { Snapshot } from "../server/engine";
import type { Fixture, Plan } from "../server/mission";
import type { Changes } from "../server/changes";
import type { Scenario, Event } from "../server/network";
import {
  Activity,
  artifact,
  discoveries,
  Profile,
  Rankings,
  type Agent,
} from "./Trace";
import { MapView } from "./Map";

const names: Record<string, string> = { N: "North", E: "East", S: "South" };
const stages = [
  ["normalize", "Normalize demand", ClipboardList],
  ["dispatch", "Plan dispatch", Route],
  ["audit", "Audit plan", ShieldCheck],
  ["impact", "Assess change", Radio],
] as const;

export function Flow({
  events,
  agents,
  select,
}: {
  events: Event[];
  agents: Agent[];
  select: (id: string) => void;
}) {
  const records = discoveries(events);
  const steps = stages.filter(
    ([id]) =>
      id !== "impact" || records.some((d) => d.assignment.stageId === id),
  );
  return (
    <div className="flow">
      {steps.map(([id, title, Icon]) => {
        const record = records
          .filter((d) => d.assignment.stageId.startsWith(id))
          .at(-1);
        const actor = record?.assignment.assigneeId;
        const agent = agents.find((a) => a.id === actor);
        const result =
          record &&
          events.find(
            (e) =>
              e.receipt?.stageId === record.assignment.stageId &&
              e.receipt?.agent === actor,
          );
        const status =
          result?.type === "Verified"
            ? "verified"
            : result?.type === "Rejected"
              ? "rejected"
              : actor &&
                  !events.some(
                    (e) => e.type === "Stopped" || e.type === "Failure",
                  )
                ? "working"
                : "";
        return (
          <button
            key={id}
            className={"step " + status}
            onClick={() =>
              select(
                actor ??
                  agents.find(
                    (a) =>
                      a.capability ===
                      {
                        normalize: "normalize_demand",
                        dispatch: "plan_dispatch",
                        audit: "verify_dispatch",
                        impact: "assess_impact",
                      }[id],
                  )!.id,
              )
            }
          >
            <span className="icon">
              <Icon />
            </span>
            <span>
              <b>{actor ?? title}</b>
              <small>
                {actor ? title + " · " + agent?.score : "View candidates"}
              </small>
            </span>
            {status === "verified" ? <Check /> : <ChevronRight />}
          </button>
        );
      })}
    </div>
  );
}

export function Mission({
  fixture,
  run,
  start,
  disabled,
  select,
  agents,
}: {
  fixture: Fixture;
  agents: Agent[];
  run?: Snapshot;
  start: (s: Scenario, c?: Changes) => void;
  disabled: boolean;
  select: (id: string) => void;
}) {
  const [focus, setFocus] = useState<string>();
  const [edit, setEdit] = useState(false);
  const [stock, setStock] = useState(fixture.stock);
  const [roads, setRoads] = useState<Record<string, boolean>>({});
  const events = run?.events ?? [];
  const active = run?.fixture ?? fixture;
  const plan = run?.plan ?? run?.baseline;
  const requested = fixture.reports.reduce(
    (sum, r) => sum + Number(r.message.match(/(\d+) kits/)?.[1]),
    0,
  );
  const selected = plan?.routes.find((r) => r.id === focus);
  const report = fixture.reports.find((r) => r.id === focus);
  const changed =
    stock !== fixture.stock ||
    fixture.roads.some(
      (r) =>
        roads[r.a + "-" + r.b] !== undefined &&
        roads[r.a + "-" + r.b] !== r.open,
    );
  const toggle = (id: string) => setFocus(id === focus ? undefined : id);
  const impact = artifact(events.find((e) => e.receipt?.agent === "Relay")) as
    | { stockDelta: number; changedRoads: string[]; interrupted: string[] }
    | undefined;
  return (
    <>
      <Flow events={events} agents={agents} select={select} />
      <div className="split missionGrid">
        <section className="atlas">
          <div className="bar">
            <h2>
              <MapPinned />
              Dispatch map
            </h2>
            <div className="legend">
              <span /> {plan ? "Planned" : "Open"} <span /> Blocked
            </div>
          </div>
          <MapView
            fixture={active}
            plan={plan}
            selected={focus}
            onSelect={toggle}
          />
          <div className="mapFooter">
            {report ? (
              <>
                <b>{report.source}</b> {report.message}{" "}
                {selected && (
                  <span>
                    {selected.path.length
                      ? selected.minutes +
                        " min via " +
                        selected.path.join(" → ")
                      : "No open route"}{" "}
                    · {selected.unmet} unmet
                  </span>
                )}
              </>
            ) : (
              <span>
                Select a shelter to inspect its source report and route.
              </span>
            )}
          </div>
        </section>
        <section className="allocation">
          <div className="bar">
            <h2>Allocation</h2>
            <button
              className="outline"
              onClick={() => setEdit(!edit)}
              aria-expanded={edit}
            >
              <SlidersHorizontal />
              What if?
            </button>
          </div>
          <div className="metrics">
            {["Stock", "Requested", "Planned", "Unmet"].map((t, i) => (
              <div key={t}>
                <small>{t}</small>
                <strong>
                  {
                    [
                      active.stock,
                      requested,
                      plan?.planned ?? "—",
                      plan?.unmet ?? "—",
                    ][i]
                  }
                </strong>
              </div>
            ))}
          </div>
          <div className="routeRow tableHead">
            <span>Shelter</span>
            <span>Route</span>
            <span>Minutes</span>
            <span>Kits</span>
          </div>
          {active.reports.map((r) => {
            const route = plan?.routes.find((p) => p.id === r.id);
            const base = run?.baseline?.routes.find((p) => p.id === r.id);
            const delta = base && route ? route.kits - base.kits : 0;
            return (
              <button
                key={r.id}
                className={"routeRow " + (focus === r.id ? "selected" : "")}
                onClick={() => toggle(r.id)}
              >
                <span>
                  <b>{names[r.id]}</b>
                  <small>
                    Priority {r.message.match(/Priority (\d+)/)?.[1]}
                  </small>
                </span>
                <span>
                  {route ? route.path.join(" → ") || "Closed" : r.source}
                </span>
                <span>{route?.minutes ?? "—"}</span>
                <b>
                  {route?.kits ?? "—"}
                  {delta !== 0 && (
                    <small className={delta > 0 ? "green" : "redText"}>
                      {delta > 0 ? "+" : ""}
                      {delta}
                    </small>
                  )}
                </b>
              </button>
            );
          })}
          {selected && (
            <div className="decision">
              <b>
                {names[selected.id]} · {selected.kits} of {selected.quantity}{" "}
                kits
              </b>
              <p>
                Stock{" "}
                {active.stock -
                  plan!.routes
                    .slice(0, plan!.routes.indexOf(selected))
                    .reduce((sum, r) => sum + r.kits, 0)}{" "}
                →{" "}
                {active.stock -
                  plan!.routes
                    .slice(0, plan!.routes.indexOf(selected) + 1)
                    .reduce((sum, r) => sum + r.kits, 0)}{" "}
                ·{" "}
                {selected.path.length
                  ? selected.unmet
                    ? "Stock exhausted"
                    : "Demand covered"
                  : "Unreachable"}
              </p>
            </div>
          )}
        </section>
      </div>
      {edit && (
        <section className="editor">
          <div className="bar">
            <h2>
              <GitCompare />
              Change conditions
            </h2>
            <button
              onClick={() => {
                setStock(fixture.stock);
                setRoads({});
              }}
            >
              Restore defaults
            </button>
          </div>
          <p>
            Agents verify the original plan first. Relay then checks the changes
            and requests a new dispatch.
          </p>
          <div className="bar inputs">
            <label>
              Stock{" "}
              <input
                type="number"
                min="0"
                max="200"
                value={stock}
                onChange={(e) => setStock(e.target.valueAsNumber || 0)}
              />
            </label>
            {fixture.roads.map((r) => {
              const id = r.a + "-" + r.b;
              return (
                <label key={id}>
                  <input
                    type="checkbox"
                    checked={roads[id] ?? r.open}
                    onChange={(e) =>
                      setRoads({ ...roads, [id]: e.target.checked })
                    }
                  />
                  {id} open
                </label>
              );
            })}
            <button
              className="primary"
              disabled={
                disabled ||
                !changed ||
                stock < 0 ||
                stock > 200 ||
                !Number.isInteger(stock)
              }
              onClick={() => {
                start("teamwork", { stock, roads });
                setEdit(false);
              }}
            >
              Compare plans <ArrowRight />
            </button>
          </div>
        </section>
      )}
      {run?.baseline && (
        <div className="comparison">
          <GitCompare />
          <div>
            <b>{run.plan ? "Verified comparison" : "Baseline approved"}</b>
            <p>
              {impact && (
                <>
                  Stock change {impact.stockDelta > 0 ? "+" : ""}
                  {impact.stockDelta} · Roads changed{" "}
                  {impact.changedRoads.join(", ") || "none"} · Interrupted{" "}
                  {impact.interrupted.map((id) => names[id]).join(", ") ||
                    "none"}
                </>
              )}
              {run.plan && (
                <>
                  {" "}
                  · Planned {run.baseline.planned} → {run.plan.planned} · Unmet{" "}
                  {run.baseline.unmet} → {run.plan.unmet}
                </>
              )}
            </p>
          </div>
        </div>
      )}
      <div className="bar timelineHeader">
        <h2>Mission activity</h2>
        <small>{run?.receipts.length ?? 0} receipts</small>
      </div>
      {events.length ? (
        [...events]
          .reverse()
          .map((e, i) => <Activity key={events.length - i} event={e} />)
      ) : (
        <div className="reports">
          {fixture.reports.map((r) => (
            <div key={r.id}>
              <code>{r.source}</code>
              {r.message}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

export function Directory({
  agents,
  events,
  id,
  select,
}: {
  agents: Agent[];
  events: Event[];
  id: string;
  select: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const visible = agents.filter((a) =>
    [a.id, a.owner, a.scope, a.capability, a.status]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const chosen = agents.find((a) => a.id === id) ?? agents[0];
  const matches = discoveries(events).filter(
    (d) => d.assignment.requiredCapability === chosen.capability,
  );
  return (
    <>
      <div className="networkGraph">
        {[
          "normalize_demand",
          "plan_dispatch",
          "verify_dispatch",
          "assess_impact",
          "review",
        ].map((cap, i) => {
          const Icon = [ClipboardList, Route, ShieldCheck, Radio, Users][i];
          return (
            <div key={cap}>
              <h3>
                <Icon />
                {["Demand", "Dispatch", "Audit", "Impact", "Reviews"][i]}
              </h3>
              {agents
                .filter((a) => a.capability === cap)
                .map((a) => (
                  <button
                    key={a.id}
                    className={
                      (a.id === chosen.id ? "selected " : "") +
                      (events.some((e) => e.receipt?.agent === a.id)
                        ? "worked"
                        : "")
                    }
                    onClick={() => select(a.id)}
                  >
                    {a.id}
                    <b>{a.score}</b>
                  </button>
                ))}
            </div>
          );
        })}
      </div>
      {discoveries(events).length > 0 && (
        <div className="chain">
          {discoveries(events).map((d, i) => (
            <button
              key={d.assignment.stageId}
              onClick={() => select(d.assignment.assigneeId)}
            >
              {i > 0 && <ArrowRight />}
              <span>
                {d.assignment.assigneeId}
                <small>{d.assignment.stageId}</small>
              </span>
            </button>
          ))}
        </div>
      )}
      <div className="split directory">
        <section>
          <div className="search">
            <Search />
            <input
              placeholder="Search agents, owners or permissions"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {visible.map((a) => (
            <button
              className={"agentRow " + (chosen.id === a.id ? "selected" : "")}
              key={a.id}
              onClick={() => select(a.id)}
            >
              <span>
                <b>{a.id}</b>
                <small>{a.owner}</small>
              </span>
              <span>{a.status}</span>
              <b>{a.score}</b>
            </button>
          ))}
          {!visible.length && <p>No matching agents.</p>}
        </section>
        <section className="inspector">
          <Profile agent={chosen} events={events} />
          {matches.map((d) => (
            <Rankings key={d.assignment.stageId} record={d} />
          ))}
        </section>
      </div>
    </>
  );
}

const attacks = [
  ["impersonation", "Impersonation", "Mimic signs as Wayfinder", Fingerprint],
  ["fake-reviews", "Fake reviews", "Two accounts fabricate credit", Users],
  ["bad-work", "Bad work", "Slip uses a blocked road", ShieldX],
] as const;
export function Lab({
  fixture,
  run,
  disabled,
  start,
}: {
  fixture: Fixture;
  run?: Snapshot;
  disabled: boolean;
  start: (s: Scenario) => void;
}) {
  const active = run?.scenario !== "teamwork" ? run : undefined;
  const rejected = active?.events.filter((e) => e.type === "Rejected") ?? [];
  const bad =
    active?.scenario === "bad-work"
      ? (artifact(rejected[0]) as Plan | undefined)
      : undefined;
  return (
    <>
      <div className="cases">
        {attacks.map(([s, title, desc, Icon]) => (
          <button
            key={s}
            disabled={disabled}
            className={active?.scenario === s ? "selected" : ""}
            onClick={() => start(s)}
          >
            <span className="icon">
              <Icon />
            </span>
            <span>
              <b>{title}</b>
              <small>{desc}</small>
            </span>
            <Play />
          </button>
        ))}
      </div>
      <div className="split labGrid">
        <section>
          <div className="bar">
            <h2>Investigation</h2>
            <small>Fresh scores · 50</small>
          </div>
          {active ? (
            <>
              {active.events
                .filter(
                  (e) =>
                    e.type === "Rejected" ||
                    e.type === "Protection" ||
                    e.type === "Quarantine" ||
                    e.type === "Complete" ||
                    e.type === "Stopped" ||
                    e.type === "Failure" ||
                    e.agent === "Navigator" ||
                    e.agent === "Sentinel" ||
                    (e.type === "Discovery" && e.agent === "Beacon"),
                )
                .map((e, i) => (
                  <Activity key={i} event={e} />
                ))}
            </>
          ) : (
            <p>
              Choose an attack to inspect its signed submission, rejection and
              recovery.
            </p>
          )}
        </section>
        <section className="atlas">
          <div className="bar">
            <h2>{bad ? "Rejected and verified routes" : "Dispatch map"}</h2>
          </div>
          <MapView fixture={fixture} plan={active?.plan} comparison={bad} />
          <div className="mapFooter">
            {bad
              ? "Dashed red · rejected shortcut. Blue · verified replacement."
              : active?.plan
                ? active.plan.planned +
                  " kits planned · " +
                  active.plan.unmet +
                  " unmet"
                : "Verified routes appear after the audit."}
          </div>
        </section>
      </div>
    </>
  );
}
