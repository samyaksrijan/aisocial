import { test } from "node:test";
import assert from "node:assert/strict";
import { parseRun } from "../server/fixture";
import { Run } from "../server/engine";
import { digest } from "../server/identity";

test("What-if validation bounds stock, road IDs and scenario eligibility", () => {
  const valid = {
    scenario: "teamwork",
    changes: { stock: 58, roads: { "W-N": true } },
  };
  for (const changes of [
    { stock: -1 },
    { stock: 201 },
    { stock: 5.5 },
    { stock: "58" },
    { stock: null },
    { roads: { "X-Y": true } },
    { roads: { "W-N": 1 } },
    { roads: [] },
    { extra: true },
  ]) {
    assert.equal(
      parseRun({ ...valid, changes: { ...valid.changes, ...changes } }),
      null,
    );
  }
  assert.equal(parseRun({ ...valid, scenario: "bad-work" }), null);
  assert.equal(parseRun({ ...valid, extra: true }), null);
  assert.equal(parseRun(null), null);
  for (const stock of [0, 200])
    assert.equal(
      parseRun({ ...valid, changes: { stock, roads: {} } })?.revised?.stock,
      stock,
    );
});
test("What-if inputs are isolated and signed decisions match their actual allocations", async () => {
  const changed = parseRun({
    scenario: "teamwork",
    changes: { stock: 58, roads: { "W-N": true } },
  })!;
  const original = parseRun({ scenario: "teamwork" })!;
  assert.equal(original.data.stock, 100);
  assert.equal(
    original.data.roads.find((r) => r.a === "W" && r.b === "N")?.open,
    false,
  );
  const run = new Run(changed.scenario, changed.data, 0, changed.revised);
  await run.done;
  const { events, plan, receipts, baseline } = run.snapshot();
  assert.deepEqual(
    plan?.routes.map((r) => r.kits),
    [50, 8, 0],
  );
  assert.deepEqual(
    baseline!.routes.map((r) => r.kits),
    [50, 45, 5],
  );
  const discovery = events.find(
    (e) => e.type === "Discovery" && e.agent === "Relay",
  )!.evidence as { input: unknown };
  assert.equal(receipts[4].inputDigest, digest(discovery.input));
  assert.equal(receipts[4].outputDigest, digest(plan));
  const evidence = events.find(
    (e) =>
      e.type === "Verified" &&
      e.agent === "Wayfinder" &&
      e.receipt?.stageId === "dispatch-revised",
  )!.evidence as { decisions: { before: number; after: number }[] };
  assert.deepEqual(
    evidence.decisions.map((d) => [d.before, d.after]),
    [
      [58, 8],
      [8, 0],
      [0, 0],
    ],
  );
});
