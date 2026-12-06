import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { transformSync } from "esbuild";

async function loadTypeScript(path) {
  const source = readFileSync(new URL(path, import.meta.url), "utf8");
  const code = transformSync(source, { loader: "ts", format: "esm" }).code;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
}

const refs = await loadTypeScript("../src/lib/challengeRef.ts");
const secrets = await loadTypeScript("../src/lib/revealStore.ts");

test("challenge references round-trip and do not collide for the first 10,000 on-chain IDs", () => {
  const seen = new Set();
  for (let id = 1n; id <= 10_000n; id++) {
    const ref = refs.challengeRef(id);
    assert.match(ref, /^K[A-Z0-9]{7}$/);
    assert.equal(refs.parseChallengeRef(ref), id);
    assert.equal(seen.has(ref), false);
    seen.add(ref);
  }
  assert.equal(refs.parseChallengeRef("2"), 2n); // Existing numeric links remain valid.
  assert.throws(() => refs.parseChallengeRef("KINVALID?"));
});

test("saved reveal secrets are isolated by chain, match and wallet", () => {
  const memory = new Map();
  globalThis.localStorage = { setItem: (key, value) => memory.set(key, value), getItem: (key) => memory.get(key) ?? null };
  const a = "0x414d8b4f60017f88a70785b4da8238acd8569c29";
  const b = "0x0000000000000000000000000000000000000001";
  const original = { choice: 42, salt: `0x${"ab".repeat(32)}` };
  secrets.saveRevealSecret(196, 2n, a, original);
  assert.deepEqual(secrets.loadRevealSecret(196, 2n, a), original);
  assert.equal(secrets.loadRevealSecret(196, 2n, b), undefined);
  assert.equal(secrets.loadRevealSecret(196, 3n, a), undefined);
  assert.equal(secrets.loadRevealSecret(1952, 2n, a), undefined);
  assert.equal(secrets.revealStorageKey(196, 2n, a.toUpperCase()), secrets.revealStorageKey(196, 2n, a));
});
