import fixture from "../fixtures/mission.json";
export type Fixture = typeof fixture;
export type Demand = {
  id: string;
  source: string;
  quantity: number;
  priority: number;
};
export type Route = Demand & {
  kits: number;
  unmet: number;
  path: string[];
  minutes: number | null;
};
export type Plan = { routes: Route[]; planned: number; unmet: number };
export type Audit = { valid: boolean; reasons: string[] };

export function normalize(reports: Fixture["reports"]): Demand[] {
  return reports.map(({ id, source, message }) => {
    const match = message.match(/requests (\d+) kits\. Priority (\d+)\.$/);
    if (!match) throw Error("Invalid shelter report");
    return {
      id,
      source,
      quantity: Number(match[1]),
      priority: Number(match[2]),
    };
  });
}

function shortest(roads: Fixture["roads"], target: string) {
  const queue = [{ path: ["W"], minutes: 0 }];
  const visited = new Set<string>();
  while (queue.length) {
    queue.sort((a, b) => a.minutes - b.minutes);
    const current = queue.shift()!;
    const node = current.path.at(-1)!;
    if (visited.has(node)) continue;
    if (node === target) return current;
    visited.add(node);
    for (const edge of roads) {
      if (!edge.open) continue;
      const next =
        edge.a === node ? edge.b : edge.b === node ? edge.a : undefined;
      if (next && !visited.has(next))
        queue.push({
          path: [...current.path, next],
          minutes: current.minutes + edge.minutes,
        });
    }
  }
  return { path: [], minutes: null };
}

export function dispatch(
  demand: Demand[],
  stock: number,
  roads: Fixture["roads"],
): Plan {
  let remaining = stock;
  const routes = [...demand]
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))
    .map((record) => {
      const travel = shortest(roads, record.id);
      const kits = travel.path.length
        ? Math.min(remaining, record.quantity)
        : 0;
      remaining -= kits;
      return { ...record, ...travel, kits, unmet: record.quantity - kits };
    });
  return {
    routes,
    planned: stock - remaining,
    unmet: routes.reduce((sum, r) => sum + r.unmet, 0),
  };
}

export function audit(demand: Demand[], plan: Plan, fixture: Fixture): Audit {
  const reasons: string[] = [];
  const original = normalize(fixture.reports);
  const ordered = [...demand].sort(
    (a, b) => b.priority - a.priority || a.id.localeCompare(b.id),
  );
  if (
    original.length !== demand.length ||
    original.some(
      (r, i) =>
        r.id !== demand[i].id ||
        r.source !== demand[i].source ||
        r.quantity !== demand[i].quantity ||
        r.priority !== demand[i].priority,
    )
  )
    reasons.push("Report mismatch");
  if (plan.routes.length !== ordered.length)
    reasons.push("Missing or additional shelters");
  let remaining = fixture.stock;
  let unmet = 0;
  for (const [index, route] of plan.routes.entries()) {
    const expected = ordered[index];
    if (
      !expected ||
      route.id !== expected.id ||
      route.source !== expected.source ||
      route.quantity !== expected.quantity ||
      route.priority !== expected.priority
    )
      reasons.push("Source or priority mismatch");
    const best = shortest(fixture.roads, route.id);
    if (
      route.path.join("-") !== best.path.join("-") ||
      route.minutes !== best.minutes
    )
      reasons.push(route.id + " route or time mismatch");
    const kits = best.path.length ? Math.min(remaining, route.quantity) : 0;
    if (route.kits !== kits || route.unmet !== route.quantity - kits)
      reasons.push(route.id + " allocation mismatch");
    remaining -= route.kits;
    unmet += route.unmet;
  }
  if (
    remaining < 0 ||
    plan.planned !== fixture.stock - remaining ||
    plan.unmet !== unmet
  )
    reasons.push("Totals mismatch");
  return {
    valid: reasons.length === 0,
    reasons: reasons.length
      ? reasons
      : [
          "All sources and priorities matched",
          "Open paths and travel times checked",
          "Stock and unmet demand balanced",
        ],
  };
}
