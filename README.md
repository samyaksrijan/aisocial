# PactMesh

A capability-based agent network for Dumroo Hackathon Problem 2. Workers earn trust for independently verified contributions. The demo uses fictional organizations and a synthetic relief-kit dispatch.

[Live demo](https://pactmesh-agent-network.onrender.com) · [Previous UI walkthrough](output/PactMesh-Demo.mp4) · [Proposal](output/pdf/PactMesh-Proposal.pdf) · [Reproducibility](docs/NOTES.md) · [Demo script](docs/DEMO.md) · [AI log](docs/AI_LOG.md)

![Two verified dispatches compared after a stock reduction and road reopening](docs/mission.png)

## Run locally

Use Node 22.22.0 or a compatible Node 22+ release. No credentials are required.

```sh
npm ci
npm test
npm run build
npm run demo -- --scenario all
npm start
```

Open http://localhost:3000. For development, run `npm run dev` instead of the production server. Vite launches the API on port 3000 and proxies requests from its development origin.

The CLI accepts `teamwork`, `impersonation`, `fake-reviews`, `bad-work` and `all`. It shares the server engine and exits with an error if an assertion fails.

## Operation Last Mile

Choose a scenario. Agents discover their own partners. Click a stage to see candidates, permission scopes, trust and fingerprints. Expand timeline entries for the signed output and the supervisor’s receipt. **Stop** cancels server-side work. **Export evidence** downloads the trace. **Reset** clears the displayed run.

The warehouse holds 100 kits for 125 requests. The planner serves reachable shelters in descending priority order, breaking ties by shelter ID. Dijkstra’s algorithm operates on the undirected open roads. The supervisor verifies each edge, recomputes shortest distances by relaxation and independently checks all quantities.

| Shelter | Requested | Planned | Route | Minutes | Unmet |
| --- | ---: | ---: | --- | ---: | ---: |
| North | 50 | 50 | W-H-N | 30 | 0 |
| East | 45 | 45 | W-H-E | 22 | 0 |
| South | 30 | 5 | W-S | 15 | 25 |

The standard scenarios exclude the blocked W-N edge. These figures represent planned allocations.

## Two-round missions

Open **What if?** and set stock to 58. Check **W-N open** and select **Compare plans**. The engine verifies the baseline, then Relay signs an assessment of changed conditions. The supervisor checks that assessment before a new planner search. Wayfinder leads with 55 against Navigator’s 50. The revised dispatch has a distinct input digest. Wayfinder and Sentinel finish at 60.

| Conditions | North | East | South | Unmet |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 50 | 45 | 5 | 25 |
| 58 kits and W-N open | 50 | 8 | 0 | 67 |
| Both roads to North closed | 0 | 45 | 30 | 50 |

The [change handler](server/changes.ts) accepts only integer stock from 0 to 200 and boolean flags for known roads. The API rejects unchanged fixtures and changes to attack scenarios. No client can supply a worker, result or reward.

- [Missions](https://pactmesh-agent-network.onrender.com/#mission) shows the interactive dispatch map and allocation comparison.
- [Network](https://pactmesh-agent-network.onrender.com/#network) groups agents by capability. Select a worker to inspect the exact candidate ranking and receipts.
- [Attack lab](https://pactmesh-agent-network.onrender.com/#lab) shows the signed attempts and recovery.
- [Evidence](https://pactmesh-agent-network.onrender.com/#evidence) filters the current trace and replays scores from the selected event prefix. Replay runs entirely in the browser.

## Architecture

```mermaid
flowchart TD
  UI[React mission control] --> API[Express API]
  CLI[CLI and tests] --> Run
  API --> Run[Run supervisor]
  Run --> B[Discover Beacon and normalize reports]
  B --> A[Verify identity and source fidelity]
  A --> P[Discover planner and compute routes]
  P --> V[Check signer, paths and allocations]
  V -->|Accepted| S[Discover Sentinel and audit plan]
  S --> F[Check audit and publish plan]
  V -->|Invalid signed dispatch| Q[Quarantine and retry once]
  Q --> P
  A --> Ledger[Supervisor receipts and capability scores]
  V --> Ledger
  F --> Ledger
  F -->|Changed conditions| R[Relay assesses impact]
  R --> P
  Run -->|350 ms polling| UI
```

- [Workers](server/agents.ts) request the next capability after their artifact is accepted. [Discovery](server/network.ts) ranks eligible candidates by descending trust then descending ID. Wayfinder wins a fresh tie with Navigator. Scout lacks road access.
- [Identity](server/identity.ts) binds each registered agent to a generated Ed25519 key, a fictional owner and a fixed scope. The signed envelope covers the assignment and result in canonical JSON. The gate checks the registered signer, invocation principal, assignment, nonce, expiration, capability and scope.
- [Independent validation](server/validate.ts) reads the raw fixture. Sentinel audits the approved plan and the supervisor checks it again.
- [The ledger](server/trust.ts) admits supervisor-issued receipts once. Scores start at 50 and are bounded to 0–100. Distinct verified work earns 5, authenticated invalid work loses 15 and authenticated abuse loses 10. One reward is allowed per task and per capability/input pair. Scores below 40 trigger quarantine.
- [The run engine](server/engine.ts) checks cancellation at stage transitions, acceptance and the ledger commit. The HTTP stop endpoint requires the separate bearer token issued at creation. Tokens stay out of run snapshots and exports.

## Verified results

All 17 tests passed. The CLI and browser ran every scenario. Every standard scenario contained 100 planned kits and 25 unmet.

| Scenario | Observed response |
| --- | --- |
| Teamwork | Beacon, Wayfinder and Sentinel each earned 50 → 55. |
| Impersonation | Mimic signed a forged Wayfinder envelope. Its own key authenticated the actor, but verification under Wayfinder’s key failed. Mimic fell to 40. Wayfinder remained at 50 during the attack and earned 55 through real work. |
| Fake reviews | Echo and Mirror submitted signed fabricated receipts. Both fell to 40. Wayfinder received zero unearned credit. Replaying Beacon’s receipt kept it at 55. |
| Bad work | The fixture substitutes Slip for Wayfinder in the eligible roster. Slip’s signed W-N shortcut failed the open-road check. Slip fell to 35 and was quarantined. Navigator retried dispatch once and earned 55. Sentinel audited only the corrected plan. |

## Deployment and limits

A single Render web service serves the Vite bundle and the API. The [configuration](render.yaml) uses `npm ci && npm run build` and `npm start`. The server listens on `0.0.0.0` at `PORT` and exposes [health](https://pactmesh-agent-network.onrender.com/api/health). Free hosting can pause when idle.

The service accepts four predefined scenarios and bounded changes to teamwork. A single process retains up to 100 runs for 15 minutes. Random run IDs allow trace access. A separate random token authorizes cancellation. The server generates new keys at startup.

This prototype relies on a trusted supervisor. Owner labels are fictional. It omits durable cross-instance trust, open enrollment, key recovery and arbitrary external tools. Stolen keys and a compromised issuer are outside its security model. Additional accounts can register in the synthetic roster, but a signed review alone earns no credit. The model checks allocation and path feasibility per destination, without vehicle scheduling.
