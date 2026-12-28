import test from "node:test";
import assert from "node:assert/strict";
import fixture from "../fixtures/mission.json";
import { Run } from "../server/engine";
import { dispatch, normalize } from "../server/mission";
import { validateDemand, validatePlan } from "../server/validate";

test("Changing stock and opening W–N recomputes allocation and shortest path", async () => {
  const changed = structuredClone(fixture);
  changed.stock = 58;
  changed.roads.find((r) => r.a === "W" && r.b === "N")!.open = true;
  const run = new Run("teamwork", changed, 0);
  await run.done;
  const { plan, status } = run.snapshot();
  assert.equal(status, "complete");
  assert.deepEqual(
    plan?.routes.map((r) => r.kits),
    [50, 8, 0],
  );
  assert.equal(plan?.unmet, 67);
  assert.deepEqual(plan?.routes[0].path, ["W", "N"]);
  assert.equal(plan?.routes[0].minutes, 8);
});

test("Unreachable shelter receives zero and remaining stock serves reachable demand", async () => {
  const changed = structuredClone(fixture);
  changed.roads.find((r) => r.b === "N")!.open = false;
  changed.roads.find((r) => r.a === "H" && r.b === "N")!.open = false;
  const run = new Run("teamwork", changed, 0);
  await run.done;
  assert.deepEqual(
    run.snapshot().plan?.routes.map((r) => r.kits),
    [0, 45, 30],
  );
  assert.equal(run.snapshot().plan?.unmet, 50);
});

test("Independent checks reject changed provenance, travel times, totals and priority", () => {
  const demand = normalize(fixture.reports);
  const plan = dispatch(demand, fixture.stock, fixture.roads);
  assert.equal(validatePlan(fixture, plan), null);
  assert.equal(
    validateDemand(fixture, [
      ...demand.slice(0, 2),
      { ...demand[2], source: "fake" },
    ]),
    null,
  );
  for (const change of [
    { minutes: 29 },
    { kits: 51 },
    { priority: 1 },
    { unmet: 1 },
    { source: "other" },
    { path: ["W", "S", "N"] },
    { path: ["W", "H", "W", "H", "N"], minutes: 50 },
  ]) {
    assert.ok(
      validatePlan(fixture, {
        ...plan,
        routes: [{ ...plan.routes[0], ...change }, ...plan.routes.slice(1)],
      }),
    );
  }
  assert.ok(validatePlan(fixture, { ...plan, planned: 101 }));
});
