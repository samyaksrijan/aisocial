import fixture from "../fixtures/mission.json";
import { dispatch, normalize, type Fixture } from "./mission";
import { validatePlan } from "./validate";
import { scenarios, type Scenario } from "./network";

export type Changes = { stock: number; roads: Record<string, boolean> };
export function roadId(road: Fixture["roads"][number]) {
  return road.a + "-" + road.b;
}

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function parseRun(body: unknown) {
  if (!object(body) || !scenarios.includes(body.scenario as Scenario))
    return null;
  const scenario = body.scenario as Scenario;
  const data = structuredClone(fixture);
  if (Object.keys(body).length === 1 && "scenario" in body)
    return { scenario, data };
  if (
    scenario !== "teamwork" ||
    Object.keys(body).length !== 2 ||
    !object(body.changes)
  )
    return null;
  const { stock, roads } = body.changes;
  if (
    Object.keys(body.changes).length !== 2 ||
    typeof stock !== "number" ||
    !Number.isInteger(stock) ||
    stock < 0 ||
    stock > 200 ||
    !object(roads)
  )
    return null;
  for (const [id, open] of Object.entries(roads)) {
    const road = data.roads.find((r) => roadId(r) === id);
    if (!road || typeof open !== "boolean") return null;
    road.open = open;
  }
  data.stock = stock;
  return { scenario, data };
}

// A comparison reference is validated once and never creates trust receipts.
export const baseline = dispatch(
  normalize(fixture.reports),
  fixture.stock,
  fixture.roads,
);
if (validatePlan(fixture, baseline)) throw Error("Invalid baseline");
