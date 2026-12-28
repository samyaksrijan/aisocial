import { seal, type Assignment } from "./identity";
import {
  normalize,
  dispatch,
  audit,
  type Fixture,
  type Demand,
  type Plan,
} from "./mission";
import { Network } from "./network";
import { validateDemand, validatePlan, validateAudit } from "./validate";

type DispatchInput = Pick<Fixture, "stock" | "roads"> & { demand: Demand[] };

function allocationEvidence(plan: Plan, stock: number) {
  let remaining = stock;
  return plan.routes.map((route) => {
    const before = remaining;
    remaining -= route.kits;
    return {
      id: route.id,
      priority: route.priority,
      before,
      after: remaining,
      path: route.path,
      minutes: route.minutes,
      kits: route.kits,
      unmet: route.unmet,
      reason: !route.path.length
        ? "No open route"
        : route.unmet
          ? "Insufficient stock"
          : "Full demand served",
    };
  });
}

export function shortcut(plan: Plan) {
  return {
    ...plan,
    routes: plan.routes.map((r) =>
      r.id === "N" ? { ...r, path: ["W", "N"], minutes: 8 } : r,
    ),
  };
}

// Each actor requests its next specialist only after the supervisor accepts its artifact.
export function normalizeStage(
  network: Network,
  assignment: Assignment,
  fixture: Fixture,
) {
  const actor = assignment.assigneeId;
  const envelope = seal(actor, {
    assignment,
    result: normalize(fixture.reports),
  });
  const demand = network.accept(assignment, actor, envelope, (result) => ({
    failure: validateDemand(fixture, result) ? null : "Source mismatch",
    reason: "Report IDs, quantities and priorities matched",
  }));
  if (!demand) throw Error("Invalid demand");
  const input = { demand, stock: fixture.stock, roads: fixture.roads };
  return {
    input,
    assignment: network.discover(actor, "plan_dispatch", input, "dispatch"),
  };
}

export function dispatchStage(
  network: Network,
  assignment: Assignment,
  input: DispatchInput,
  fixture: Fixture,
  auditId = "audit",
) {
  const actor = assignment.assigneeId;
  const proposed = dispatch(input.demand, input.stock, input.roads);
  const result = actor === "Slip" ? shortcut(proposed) : proposed;
  const plan = network.accept(
    assignment,
    actor,
    seal(actor, { assignment, result }),
    (candidate) => ({
      failure: validatePlan(fixture, candidate),
      reason: "Shortest open paths, stock and unmet demand verified",
      decisions: allocationEvidence(candidate, input.stock),
    }),
  );
  if (!plan) return null;
  const auditInput = { ...input, plan, reports: fixture.reports };
  return {
    plan,
    assignment: network.discover(actor, "verify_dispatch", auditInput, auditId),
  };
}

export function auditStage(
  network: Network,
  assignment: Assignment,
  demand: Demand[],
  plan: Plan,
  fixture: Fixture,
) {
  const actor = assignment.assigneeId;
  const envelope = seal(actor, {
    assignment,
    result: audit(demand, plan, fixture),
  });
  const verdict = network.accept(assignment, actor, envelope, (result) => ({
    failure: validateAudit(fixture, plan, result) ? null : "Audit failed",
    reason: "Audit confirmed against the original reports and roads",
  }));
  if (!verdict) throw Error("Audit rejected");
}
