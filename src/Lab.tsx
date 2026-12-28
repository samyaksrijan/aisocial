import { Play, ArrowRight, ShieldCheck, ShieldX } from "lucide-react";
import type { Snapshot } from "../server/engine";
import { MapView } from "./Map";
import { cases, labels, facts, type Start } from "./trace";
const action = {
  impersonation:
    "Mimic claims Wayfinder’s assignment and signs an altered result with its own key.",
  "fake-reviews":
    "Echo and Mirror submit fabricated credits for Wayfinder, then a real receipt is replayed.",
  "bad-work":
    "Slip signs a dispatch using the blocked W-N road. The network checks the route and can retry once.",
};
export function Lab({
  run,
  selection,
  start,
  disabled,
}: {
  run?: Snapshot;
  selection: string;
  start: Start;
  disabled: boolean;
}) {
  const scenario =
    cases.find((s) => s === selection) ??
    cases.find((s) => s === run?.scenario) ??
    "impersonation";
  const current = run?.scenario === scenario ? run : undefined;
  const events = current?.events ?? [];
  const rejected = events.find(
    (e) => e.type === "Rejected" && e.agent === "Slip",
  );
  const result = rejected && facts(rejected).envelope?.payload.result;
  const invalid = result?.routes ? (result as Snapshot["plan"]) : undefined;
  return (
    <>
      <div className="intro">
        <div>
          <small className="caption">Security simulations</small>
          <h1>Attack lab</h1>
          <p>
            Each case starts with 50 trust per agent and the original roads.
          </p>
        </div>
      </div>
      <div className="tabs">
        {cases.map((name) => (
          <a key={name} href={"#lab/" + name} aria-current={scenario === name}>
            {labels[name]}
          </a>
        ))}
      </div>
      <div className="caseHead">
        <div>
          <h2>{labels[scenario]}</h2>
          <p>{action[scenario]}</p>
        </div>
        <button
          className="primary"
          disabled={disabled}
          onClick={() => start(scenario)}
        >
          <Play fill="currentColor" />
          Run attack
        </button>
      </div>
      {current && (
        <div className="attackLayout">
          <section className="sequence">
            <h2>Investigation</h2>
            {events.map((event, index) => {
              const e = facts(event);
              const rejected = event.type === "Rejected";
              const Icon = rejected ? ShieldX : ShieldCheck;
              return (
                <a
                  className={"finding " + event.type}
                  key={index}
                  href={"#evidence/" + index}
                >
                  <Icon />
                  <div>
                    <b>
                      {event.agent} · {event.type}
                    </b>
                    <p>{event.summary}</p>
                    {e.checks && (
                      <small>
                        Actor{" "}
                        {e.checks.principalValid
                          ? "authenticated"
                          : "unverified"}{" "}
                        · Assignment signature{" "}
                        {e.checks.signerValid ? "valid" : "invalid"}
                      </small>
                    )}
                    {e.authenticated && (
                      <small>
                        Signed claim authenticated · Supervisor issuance missing
                      </small>
                    )}
                    {e.before !== undefined && (
                      <small>
                        {e.target ?? event.agent} trust {e.before} → {e.after}
                      </small>
                    )}
                  </div>
                  {event.receipt && (
                    <strong>
                      {event.receipt.before} → {event.receipt.after}
                    </strong>
                  )}
                  <ArrowRight />
                </a>
              );
            })}
          </section>
          <section className="mapWrap">
            <div className="sectionHead">
              <h2>{invalid ? "Route comparison" : "Dispatch map"}</h2>
            </div>
            <MapView
              fixture={current.fixture}
              plan={current.plan}
              rejected={invalid}
            />
            <div className="legend">
              <span className="line" />
              Verified plan <span className="line red" />
              {invalid ? "Rejected shortcut" : "Blocked road"}
            </div>
            {current.plan && (
              <p>
                {current.plan.planned} planned · {current.plan.unmet} unmet
              </p>
            )}
            <a href="#network/plan_dispatch">
              Compare planners <ArrowRight />
            </a>
          </section>
        </div>
      )}
    </>
  );
}
