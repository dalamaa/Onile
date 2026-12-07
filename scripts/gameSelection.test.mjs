import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { transformSync } from "esbuild";

const source = readFileSync(new URL("../src/lib/gameSelection.ts", import.meta.url), "utf8");
const code = transformSync(source, { loader: "ts", format: "esm" }).code;
const { scrollToGameSelection } = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");

test("homepage challenge CTA scrolls to the existing game selection, without selecting a game", () => {
  assert.match(app, /onClick=\{scrollToGameSelection\}>Challenge a friend/);
  assert.match(app, /className="section-heading" id="game-selection"/);
  assert.doesNotMatch(app, /onClick=\{\(\) => onCreate\("exact"\)\}>Challenge a friend/);
  assert.match(app, /onClick=\{onDemo\}>Try a free demo/);
  assert.match(app, /onClick=\{onJoin\}>Join your friend/);
  assert.match(app, /onClick=\{\(\) => onCreate\(game.key\)\}/);
  assert.match(app, /return params\.get\("ref"\) \|\| params\.get\("match"\)/);
});

test("challenge CTA scrolls smoothly unless reduced motion is requested", () => {
  const calls = [];
  let reduced = false;
  globalThis.document = { getElementById: (id) => {
    assert.equal(id, "game-selection");
    return { scrollIntoView: (options) => calls.push(options) };
  } };
  globalThis.window = { matchMedia: (query) => {
    assert.equal(query, "(prefers-reduced-motion: reduce)");
    return { matches: reduced };
  } };
  scrollToGameSelection();
  reduced = true;
  scrollToGameSelection();
  assert.deepEqual(calls, [
    { behavior: "smooth", block: "start" },
    { behavior: "instant", block: "start" },
  ]);
  delete globalThis.document;
  delete globalThis.window;
});
