import { randomUUID } from "node:crypto";
import {
  authentic,
  digest,
  profile,
  seal,
  type Assignment,
  type Signed,
} from "./identity";

const deltas = { accepted: 5, invalid: -15, abuse: -10 };
type Verdict = keyof typeof deltas;
export type Receipt = {
  id: string;
  runId: string;
  taskId: string;
  stageId: string;
  agent: string;
  capability: string;
  fingerprint: string;
  inputDigest: string;
  outputDigest: string;
  verdict: Verdict;
  reason: string;
  before: number;
  after: number;
  delta: number;
};

export class Ledger {
  private entries: Receipt[] = [];
  private issued = new Set<Receipt>();
  private admitted = new Set<string>();
  constructor(private signal: AbortSignal) {}
  score(agent: string) {
    return this.entries
      .filter((r) => r.agent === agent)
      .reduce((score, r) => Math.max(0, Math.min(100, score + r.delta)), 50);
  }
  get receipts() {
    return [...this.entries];
  }

  // Only the supervisor can issue a receipt. A peer signature authenticates the claim, never the work.
  private issue(
    assignment: Assignment,
    agent: string,
    verdict: Verdict,
    reason: string,
    output: unknown,
  ) {
    const { taskId, stageId, runId, inputDigest } = assignment;
    const { capability, fingerprint } = profile(agent);
    const before = this.score(agent);
    const after = Math.max(0, Math.min(100, before + deltas[verdict]));
    const receipt = Object.freeze({
      id: randomUUID(),
      taskId,
      stageId,
      runId,
      inputDigest,
      agent,
      capability,
      fingerprint,
      outputDigest: digest(output),
      verdict,
      reason,
      before,
      after,
      delta: after - before,
    });
    this.issued.add(receipt);
    return receipt;
  }

  admit(receipt: Receipt) {
    this.signal.throwIfAborted();
    if (this.admitted.has(receipt.id)) return "Duplicate receipt";
    if (!this.issued.has(receipt)) return "Missing supervisor issuance";
    if (receipt.before !== this.score(receipt.agent)) return "Stale score";
    if (
      receipt.verdict === "accepted" &&
      this.entries.some(
        (r) =>
          r.verdict === "accepted" &&
          (r.taskId === receipt.taskId ||
            (r.capability === receipt.capability &&
              r.inputDigest === receipt.inputDigest)),
      )
    ) {
      return "Reward already granted for this task or input";
    }
    this.issued.delete(receipt);
    this.admitted.add(receipt.id);
    this.entries.push(receipt);
    return null;
  }

  record(
    assignment: Assignment,
    agent: string,
    verdict: Verdict,
    reason: string,
    output: unknown,
  ) {
    const receipt = this.issue(assignment, agent, verdict, reason, output);
    const rejection = this.admit(receipt);
    if (rejection) throw Error(rejection);
    return receipt;
  }

  review(assignment: Assignment, principal: string, claim: Signed<Receipt>) {
    const target = claim.payload.agent;
    const before = this.score(target);
    if (
      !authentic(principal, claim) ||
      profile(principal).scope !== "claims:submit"
    )
      throw Error("Unauthenticated or unauthorized claim");
    const rejection = this.admit(claim.payload);
    if (!rejection) throw Error("Unexpected peer credit");
    const receipt = this.record(
      assignment,
      principal,
      "abuse",
      rejection,
      claim,
    );
    return {
      receipt,
      claim,
      rejection,
      authenticated: true,
      target,
      before,
      after: this.score(target),
    };
  }
}

export function fabricatedReview(
  principal: string,
  original: Receipt,
  target: string,
) {
  const claim = {
    ...original,
    id: randomUUID(),
    agent: target,
    fingerprint: profile(target).fingerprint,
    taskId: randomUUID(),
  };
  return seal(principal, claim);
}
