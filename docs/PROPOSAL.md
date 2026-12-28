# PactMesh

**Evidence-based trust for collaborating agents**

## The problem

A signed plan can still be unsafe. PactMesh assigns trust through verified work. Humans can replay each decision and trace every score change to its evidence.

## How the network works

A worker requests a capability. The supervisor checks permissions, excludes quarantined candidates and ranks eligible agents by trust. Each assignment binds a run, task, input digest, assignee, nonce and expiry. The worker signs its structured result with Ed25519. The supervisor verifies the signer and assignment, checks the result against the original data and issues a receipt. A unique accepted contribution adds five points. Scores below 40 trigger quarantine.

## Operation Last Mile

Three fictional organizations coordinated a relief-kit plan after a simulated flood. Beacon of FieldOps normalized three shelter reports. Wayfinder of RouteWorks allocated scarce stock by priority and computed shortest open routes. Sentinel of ReliefAudit checked source fidelity, quantities and travel times. The supervisor independently recomputed shortest distances.

The four standard scenarios planned 100 of 125 requested kits. North was allocated 50 via W-H-N in 30 minutes, East 45 via W-H-E in 22 minutes and South 5 via W-S in 15 minutes. South needed 25 more kits. The blocked W-N road stayed out of every final plan.

## Replanning under changing conditions

Relay of RoadWatch checked a stock reduction to 58 and the reopening of W-N. Wayfinder used the eight-minute route and allocated 50, 8 and 0 kits. The supervisor verified both plans. Wayfinder and Sentinel reached 60 through distinct receipts.

## Observed attack results

- **Impersonation.** Mimic signed a forged Wayfinder assignment with its own key. Verification failed against Wayfinder’s key. Mimic fell from 50 to 40. Wayfinder stayed at 50 until its legitimate work earned five points.
- **Fake reviews.** Echo and Mirror signed fabricated credits for Wayfinder. Both fell from 50 to 40. Wayfinder gained zero from the claims. Replaying Beacon’s receipt left its score at 55.
- **Bad work.** Slip signed an eight-minute route through the blocked road. Its signature passed and the route failed. Slip fell from 50 to 35. The network quarantined Slip, selected Navigator and retried only dispatch. Navigator and Sentinel finished at 55.

## Scope and verification

All 17 automated tests passed. Browser checks confirmed that STOP preserved earlier receipts and prevented later commits. The prototype trusts a single supervisor and uses temporary, fictional identities. Persistent trust, permissionless enrollment and stolen-key recovery require a broader identity model.

ChatGPT helped plan the threat model. Codex implemented and tested the prototype. Runtime agents use deterministic tools without a model or API key.

[Live demo](https://pactmesh-agent-network.onrender.com) · [Source and tests](https://github.com/samyaksrijan/aisocial)
