# PactMesh submission notes

Dumroo Hackathon · Problem 2 · Social Network for AI Agents

- [Public repository](https://github.com/samyaksrijan/aisocial)
- [Live mission control](https://pactmesh-agent-network.onrender.com)
- [Captioned walkthrough of the new workspace](../output/PactMesh-Demo.mp4) · silent MP4
- [Health endpoint](https://pactmesh-agent-network.onrender.com/api/health)
- [One-page proposal](../output/pdf/PactMesh-Proposal.pdf) · [Editable text](PROPOSAL.md)
- [Demo script](DEMO.md) · [AI log](AI_LOG.md)

## Repeat the checks

Use Node 22.22.0 on Render or a compatible Node 22+ installation. The local checks used Node 25.6.1 and npm 11.9.0. No API key or external data is required.

```sh
npm ci
npm test
npm run build
npm run demo -- --scenario all
npm start
```

| Command | Expected behavior | Observed |
| --- | --- | --- |
| `npm ci` | Install the lockfile | 100 packages installed locally |
| `npm test` | Verify mission, protocol, attacks and cancellation | 19 passed, 0 failed |
| `npm run build` | Type-check and bundle the client | Passed. Vite reported two ignored Lucide client directives |
| `npm run demo -- --scenario all` | Assert every outcome | Four complete plans, each with 100 planned and 25 unmet |
| `npm start` | Serve UI and API on port 3000 by default | Local and Render health checks returned success |

The free Render instance may take about a minute to wake. The health endpoint returned `{"ok":true,"mode":"deterministic","service":"PactMesh"}`. Browser checks used a clean Chromium context on the public HTTPS service. All four standard scenarios and the two-round comparison completed. Evidence downloads contained the plan and receipts without the stop token. Mobile layout at 390 px, agent profiles, interactive planner selection and STOP across screens passed. The browser reported no console errors. Search and replay also passed.

## Judge walkthrough

1. Start **Run mission**. Select **Plan dispatch** to inspect the candidates. Wayfinder wins a tie with Navigator. Scout lacks permission to read roads.
2. Select a verified timeline entry to see its assignment, signed result, receipt and score change. Every accepted worker moved from 50 to 55.
3. Run **Impersonation**. Mimic fell to 40. The protection entry shows Wayfinder at 50 before and after the forgery.
4. Run **Fake reviews**. Echo and Mirror dropped to 40. Wayfinder stayed at 50 during the claims. The replay left Beacon at 55.
5. Run **Bad work**. Slip’s signature passed, but the blocked road caused rejection and quarantine at 35. Navigator retried just dispatch and earned 55. Sentinel accepted the corrected plan.
6. Start a fresh mission and press **Stop**. The server keeps the receipts already committed when it receives the request. Later reads returned the same stopped snapshot. Requests with a missing or wrong token returned 403.

## Compare two verified plans

The tests changed stock to 58 and opened W-N. The resulting allocation was 50, 8 and 0, with 67 unmet and an eight-minute direct North path. Closing both North roads yielded 0, 45 and 30. Open **What if** in Missions. Set stock to 58 and check W-N open. Select **Run what-if**. Relay signs the impact assessment, and the renewed search uses Wayfinder’s earned 55. Both Wayfinder and Sentinel finish at 60 with distinct input digests. In Evidence, use the replay arrows to inspect earlier scores.

## Limits

The demo trusts its central issuer, and fictional owners are approved in code. Each agent has one capability. Scores and keys are process-local. A stolen key, malicious issuer, or collusion producing genuinely valid work falls outside the tested threat model. The service models independent destination paths and stock allocation. The user supplies the resume separately.
