import { Run } from "../server/engine";
import { scenarios, type Scenario } from "../server/network";
import { assertScenario } from "./verify";

const arg = process.argv.slice(2);
const requested = arg.length === 0 ? "all" : arg[1];
if (
  arg.length &&
  (arg[0] !== "--scenario" ||
    arg.length !== 2 ||
    (requested !== "all" && !scenarios.includes(requested as Scenario)))
) {
  throw Error(
    "Use --scenario teamwork|impersonation|fake-reviews|bad-work|all",
  );
}
for (const scenario of requested === "all"
  ? scenarios
  : [requested as Scenario]) {
  const run = new Run(scenario, undefined, 0);
  await run.done;
  const snapshot = run.snapshot();
  console.log("\n" + scenario);
  for (const event of snapshot.events) {
    const r = event.receipt;
    console.log(
      event.type,
      event.agent,
      event.summary,
      r ? r.before + " → " + r.after : "",
    );
  }
  assertScenario(snapshot);
  console.log(JSON.stringify(snapshot.plan));
}
