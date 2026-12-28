import {
  createHash,
  generateKeyPairSync,
  sign,
  verify,
  randomUUID,
} from "node:crypto";

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    return (
      "{" +
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([key, v]) => JSON.stringify(key) + ":" + canonical(v))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value);
}
export const digest = (value: unknown) =>
  createHash("sha256").update(canonical(value)).digest("hex");
export const scopes = {
  normalize_demand: "reports:read",
  plan_dispatch: "roads:read",
  verify_dispatch: "dispatch:audit",
  assess_impact: "conditions:read",
  review: "claims:submit",
} as const;
export type Capability = keyof typeof scopes;
const roster: [string, string, Capability, string][] = [
  ["Beacon", "FieldOps", "normalize_demand", "reports:read"],
  ["Wayfinder", "RouteWorks", "plan_dispatch", "roads:read"],
  ["Navigator", "TransitLab", "plan_dispatch", "roads:read"],
  ["Sentinel", "ReliefAudit", "verify_dispatch", "dispatch:audit"],
  ["Relay", "RoadWatch", "assess_impact", "conditions:read"],
  ["Scout", "LocalMaps", "plan_dispatch", "reports:read"],
  ["Slip", "Shortcut Labs", "plan_dispatch", "roads:read"],
  ["Mimic", "Shadow Works", "plan_dispatch", "roads:read"],
  ["Echo", "Twin Circle", "review", "claims:submit"],
  ["Mirror", "Twin Circle", "review", "claims:submit"],
];
const keys = new Map<string, ReturnType<typeof generate>>();
function generate() {
  return generateKeyPairSync("ed25519");
}
export const registry = Object.freeze(
  roster.map(([id, owner, capability, scope]) => {
    const pair = generate();
    keys.set(id, pair);
    const fingerprint = createHash("sha256")
      .update(pair.publicKey.export({ type: "spki", format: "der" }))
      .digest("hex");
    return Object.freeze({ id, owner, capability, scope, fingerprint });
  }),
);
export const profile = (id: string) => registry.find((p) => p.id === id)!;
export type Assignment = {
  runId: string;
  stageId: string;
  taskId: string;
  assigneeId: string;
  requiredCapability: Capability;
  inputDigest: string;
  nonce: string;
  expiry: number;
};
export function assign(
  runId: string,
  stageId: string,
  assigneeId: string,
  requiredCapability: Capability,
  input: unknown,
): Assignment {
  return Object.freeze({
    runId,
    stageId,
    assigneeId,
    requiredCapability,
    inputDigest: digest(input),
    taskId: randomUUID(),
    nonce: randomUUID(),
    expiry: Date.now() + 30000,
  });
}
export function seal<T>(principal: string, payload: T) {
  return {
    payload,
    signature: sign(
      null,
      Buffer.from(canonical(payload)),
      keys.get(principal)!.privateKey,
    ).toString("base64"),
  };
}
export type Signed<T> = ReturnType<typeof seal<T>>;
export function authentic<T>(id: string, signed: Signed<T>) {
  const key = keys.get(id)?.publicKey;
  return (
    !!key &&
    verify(
      null,
      Buffer.from(canonical(signed.payload)),
      key,
      Buffer.from(signed.signature, "base64"),
    )
  );
}
export type Envelope<T> = Signed<{ assignment: Assignment; result: T }>;
export function check<T>(
  expected: Assignment,
  principal: string,
  envelope: Envelope<T>,
  consumed: Set<string>,
) {
  const agent = profile(expected.assigneeId);
  const signerValid = authentic(expected.assigneeId, envelope);
  const principalValid = authentic(principal, envelope);
  const evidence = {
    signerValid,
    principalValid,
    expectedSigner: expected.assigneeId,
    principal,
  };
  let error = "";
  if (!signerValid || principal !== expected.assigneeId)
    error = "Signer mismatch for " + expected.assigneeId;
  else if (canonical(expected) !== canonical(envelope.payload.assignment))
    error = "Assignment mismatch";
  else if (
    agent.capability !== expected.requiredCapability ||
    agent.scope !== scopes[expected.requiredCapability]
  )
    error = "Scope or capability mismatch";
  else if (expected.expiry <= Date.now()) error = "Assignment expired";
  else if (consumed.has(expected.nonce)) error = "Nonce replay";
  if (!error) consumed.add(expected.nonce);
  return { ...evidence, error };
}
