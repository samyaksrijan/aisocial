import test from "node:test";
import assert from "node:assert/strict";
import { assign, seal, check, canonical, authentic } from "../server/identity";
import { Network } from "../server/network";
import { Ledger } from "../server/trust";

test("Canonical signing sorts nested keys and preserves array order", () => {
  const payload = { a: [1, 2], b: { d: 1, c: 2 } };
  const signed = seal("Beacon", payload);
  assert.equal(canonical(payload), '{"a":[1,2],"b":{"c":2,"d":1}}');
  assert.ok(
    authentic("Beacon", {
      ...signed,
      payload: { b: { c: 2, d: 1 }, a: [1, 2] },
    }),
  );
  assert.equal(
    authentic("Beacon", { ...signed, payload: { ...payload, a: [2, 1] } }),
    false,
  );
});

test("Assignment gate rejects wrong keys, altered output, mismatched run, role, scope, expiry and replay", () => {
  const assignment = assign("r", "plan", "Wayfinder", "plan_dispatch", {});
  const payload = { assignment, result: 42 };
  const valid = seal("Wayfinder", payload);
  const used = new Set<string>();
  const verify = (
    expected = assignment,
    envelope = valid,
    principal = "Wayfinder",
  ) => check(expected, principal, envelope, used).error;
  assert.match(verify(assignment, seal("Mimic", payload), "Mimic"), /Signer/);
  assert.match(
    verify(assignment, { ...valid, payload: { ...payload, result: 41 } }),
    /Signer/,
  );
  assert.match(verify({ ...assignment, runId: "r2" }), /Assignment/);
  assert.match(
    verify({ ...assignment, requiredCapability: "verify_dispatch" }),
    /Assignment/,
  );
  const expired = { ...assignment, expiry: 0 };
  assert.match(
    verify(expired, seal("Wayfinder", { ...payload, assignment: expired })),
    /expired/,
  );
  const wrongScope = { ...assignment, assigneeId: "Scout" };
  assert.match(
    verify(
      wrongScope,
      seal("Scout", { ...payload, assignment: wrongScope }),
      "Scout",
    ),
    /Scope/,
  );
  assert.equal(verify(), "");
  assert.match(verify(), /replay/);
});

test("Unauthenticated claims never penalize the victim or claimed principal", () => {
  const network = new Network(
    "r",
    "impersonation",
    new AbortController().signal,
  );
  const assignment = network.discover("Beacon", "plan_dispatch", {}, "plan");
  const envelope = seal("Mimic", { assignment, result: 1 });
  assert.equal(
    network.accept(assignment, "Wayfinder", envelope, () => ({
      failure: null,
      reason: "ok",
    })),
    null,
  );
  assert.equal(network.ledger.receipts.length, 0);
});

test("Ledger caps duplicate input rewards even with a new task and assignee", () => {
  const ledger = new Ledger(new AbortController().signal);
  const a = assign("r", "plan", "Wayfinder", "plan_dispatch", {});
  const r = ledger.record(a, "Wayfinder", "accepted", "valid", 1);
  assert.match(ledger.admit(r)!, /Duplicate/);
  const b = assign("r", "plan", "Navigator", "plan_dispatch", {});
  assert.throws(
    () => ledger.record(b, "Navigator", "accepted", "valid", 1),
    /already granted/,
  );
  assert.equal(ledger.score("Navigator"), 50);
});

test("Discovery ranks capability trust ahead of ID and excludes incorrect scope", () => {
  const network = new Network("r", "teamwork", new AbortController().signal);
  const first = network.discover("Beacon", "plan_dispatch", {}, "plan");
  assert.equal(first.assigneeId, "Wayfinder");
  const evidence = network.events[0].evidence as {
    candidates: { id: string; reason: string }[];
  };
  assert.equal(
    evidence.candidates.find((p) => p.id === "Scout")?.reason,
    "Scope mismatch",
  );
  const prior = assign("r", "prior", "Navigator", "plan_dispatch", {
    other: true,
  });
  network.ledger.record(prior, "Navigator", "accepted", "valid", 1);
  assert.equal(
    network.discover("Beacon", "plan_dispatch", {}, "plan").assigneeId,
    "Navigator",
  );
});
