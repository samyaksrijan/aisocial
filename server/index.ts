import express from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { resolve } from "node:path";
import { Run } from "./engine";
import { baseline, parseRun } from "./fixture";
import fixture from "../fixtures/mission.json";
import { Network } from "./network";
const preview = new Network(
  "preview",
  "teamwork",
  new AbortController().signal,
);

const app = express();
app.disable("x-powered-by");
app.use("/api", express.json({ limit: "1kb" }));
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
const runs = new Map<string, { run: Run; token: Buffer; expires: number }>();
const ttl = 15 * 60 * 1000;
const limit = 100;
function expire() {
  for (const [id, entry] of runs) {
    if (entry.expires <= Date.now()) {
      entry.run.stop();
      runs.delete(id);
    }
  }
}
setInterval(expire, 30000).unref();
app.get("/api/health", (_req, res) =>
  res.json({ ok: true, mode: "deterministic", service: "PactMesh" }),
);
app.get("/api/network", (_req, res) =>
  res.json({
    fixture,
    baseline,
    agents: preview.directory(),
    eligibility: Object.fromEntries(
      preview
        .directory()
        .map((a) => [
          a.id,
          preview.rank(a.capability).find((c) => c.id === a.id)!.reason,
        ]),
    ),
  }),
);
app.post("/api/runs", (req, res) => {
  const config = parseRun(req.body);
  if (!config) {
    res.status(400).json({ error: "Invalid scenario, stock or road settings" });
    return;
  }
  expire();
  if (runs.size >= limit) {
    res.status(429).json({ error: "Run capacity reached. Try again later." });
    return;
  }
  const run = new Run(config.scenario, config.data);
  const token = randomBytes(32);
  runs.set(run.id, { run, token, expires: Date.now() + ttl });
  res.status(202).json({ run: run.snapshot(), token: token.toString("hex") });
});
app.get("/api/runs/:id", (req, res) => {
  const entry = runs.get(req.params.id);
  if (!entry || entry.expires <= Date.now()) {
    res.status(404).json({ error: "Unknown or expired run" });
    return;
  }
  res.json(entry.run.snapshot());
});
app.post("/api/runs/:id/stop", (req, res) => {
  const entry = runs.get(req.params.id);
  if (!entry || entry.expires <= Date.now()) {
    res.status(404).json({ error: "Unknown or expired run" });
    return;
  }
  const token = Buffer.from(
    req.get("Authorization")?.replace(/^Bearer /, "") ?? "",
    "utf8",
  );
  const expected = Buffer.from(entry.token.toString("hex"));
  if (token.length !== expected.length || !timingSafeEqual(token, expected)) {
    res.status(403).json({ error: "Invalid stop token" });
    return;
  }
  entry.run.stop();
  res.json(entry.run.snapshot());
});
app.use("/api", (_req, res) =>
  res.status(404).json({ error: "Unknown API endpoint" }),
);
app.use(express.static(resolve("dist")));
app.use(
  (
    error: Error & { status?: number },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    res
      .status(error.status === 413 ? 413 : 400)
      .json({ error: "Invalid request body" });
  },
);
const port = Number(process.env.PORT ?? 3000);
app.listen(port, "0.0.0.0", () =>
  console.log("PactMesh listening on port", port),
);
