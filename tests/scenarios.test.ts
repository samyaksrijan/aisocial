import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { Run } from "../server/engine";
import { scenarios } from "../server/network";
import { assertScenario } from "../scripts/verify";

for (const scenario of scenarios) {
  test(
    scenario + " runs with fresh scores and verifies the final plan",
    async () => {
      const run = new Run(scenario, undefined, 0);
      await run.done;
      const state = run.snapshot();
      assertScenario(state);
      for (const event of state.events.filter((e) => e.type === "Rejected")) {
        const evidence = event.evidence as {
          checks?: { signerValid: boolean; principalValid: boolean };
          before?: number;
          after?: number;
        };
        if (event.agent === "Slip")
          assert.equal(evidence.checks?.signerValid, true);
        if (event.agent === "Mimic") {
          assert.equal(evidence.checks?.principalValid, true);
          assert.equal(evidence.checks?.signerValid, false);
        }
        if (scenario === "fake-reviews")
          assert.equal(evidence.before, evidence.after);
      }
      if (scenario === "impersonation") {
        const protection = state.events.find((e) => e.type === "Protection");
        assert.deepEqual(protection?.evidence, { before: 50, after: 50 });
      }
      if (scenario === "bad-work") {
        const audit = state.events.find(
          (e) => e.type === "Discovery" && e.agent === "Navigator",
        );
        assert.deepEqual(
          (audit?.evidence as { input: { plan: unknown } }).input.plan,
          state.plan,
        );
      }
    },
  );
}

test("STOP during delayed dispatch retains earlier receipt and blocks late commits", async () => {
  const run = new Run("bad-work", undefined, 60);
  while (run.snapshot().receipts.length === 0) await wait(5);
  run.stop();
  await run.done;
  const stopped = run.snapshot();
  assert.equal(stopped.status, "stopped");
  assert.deepEqual(
    stopped.receipts.map((r) => r.agent),
    ["Beacon"],
  );
  assert.equal(stopped.plan, undefined);
  assert.throws(() =>
    run.ledger.record(
      {
        ...stopped.receipts[0],
        assigneeId: "Beacon",
        requiredCapability: "normalize_demand",
        expiry: 0,
        nonce: "late",
      },
      "Beacon",
      "accepted",
      "late",
      {},
    ),
  );
  await wait(80);
  assert.deepEqual(run.snapshot(), stopped);
});
