import fixture from "../fixtures/mission.json";
import { scenarios, type Scenario } from "./network";
import { revise } from "./changes";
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
  const revised = revise(data, body.changes);
  return revised ? { scenario, data, revised } : null;
}
