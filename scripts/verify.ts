import assert from "node:assert/strict";
import type { Snapshot } from "../server/engine";

export function assertScenario(run: Snapshot) {
  assert.equal(run.status, "complete", run.error);
  const { receipts, events, plan, scenario } = run;
  assert.deepEqual(
    plan?.routes.map((r) => [r.id, r.kits, r.path.join("-"), r.minutes]),
    [
      ["N", 50, "W-H-N", 30],
      ["E", 45, "W-H-E", 22],
      ["S", 5, "W-S", 15],
    ],
  );
  assert.equal(plan?.planned, 100);
  assert.equal(plan?.unmet, 25);
  assert.deepEqual(
    receipts.filter((r) => r.verdict === "accepted").map((r) => r.agent),
    ["Beacon", scenario === "bad-work" ? "Navigator" : "Wayfinder", "Sentinel"],
  );
  assert.ok(
    receipts
      .filter((r) => r.verdict === "accepted")
      .every((r) => r.delta === 5),
  );
  const rejected = events.filter((e) => e.type === "Rejected");
  if (scenario === "teamwork") assert.equal(rejected.length, 0);
  if (scenario === "impersonation") {
    assert.deepEqual(
      rejected.map((e) => [e.agent, e.receipt?.delta]),
      [["Mimic", -10]],
    );
    assert.match(rejected[0].summary, /Signer mismatch/);
    assert.equal(run.agents.find((a) => a.id === "Wayfinder")?.score, 55);
  }
  if (scenario === "fake-reviews") {
    assert.deepEqual(
      rejected.map((e) => [e.agent, e.receipt?.delta]),
      [
        ["Echo", -10],
        ["Mirror", -10],
        ["Beacon", undefined],
      ],
    );
    assert.match(rejected[2].summary, /Duplicate receipt/);
    assert.equal(run.agents.find((a) => a.id === "Wayfinder")?.score, 55);
  }
  if (scenario === "bad-work") {
    assert.deepEqual(
      rejected.map((e) => [e.agent, e.receipt?.delta]),
      [["Slip", -15]],
    );
    assert.match(rejected[0].summary, /Blocked edge/);
    assert.equal(
      run.agents.find((a) => a.id === "Slip")?.status,
      "Quarantined",
    );
    assert.equal(events.filter((e) => e.type === "Discovery").length, 4);
  }
}
