import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

// Exercise the exact TypeScript module bundled into production, without a mirrored test implementation.
const source = fs.readFileSync(new URL("../src/lib/resultPresentation.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { resultPresentation, matchViewerRole } = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);

const A = "0xcc7472827108EdcB1115D6cB1059b78Fc59B405f";
const B = "0x414d8b4F60017f88A70785B4Da8238acd8569C29";
const outsider = "0x0000000000000000000000000000000000000001";
const match = { outcome: 1, playerA: A, playerB: B, payoutA: 19000n, payoutB: 0n, resolution: "settled" };

test("actual match #3 shows opposite results to its two participants", () => {
  assert.equal(resultPresentation(match, A).heading, "You win!");
  assert.equal(resultPresentation(match, B).heading, "You lose.");
  assert.equal(resultPresentation(match, A).amount, 19000n);
  assert.equal(resultPresentation(match, B).amount, 19000n);
  assert.equal(resultPresentation(match, A).confirmation, "The settlement sent these winnings directly to your wallet.");
  assert.equal(resultPresentation(match, A, false, true).confirmation, "Your winnings have been sent directly to your wallet.");
  assert.equal(resultPresentation(match, B).viewerWinnerPayout, 0n);
  // In this real match B is also the house fee recipient, but that never makes B the winner.
  assert.equal(resultPresentation(match, B).winnerAddress?.toLowerCase(), A.toLowerCase());
  assert.equal(resultPresentation(match, A).viewerWinnerPayout, 19000n);
  assert.equal(resultPresentation(match, outsider).heading, "Player A wins");
  assert.equal(resultPresentation(match).heading, "Player A wins");
});

test("A/B mapping is case-insensitive and recalculates on account switch or refresh", () => {
  assert.equal(matchViewerRole(A.toLowerCase(), A, B), "A");
  assert.equal(resultPresentation(match, B.toUpperCase()).heading, "You lose.");
  assert.equal(resultPresentation(match, A).heading, "You win!");
  assert.equal(resultPresentation(match, B).heading, "You lose.");
  const reloaded = { ...match };
  assert.equal(resultPresentation(reloaded, A).heading, "You win!");
  assert.equal(resultPresentation(reloaded, B).heading, "You lose.");
});

test("both outcome directions work for every game and historic result", () => {
  for (const game of ["exact", "closest", "higher-lower", "dice"]) {
    for (const outcome of [1, 2]) {
      const result = { ...match, game, outcome, payoutA: outcome === 1 ? 19000n : 0n, payoutB: outcome === 2 ? 19000n : 0n };
      assert.equal(resultPresentation(result, A).heading, outcome === 1 ? "You win!" : "You lose.", game);
      assert.equal(resultPresentation(result, B).heading, outcome === 2 ? "You win!" : "You lose.", game);
      assert.equal(resultPresentation(result, outsider).heading, `Player ${outcome === 1 ? "A" : "B"} wins`, game);
    }
  }
});

test("draws and refunds never identify either player as winner", () => {
  for (const outcome of [0, 1, 2]) {
    const resolution = outcome === 0 ? "settled" : "refunded";
    const result = { ...match, outcome, resolution, stake: 10000n, payoutA: 10000n, payoutB: 10000n };
    for (const viewer of [A, B, outsider, undefined]) {
      assert.equal(resultPresentation(result, viewer).heading, outcome === 0 ? "It's a draw!" : "Refunded");
      assert.equal(resultPresentation(result, viewer).winnerRole, null);
      if (outcome === 0) assert.equal(resultPresentation(result, viewer).amount, 10000n);
    }
  }
  const draw = { ...match, outcome: 0, stake: 10000n, payoutA: 10000n, payoutB: 10000n };
  assert.equal(resultPresentation(draw, A, false, true).confirmation, "Your full stake has been returned to your wallet. No house fee.");
  assert.equal(resultPresentation(draw, B).confirmation, "The settlement returned your full stake to your wallet. No house fee.");
  assert.equal(resultPresentation(draw).confirmation, "Both original stakes were refunded. No house fee.");
});

test("forfeitures identify the actual winning and losing participant", () => {
  for (const outcome of [1, 2]) {
    const result = { ...match, outcome, resolution: "forfeited" };
    assert.equal(resultPresentation(result, A).heading, outcome === 1 ? "You win!" : "You lose.");
    assert.equal(resultPresentation(result, B).heading, outcome === 2 ? "You win!" : "You lose.");
    assert.equal(resultPresentation(result).heading, `Player ${outcome === 1 ? "A" : "B"} wins`);
  }
});

test("local preview treats its visitor as A; invalid never becomes a win", () => {
  assert.equal(resultPresentation({ outcome: 1 }, undefined, true).heading, "You win!");
  assert.equal(resultPresentation({ outcome: 2 }, undefined, true).heading, "You lose.");
  assert.equal(resultPresentation({ outcome: 3 }, A).heading, "Invalid — refund path");
});
