import type { Snapshot } from "../server/engine";
import type { Discovery, Event } from "../server/network";
import type { Fixture, Route } from "../server/mission";
import type { Changes } from "../server/changes";
export type Agent = Snapshot["agents"][number];
export type Info = {
  fixture: Fixture;

  agents: Agent[];
  eligibility: Record<string, string>;
};
export type Start = (scenario: Snapshot["scenario"], changes?: Changes) => void;
export type Decision = {
  id: string;
  priority: number;
  before: number;
  after: number;
  reason: string;
  minutes: number | null;
  path: string[];
  kits: number;
  unmet: number;
};
export const cases = ["impersonation", "fake-reviews", "bad-work"] as const;
export const labels = {
  teamwork: "Teamwork",
  impersonation: "Impersonation",
  "fake-reviews": "Fake reviews",
  "bad-work": "Bad work",
};
export const names: Record<string, string> = {
  N: "North",
  E: "East",
  S: "South",
};
export const capabilities = {
  normalize_demand: "Normalize demand",
  plan_dispatch: "Plan dispatch",
  verify_dispatch: "Audit plan",
  review: "Submit claims",
  assess_impact: "Assess impact",
};
export const stages = [
  "normalize_demand",
  "plan_dispatch",
  "verify_dispatch",
] as const;
export function discoveries(events: Event[]) {
  return events
    .filter((e) => e.type === "Discovery")
    .map((e) => ({ ...(e.evidence as Discovery), requester: e.agent }));
}
export function facts(event: Event) {
  return event.evidence as {
    checks?: {
      signerValid: boolean;
      principalValid: boolean;
      expectedSigner: string;
      error: string;
    };
    envelope?: {
      payload: {
        assignment: Discovery["assignment"];
        result: { routes?: Route[]; reasons?: string[] };
      };
      signature: string;
    };
    decisions?: Decision[];
    target?: string;
    before?: number;
    after?: number;
    authenticated?: boolean;
    supervisor?: string;
    claim?: unknown;
    original?: unknown;
  };
}
export const roadId = (road: Fixture["roads"][number]) => road.a + "-" + road.b;
