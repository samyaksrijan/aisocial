import { useState, useRef } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  ClipboardList,
  Route,
  ShieldCheck,
  SlidersHorizontal,
  X,
  Play,
} from "lucide-react";
import type { Snapshot } from "../server/engine";
import type { Fixture } from "../server/mission";
import { MapView } from "./Map";
import {
  capabilities,
  discoveries,
  facts,
  stages,
  names,
  roadId,
  type Info,
  type Start,
} from "./trace";

export function Handoffs({ run }: { run?: Snapshot }) {
  const assignments = discoveries(run?.events ?? []);
  const icons = [ClipboardList, Route, ShieldCheck];
  return (
    <div className="flow" aria-label="Agent handoffs">
      {stages.map((capability, index) => {
        const selection = assignments
          .filter((d) => d.assignment.requiredCapability === capability)
          .at(-1);
        const agent = selection?.assignment.assigneeId;
        const receipt = run?.receipts.find(
          (r) => r.agent === agent && r.taskId === selection?.assignment.taskId,
        );
        const Icon = icons[index];
        const status =
          receipt?.verdict === "accepted"
            ? "verified"
            : receipt
              ? "rejected"
              : agent && run?.status === "running"
                ? "working"
                : "";
        return (
          <a
            key={capability}
            href={"#network/" + (agent ?? capability)}
            className={"step " + status}
          >
            <span className="dot">
              <Icon />
              {status === "verified" && <Check className="result" />}
            </span>
            <span>
              <b>{capabilities[capability]}</b>
              <small>
                {agent
                  ? agent +
                    " · " +
                    (receipt?.after ??
                      run?.agents.find((a) => a.id === agent)?.score) +
                    " trust"
                  : run?.status === "stopped"
                    ? "Unassigned"
                    : "Awaiting match"}
              </small>
            </span>
            {index < 2 && <ArrowRight className="connector" />}
          </a>
        );
      })}
    </div>
  );
}

function WhatIf({
  fixture,
  baseline,
  start,
  disabled,
}: {
  fixture: Fixture;
  baseline: Fixture;
  start: Start;
  disabled: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [stock, setStock] = useState(String(fixture.stock));
  const [roads, setRoads] = useState(() =>
    Object.fromEntries(fixture.roads.map((r) => [roadId(r), r.open])),
  );
  const changed =
    Number(stock) !== baseline.stock ||
    baseline.roads.some((r) => roads[roadId(r)] !== r.open);
  return (
    <>
      <button disabled={disabled} onClick={() => ref.current?.showModal()}>
        <SlidersHorizontal />
        What if
      </button>
      <dialog ref={ref} aria-labelledby="whatif-title">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            ref.current?.close();
            start("teamwork", { stock: Number(stock), roads });
          }}
        >
          <div className="sectionHead">
            <h2 id="whatif-title">What-if mission</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => ref.current?.close()}
            >
              <X />
            </button>
          </div>
          <p>
            Verify the baseline first, then replan with changed stock or roads.
          </p>
          <label className="setting">
            Stock (0–200 kits)
            <input
              type="number"
              required
              min={0}
              max={200}
              step={1}
              value={stock}
              onChange={(e) => setStock(e.target.value)}
            />
          </label>
          {fixture.roads.map((r) => (
            <label className="setting" key={roadId(r)}>
              {roadId(r)} · {r.minutes} min
              <span>
                {roads[roadId(r)] ? "Open" : "Closed"}{" "}
                <input
                  type="checkbox"
                  aria-label={roadId(r) + " open"}
                  checked={roads[roadId(r)]}
                  onChange={(e) =>
                    setRoads({ ...roads, [roadId(r)]: e.target.checked })
                  }
                />
              </span>
            </label>
          ))}
          <button
            className="primary"
            disabled={disabled || !changed}
            type="submit"
          >
            <Play />
            Run what-if
          </button>
        </form>
      </dialog>
    </>
  );
}

