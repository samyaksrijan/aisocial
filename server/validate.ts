import type { Fixture, Demand, Plan, Audit } from "./mission";
import { canonical } from "./identity";

// The supervisor reads raw reports and relaxes every open edge independently of the planner.
function expectedDemand(fixture: Fixture) {
  return fixture.reports.map(({ id, source, message }) => {
    const values = message.match(/\d+/g);
    if (values?.length !== 2) throw Error("Invalid fixture");
    return {
      id,
      source,
      quantity: Number(values[0]),
      priority: Number(values[1]),
    };
  });
}

export function validateDemand(fixture: Fixture, demand: Demand[]) {
  return canonical(demand) === canonical(expectedDemand(fixture))
    ? "Exact source IDs, quantities and priorities"
    : null;
}

function distances(fixture: Fixture) {
  const distance = new Map<string, number>([["W", 0]]);
  for (const _ of fixture.roads) {
    for (const { a, b, minutes, open } of fixture.roads) {
      if (!open) continue;
      const left = distance.get(a) ?? Infinity;
      const right = distance.get(b) ?? Infinity;
      if (left + minutes < right) distance.set(b, left + minutes);
      if (right + minutes < left) distance.set(a, right + minutes);
    }
  }
  return distance;
}

export function validatePlan(fixture: Fixture, plan: Plan): string | null {
  const expected = expectedDemand(fixture).sort(
    (a, b) => b.priority - a.priority || a.id.localeCompare(b.id),
  );
  if (
    !plan ||
    !Array.isArray(plan.routes) ||
    plan.routes.length !== expected.length
  )
    return "Incorrect shelter count";
  const distance = distances(fixture);
  let remaining = fixture.stock;
  let unmet = 0;
  for (const [i, record] of expected.entries()) {
    if (!plan.routes[i] || typeof plan.routes[i] !== "object")
      return "Invalid route";
    const { path, minutes, kits, unmet: missing, ...demand } = plan.routes[i];
    if (canonical(demand) !== canonical(record))
      return "Source, demand or priority mismatch";
    const best = distance.get(record.id);
    if (!Array.isArray(path)) return "Invalid path";
    if (best === undefined) {
      if (path.length || minutes !== null) return "Unreachable shelter";
    } else {
      if (path[0] !== "W" || path.at(-1) !== record.id)
        return "Invalid endpoints";
      let duration = 0;
      for (let j = 1; j < path.length; j++) {
        const a = path[j - 1],
          b = path[j];
        const edge = fixture.roads.find(
          (e) => (e.a === a && e.b === b) || (e.a === b && e.b === a),
        );
        if (!edge) return "Disconnected edge " + a + "–" + b;
        if (!edge.open) return "Blocked edge " + a + "–" + b;
        duration += edge.minutes;
      }
      if (duration !== minutes || duration !== best)
        return "Incorrect travel time or nonminimal route";
    }
    const allocation =
      best === undefined ? 0 : Math.min(remaining, record.quantity);
    if (kits !== allocation || missing !== record.quantity - allocation)
      return "Priority, stock or unmet mismatch";
    remaining -= kits;
    unmet += missing;
  }
  if (plan.planned !== fixture.stock - remaining || plan.unmet !== unmet)
    return "Incorrect totals";
  return null;
}

export function validateAudit(fixture: Fixture, plan: Plan, audit: Audit) {
  return audit?.valid === true &&
    Array.isArray(audit.reasons) &&
    audit.reasons.length > 0 &&
    audit.reasons.every(
      (reason) => typeof reason === "string" && reason.length > 0,
    ) &&
    !validatePlan(fixture, plan)
    ? "Audit confirmed by independent route and stock checks"
    : null;
}
