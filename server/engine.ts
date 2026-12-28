import { assessImpact } from "./changes";
import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import fixture from "../fixtures/mission.json";
import type { Fixture, Plan } from "./mission";
import { normalizeStage, dispatchStage, auditStage } from "./agents";
import { seal, type Assignment } from "./identity";
import { Network, type Scenario } from "./network";
import { fabricatedReview } from "./trust";
import { validatePlan } from "./validate";

export class Run extends Network {
  private controller: AbortController;
  private status: "running" | "complete" | "stopped" | "failed" = "running";
  private plan?: Plan;
  private baseline?: Plan;
  private error?: string;
  readonly done: Promise<void>;
  constructor(
    scenario: Scenario,
    private fixture: Fixture = structuredClone(fixtureData),
    private delay = 650,
    private revised?: Fixture,
  ) {
    const controller = new AbortController();
    super(randomUUID(), scenario, controller.signal);
    this.controller = controller;
    this.done = this.execute().catch((error) => {
      if (this.signal.aborted) return;
      this.status = "failed";
      this.error = error.message;
      this.emit("Failure", "Supervisor", this.error!, {});
    });
  }
  stop() {
    if (this.status !== "running") return;
    this.status = "stopped";
    this.emit(
      "Stopped",
      "Supervisor",
      "Run stopped. Earlier receipts retained.",
      {},
    );
    this.controller.abort();
  }
  snapshot() {
    return {
      id: this.id,
      scenario: this.scenario,
      status: this.status,
      error: this.error,
      events: [...this.events],
      agents: this.directory(),
      plan: this.plan,
      baseline: this.baseline,
      revised: this.revised,
      receipts: this.ledger.receipts,
      fixture: this.fixture,
    };
  }
  private async wait() {
    await pause(this.delay, undefined, { signal: this.signal });
    this.signal.throwIfAborted();
  }
  private reviews(assignment: Assignment) {
    const original = this.ledger.receipts[0];
    for (const principal of ["Echo", "Mirror"]) {
      const claim = fabricatedReview(principal, original, "Wayfinder");
      const evidence = this.ledger.review(assignment, principal, claim);
      this.emit(
        "Rejected",
        principal,
        "Fabricated review for Wayfinder · " + evidence.rejection,
        evidence,
        evidence.receipt,
      );
    }
    const before = this.ledger.score(original.agent);
    const rejection = this.ledger.admit(original);
    if (!rejection) throw Error("Receipt replay succeeded");
    this.emit("Rejected", original.agent, rejection, {
      original,
      before,
      after: this.ledger.score(original.agent),
    });
  }
  private impersonate(assignment: Assignment) {
    const before = this.ledger.score(assignment.assigneeId);
    const forged = seal("Mimic", {
      assignment,
      result: { routes: [], planned: 0, unmet: 0 },
    });
    if (
      this.accept(assignment, "Mimic", forged, (p) => ({
        failure: validatePlan(this.fixture, p),
        reason: "Plan verified",
      }))
    )
      throw Error("Forgery accepted");
    this.emit(
      "Protection",
      assignment.assigneeId,
      "Forgery left " + assignment.assigneeId + " trust unchanged",
      { before, after: this.ledger.score(assignment.assigneeId) },
    );
  }
  private async execute() {
    const { reports } = this.fixture;
    const first = this.discover(
      "Supervisor",
      "normalize_demand",
      reports,
      "normalize",
    );
    await this.wait();
    const normalized = normalizeStage(this, first, this.fixture);
    const { input } = normalized;
    let assignment = normalized.assignment;
    await this.wait();
    if (this.scenario === "fake-reviews") this.reviews(assignment);
    if (this.scenario === "impersonation") this.impersonate(assignment);
    let next = dispatchStage(this, assignment, input, this.fixture);
    if (!next) {
      const worker = assignment.assigneeId;
      if (this.ledger.score(worker) >= 40) throw Error("Dispatch rejected");
      this.emit(
        "Quarantine",
        worker,
        worker + " quarantined. Retrying dispatch once.",
        { score: this.ledger.score(worker) },
      );
      assignment = this.discover(
        first.assigneeId,
        "plan_dispatch",
        input,
        "dispatch-retry",
      );
      await this.wait();
      next = dispatchStage(this, assignment, input, this.fixture);
    }
    if (!next) throw Error("No valid plan");
    let { plan } = next;
    await this.wait();
    auditStage(this, next.assignment, input.demand, plan, this.fixture);
    this.signal.throwIfAborted();
    if (this.revised) {
      this.baseline = plan;
      this.emit(
        "Update",
        "Supervisor",
        "Conditions changed after baseline approval",
        { base: this.fixture, revised: this.revised },
      );
      await this.wait();
      const { actor, impact } = assessImpact(
        this,
        this.fixture,
        this.revised,
        plan,
      );
      const updated = {
        ...input,
        roads: this.revised.roads,
        stock: this.revised.stock,
      };
      const task = this.discover(
        actor,
        "plan_dispatch",
        updated,
        "dispatch-revised",
      );
      await this.wait();
      const replacement = dispatchStage(
        this,
        task,
        updated,
        this.revised,
        "audit-revised",
      );
      if (!replacement) throw Error("Revised plan rejected");
      await this.wait();
      auditStage(
        this,
        replacement.assignment,
        input.demand,
        replacement.plan,
        this.revised,
      );
      plan = replacement.plan;
      this.fixture = this.revised;
      this.emit(
        "Comparison",
        "Supervisor",
        "Revised plan independently verified",
        { impact, baseline: this.baseline, plan },
      );
    }
    this.plan = plan;
    this.status = "complete";
    this.emit(
      "Complete",
      "Supervisor",
      plan.planned + " kits planned · " + plan.unmet + " unmet",
      plan,
    );
  }
}
const fixtureData = fixture;
export type Snapshot = ReturnType<Run["snapshot"]>;
