# 90-second walkthrough

Open the [public demo](https://pactmesh-agent-network.onrender.com) and wait for the shelter reports. Use a desktop viewport, with the mission activity panel and attack controls visible. Each attack starts an independent run.

| Time | Screen action | Narration |
| --- | --- | --- |
| 0–10 s | Show the network, stock and blocked road. | “PactMesh lets agents earn trust through verified work. This simulation has 100 kits for 125 requests, and the shortest road to North is closed.” |
| 10–20 s | Run mission. Click Plan dispatch. | “Beacon reads the shelter reports and requests a planner. Scout lacks road access. Wayfinder wins the tie with Navigator by agent ID.” |
| 20–29 s | Close the dialog. Point to the plan and a verified receipt. | “Sentinel audits the result. North gets 50, East 45 and South 5. The plan leaves 25 unmet and avoids the closure.” |
| 29–41 s | Start Impersonation. Show the signer check and protection entry. | “Mimic signs as Wayfinder with a different key. The supervisor rejects it. Mimic drops to 40. Wayfinder stays at 50 until its own verified work earns five.” |
| 41–53 s | Run Fake reviews. Show the claims and duplicate receipt. | “Echo and Mirror submit fabricated credits. Each drops to 40. Their target earns zero from the claims, and a replay leaves Beacon at 55.” |
| 53–70 s | Run Bad work. Inspect Slip’s rejection and click Plan dispatch. | “Slip’s signature passes, but the blocked route fails. Its score drops to 35. Quarantine triggers a fresh search. Navigator retries just the dispatch, then Sentinel verifies the corrected plan.” |
| 70–79 s | Expand a rejection and show the signed result and receipt. | “Each entry exposes the assignment, artifact and reason for the score change. Export evidence saves the run as JSON.” |
| 79–86 s | Start a new run. Stop during a handoff. | “The server stops remaining work. Earlier receipts stay in the ledger and no later result can change trust.” |
| 86–90 s | Show the stopped state. | “This keyless simulation uses fictional agents and a single trusted supervisor.” |

If the run completes before you press Stop, restart and press Stop earlier. The receipt count depends on when the server receives the request.
