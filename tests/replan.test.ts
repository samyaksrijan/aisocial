import test from "node:test";
import assert from "node:assert/strict";
import fixture from "../fixtures/mission.json";
import { Run } from "../server/engine";
import { revise } from "../server/changes";

test("A two-round mission verifies both plans and uses earned trust in the second search", async () => {
  const revised = revise(fixture, { stock: 58, roads: { "W-N": true } })!;
  const run = new Run("teamwork", fixture, 0, revised);
  await run.done;
  const state = run.snapshot();
  assert.equal(state.status, "complete");
  assert.equal(state.baseline?.planned, 100);
  assert.deepEqual(
    state.plan?.routes.map((r) => r.kits),
    [50, 8, 0],
  );
  assert.equal(state.plan?.routes[0].minutes, 8);
  assert.equal(state.plan?.unmet, 67);
  assert.deepEqual(
    state.receipts.map((r) => [r.agent, r.after]),
    [
      ["Beacon", 55],
      ["Wayfinder", 55],
      ["Sentinel", 55],
      ["Relay", 55],
      ["Wayfinder", 60],
      ["Sentinel", 60],
    ],
  );
  assert.notEqual(state.receipts[1].inputDigest, state.receipts[4].inputDigest);
  const discovery = state.events.find(
    (e) => e.type === "Discovery" && e.agent === "Relay",
  );
  assert.equal(
    (discovery?.evidence as { candidates: { score: number }[] }).candidates[0]
      .score,
    55,
  );
  assert.equal(fixture.stock, 100);
});
test("A closure interrupts North and reallocates stock to reachable shelters", async () => {
  const revised = revise(fixture, { stock: 100, roads: { "H-N": false } })!;
  const run = new Run("teamwork", fixture, 0, revised);
  await run.done;
  const state = run.snapshot();
  assert.deepEqual(
    state.plan?.routes.map((r) => r.kits),
    [0, 45, 30],
  );
  const impact = state.events.find((e) => e.receipt?.agent === "Relay");
  assert.deepEqual(
    (
      impact?.evidence as {
        envelope: { payload: { result: { interrupted: string[] } } };
      }
    ).envelope.payload.result.interrupted,
    ["N"],
  );
});
test("Reject malformed, unchanged or out-of-bounds changes", () => {
  for (const data of [
    null,
    {},
    { stock: 0, roads: [] },
    { stock: 201, roads: {} },
    { stock: 2.5, roads: {} },
    { stock: -1, roads: {} },
    { stock: 100, roads: {} },
    { stock: 50, roads: { "W-X": false } },
    { stock: 50, roads: { "W-N": "false" } },
    { stock: 58, roads: {}, reports: [] },
  ])
    assert.equal(revise(fixture, data), null);
});
test("Stop between rounds prevents a replacement from committing", async () => {
  const run = new Run(
    "teamwork",
    fixture,
    15,
    revise(fixture, { stock: 88, roads: {} })!,
  );
  while (!run.snapshot().baseline && run.snapshot().status === "running")
    await new Promise((r) => setTimeout(r, 1));
  run.stop();
  await run.done;
  assert.equal(run.snapshot().status, "stopped");
  assert.equal(run.snapshot().receipts.length, 3);
  assert.equal(run.snapshot().plan, undefined);
});
