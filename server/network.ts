import {
  assign,
  check,
  registry,
  scopes,
  type Assignment,
  type Capability,
  type Envelope,
} from "./identity";
import { Ledger, type Receipt } from "./trust";

export const scenarios = [
  "teamwork",
  "impersonation",
  "fake-reviews",
  "bad-work",
] as const;
export type Scenario = (typeof scenarios)[number];
export type Event = {
  time: string;
  type: string;
  agent: string;
  summary: string;
  evidence: unknown;
  receipt?: Receipt;
};
export type Discovery = {
  assignment: Assignment;
  candidates: { id: string; score: number; reason: string }[];
  input: unknown;
  ranking: string;
};
export class Network {
  readonly ledger: Ledger;
  readonly events: Event[] = [];
  private consumed = new Set<string>();
  constructor(
    readonly id: string,
    readonly scenario: Scenario,
    readonly signal: AbortSignal,
  ) {
    this.ledger = new Ledger(signal);
  }
  emit(
    type: string,
    agent: string,
    summary: string,
    evidence: unknown,
    receipt?: Receipt,
  ) {
    this.signal.throwIfAborted();
    this.events.push({
      time: new Date().toISOString(),
      type,
      agent,
      summary,
      evidence,
      receipt,
    });
  }
  directory() {
    return registry.map((agent) => {
      const score = this.ledger.score(agent.id);
      const status =
        score < 40
          ? "Quarantined"
          : this.enabled(agent.id)
            ? "Available"
            : "Lab only";
      return { ...agent, score, status };
    });
  }
  private enabled(id: string) {
    if (id === "Slip") return this.scenario === "bad-work";
    if (id === "Wayfinder") return this.scenario !== "bad-work";
    if (id === "Mimic") return this.scenario === "impersonation";
    if (id === "Echo" || id === "Mirror")
      return this.scenario === "fake-reviews";
    return true;
  }
  rank(capability: Capability) {
    const candidates = this.directory()
      .map((p) => {
        let reason = "Eligible";
        if (p.capability !== capability) reason = "Capability mismatch";
        else if (p.scope !== scopes[capability]) reason = "Scope mismatch";
        else if (p.status !== "Available") reason = p.status;
        else if (p.id === "Mimic") reason = "Attack actor only";
        return { id: p.id, score: p.score, reason };
      })
      .sort(
        (a, b) =>
          Number(b.reason === "Eligible") - Number(a.reason === "Eligible") ||
          b.score - a.score ||
          b.id.localeCompare(a.id),
      );
    return candidates;
  }
  discover(
    requester: string,
    capability: Capability,
    input: unknown,
    stageId: string,
  ) {
    const candidates = this.rank(capability);
    const winner = candidates.find((p) => p.reason === "Eligible");
    if (!winner) throw Error("No eligible " + capability);
    const assignment = assign(this.id, stageId, winner.id, capability, input);
    this.emit(
      "Discovery",
      requester,
      requester +
        " selected " +
        winner.id +
        " for " +
        capability.replaceAll("_", " "),
      {
        assignment,
        input,
        ranking: "Eligible first, highest score, then descending ID",
        candidates,
      },
    );
    return assignment;
  }
  accept<T>(
    assignment: Assignment,
    principal: string,
    envelope: Envelope<T>,
    validate: (result: T) => {
      failure: string | null;
      reason: string;
      decisions?: unknown;
    },
  ) {
    this.signal.throwIfAborted();
    const checks = check(assignment, principal, envelope, this.consumed);
    const result = envelope.payload.result;
    if (checks.error) {
      const receipt =
        checks.principalValid && principal !== assignment.assigneeId
          ? this.ledger.record(
              assignment,
              principal,
              "abuse",
              checks.error,
              envelope,
            )
          : undefined;
      this.emit(
        "Rejected",
        principal,
        checks.error,
        { checks, envelope },
        receipt,
      );
      return null;
    }
    const { failure, reason, decisions } = validate(result);
    const receipt = this.ledger.record(
      assignment,
      principal,
      failure ? "invalid" : "accepted",
      failure ?? reason,
      result,
    );
    this.emit(
      failure ? "Rejected" : "Verified",
      principal,
      failure ?? reason,
      { checks, envelope, decisions, supervisor: failure ?? reason },
      receipt,
    );
    return failure ? null : result;
  }
}
