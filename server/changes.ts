import type { Fixture, Plan } from "./mission";
import { canonical, seal } from "./identity";
import { Network } from "./network";

export type Changes = { stock: number; roads: Record<string, boolean> };

export function revise(base: Fixture, data: unknown): Fixture | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const { stock, roads } = data as Changes;
  if (
    Object.keys(data).length !== 2 ||
    !Number.isInteger(stock) ||
    stock < 0 ||
    stock > 200
  )
    return null;
  if (!roads || typeof roads !== "object" || Array.isArray(roads)) return null;
  const allowed = base.roads.map((r) => r.a + "-" + r.b);
  if (
    Object.entries(roads).some(
      ([id, open]) => !allowed.includes(id) || typeof open !== "boolean",
    )
  )
    return null;
  const revised = {
    ...structuredClone(base),
    stock,
    roads: base.roads.map((r) => ({
      ...r,
      open: roads[r.a + "-" + r.b] ?? r.open,
    })),
  };
  return canonical(base) === canonical(revised) ? null : revised;
}

export function assessImpact(
  network: Network,
  base: Fixture,
  revised: Fixture,
  baseline: Plan,
) {
  const input = { baseline, base, revised };
  const assignment = network.discover(
    "Sentinel",
    "assess_impact",
    input,
    "impact",
  );
  const actor = assignment.assigneeId;
  const changedRoads = revised.roads.filter(
    (r, i) => r.open !== base.roads[i].open,
  );
  const affected = baseline.routes.filter((r) =>
    changedRoads.some(
      (edge) =>
        !edge.open &&
        r.path.some(
          (node, i) =>
            (node === edge.a && r.path[i + 1] === edge.b) ||
            (node === edge.b && r.path[i + 1] === edge.a),
        ),
    ),
  );
  const result = {
    stockDelta: revised.stock - base.stock,
    changedRoads: changedRoads.map((r) => r.a + "-" + r.b),
    interrupted: affected.map((r) => r.id),
    needsReplan: revised.stock !== base.stock || changedRoads.length > 0,
  };
  const impact = network.accept(
    assignment,
    actor,
    seal(actor, { assignment, result }),
    (candidate) => {
      const expected = {
        stockDelta: revised.stock - base.stock,
        changedRoads: base.roads.flatMap((r, i) =>
          r.open !== revised.roads[i].open ? [r.a + "-" + r.b] : [],
        ),
        interrupted: baseline.routes
          .filter((r) =>
            r.path.some(
              (node, i) =>
                i > 0 &&
                !revised.roads.some(
                  (e) =>
                    e.open &&
                    [e.a, e.b].includes(node) &&
                    [e.a, e.b].includes(r.path[i - 1]),
                ),
            ),
          )
          .map((r) => r.id),
        needsReplan: canonical(base) !== canonical(revised),
      };
      return {
        failure:
          canonical(candidate) === canonical(expected)
            ? null
            : "Impact mismatch",
        reason: "Verified changed roads, interrupted routes and stock delta",
      };
    },
  );
  if (!impact) throw Error("Impact assessment rejected");
  return { actor, impact };
}