export function Mission({
  info,
  run,
  start,
  disabled,
}: {
  info: Info;
  run?: Snapshot;
  start: Start;
  disabled: boolean;
}) {
  const [selection, select] = useState<string>();
  const fixture = run?.fixture ?? info.fixture;
  const plan = run?.plan;
  const isChanged =
    fixture.stock !== info.fixture.stock ||
    fixture.roads.some((r, i) => r.open !== info.fixture.roads[i].open);
  const selected = fixture.reports.find((r) => r.id === selection);
  const decision = run?.events
    .filter(
      (e) =>
        e.receipt?.verdict === "accepted" &&
        e.receipt.capability === "plan_dispatch",
    )
    .map(facts)
    .filter((f) => f.decisions)
    .at(-1)
    ?.decisions?.find((d) => d.id === selection);
  const route = plan?.routes.find((r) => r.id === selection);
  const total = fixture.reports.reduce(
    (sum, r) => sum + Number(r.message.match(/(\d+) kits/)?.[1]),
    0,
  );
  const blocked = fixture.roads
    .filter((r) => !r.open)
    .map(roadId)
    .join(", ");
  const latest = run?.events.filter((e) => e.type === "Rejected");
  return (
    <>
      <div className="intro">
        <div>
          <small className="caption">
            Relief logistics · Synthetic mission
          </small>
          <h1>Operation Last Mile</h1>
          <p>
            Allocate {fixture.stock} kits across three shelters using the
            shortest open roads.
          </p>
        </div>
        <div className="controls">
          <button
            className="primary"
            disabled={disabled}
            onClick={() => start("teamwork")}
          >
            <Play fill="currentColor" />
            {isChanged ? "Run baseline" : "Run mission"}
          </button>
          <WhatIf
            key={run?.id}
            fixture={fixture}
            baseline={info.fixture}
            start={start}
            disabled={disabled}
          />
        </div>
      </div>
      {latest?.length && run ? (
        <a className="notice" href={"#lab/" + run.scenario}>
          {latest.length} rejected{" "}
          {latest.length === 1 ? "submission" : "submissions"} · Review the
          attack
          <ChevronRight />
        </a>
      ) : null}
      <Handoffs run={run} />
      {run?.baseline && (
        <a className="notice impact" href="#network/Relay">
          {run.receipts.some((r) => r.agent === "Relay")
            ? "Relay assessed new conditions · Inspect impact"
            : "Baseline verified · Conditions changed"}{" "}
          <ArrowRight />
        </a>
      )}
      <div className="atlas">
        <section className="mapWrap">
          <div className="sectionHead">
            <h2>Route map</h2>
            <div className="legend">
              <span className="line" />
              {plan ? "Planned" : "Open"} <span className="line red" />
              Blocked
            </div>
          </div>
          <MapView
            fixture={fixture}
            plan={plan}
            selected={selection}
            select={(id) => select(id === selection ? undefined : id)}
          />
          <small className="mapNote">
            {blocked ? "Excluded roads · " + blocked : "All roads open"}
          </small>
        </section>
        <section className="allocation">
          <div className="sectionHead">
            <h2>{isChanged ? "What-if plan" : "Dispatch plan"}</h2>
            <small>{plan ? "Verified" : "Awaiting run"}</small>
          </div>
          <div className="metrics">
            {[
              ["Stock", fixture.stock],
              ["Requested", total],
              ["Planned", plan?.planned ?? "—"],
              ["Unmet", plan?.unmet ?? "—"],
            ].map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className="route heading">
            <span>Shelter</span>
            <span>Request</span>
            <span>Planned</span>
            <span>Unmet</span>
          </div>
          {fixture.reports.map((r) => {
            const row = plan?.routes.find((item) => item.id === r.id);
            const base = run?.baseline?.routes.find((item) => item.id === r.id);
            return (
              <button
                className="route"
                key={r.id}
                aria-pressed={selection === r.id}
                onClick={() => select(selection === r.id ? undefined : r.id)}
              >
                <span>
                  <b>{names[r.id]}</b>
                  <small>
                    Priority {r.message.match(/Priority (\d+)/)?.[1]}
                  </small>
                </span>
                <span>{r.message.match(/\d+ kits/)?.[0]}</span>
                <span>
                  {row?.kits ?? "—"}
                  {isChanged && row && <small>Base {base?.kits}</small>}
                </span>
                <span>{row?.unmet ?? "—"}</span>
              </button>
            );
          })}
          {selected ? (
            <div className="shelter">
              <b>{selected.source}</b> · {selected.message}
              {route && (
                <p>
                  {route.path.join(" → ") || "No open route"}{" "}
                  {route.minutes !== null && " · " + route.minutes + " min"} ·{" "}
                  {route.kits} planned · {route.unmet} unmet
                </p>
              )}
              {decision && (
                <p>
                  Stock {decision.before} → {decision.after} · {decision.reason}
                </p>
              )}
            </div>
          ) : (
            <small className="mapNote">
              Select a shelter to inspect its report and allocation.
            </small>
          )}
        </section>
      </div>
      <div className="sectionHead timelineTitle">
        <h2>{run ? "Execution timeline" : "Shelter reports"}</h2>
        {run && (
          <a href="#evidence">
            Inspect evidence
            <ArrowRight />
          </a>
        )}
      </div>
      {run
        ? run.events.map((event, index) => (
            <a className="logRow" href={"#evidence/" + index} key={index}>
              <small>{event.type}</small>
              <b>{event.agent}</b>
              <span>{event.summary}</span>
              <strong>
                {event.receipt &&
                  event.receipt.before + " → " + event.receipt.after}
              </strong>
              <ChevronRight />
            </a>
          ))
        : fixture.reports.map((r) => (
            <button
              className="report"
              key={r.id}
              onClick={() => {
                select(r.id);
                document
                  .querySelector(".atlas")
                  ?.scrollIntoView({ block: "center" });
              }}
            >
              <ClipboardList />
              <code>{r.source}</code>
              {r.message}
            </button>
          ))}
    </>
  );
}
