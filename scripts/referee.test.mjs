import test from "node:test";
import assert from "node:assert/strict";
import { GAMES, OUTCOME, evaluateReferee } from "./referee.mjs";

test("Exact Guess validates range and chooses a sole correct player", () => {
  const values = { rangeStart: 41, target: 46 };
  assert.equal(evaluateReferee(GAMES.EXACT, 46, 43, values), OUTCOME.PLAYER_A_WINS);
  assert.equal(evaluateReferee(GAMES.EXACT, 46, 46, values), OUTCOME.DRAW);
  assert.equal(evaluateReferee(GAMES.EXACT, 43, 43, values), OUTCOME.DRAW);
  assert.equal(evaluateReferee(GAMES.EXACT, 43, 44, values), OUTCOME.DRAW);
  assert.equal(evaluateReferee(GAMES.EXACT, 40, 43, values), OUTCOME.INVALID);
});

test("Closest Guess handles exact matches and equal distances", () => {
  const values = { target: 50 };
  assert.equal(evaluateReferee(GAMES.CLOSEST, 50, 75, values), OUTCOME.PLAYER_A_WINS);
  assert.equal(evaluateReferee(GAMES.CLOSEST, 25, 75, values), OUTCOME.DRAW);
  assert.equal(evaluateReferee(GAMES.CLOSEST, 25, 25, values), OUTCOME.DRAW);
  assert.equal(evaluateReferee(GAMES.CLOSEST, 1, 100, { target: 1 }), OUTCOME.PLAYER_A_WINS);
  assert.equal(evaluateReferee(GAMES.CLOSEST, 0, 50, values), OUTCOME.INVALID);
});

test("Higher or Lower draws at the reference and on identical predictions", () => {
  assert.equal(evaluateReferee(GAMES.HIGHER_LOWER, 1, 2, { target: 75 }), OUTCOME.PLAYER_A_WINS);
  assert.equal(evaluateReferee(GAMES.HIGHER_LOWER, 1, 2, { target: 25 }), OUTCOME.PLAYER_B_WINS);
  assert.equal(evaluateReferee(GAMES.HIGHER_LOWER, 1, 2, { target: 50 }), OUTCOME.DRAW);
  assert.equal(evaluateReferee(GAMES.HIGHER_LOWER, 1, 1, { target: 75 }), OUTCOME.DRAW);
  assert.equal(evaluateReferee(GAMES.HIGHER_LOWER, 2, 1, { target: 75 }), OUTCOME.PLAYER_B_WINS);
  assert.equal(evaluateReferee(GAMES.HIGHER_LOWER, 3, 1, { target: 75 }), OUTCOME.INVALID);
});

test("Dice Duel covers all 36 valid pairs and rejects invalid dice", () => {
  for (let a = 1; a <= 6; a += 1) {
    for (let b = 1; b <= 6; b += 1) {
      const expected = a === b ? OUTCOME.DRAW : a > b ? OUTCOME.PLAYER_A_WINS : OUTCOME.PLAYER_B_WINS;
      assert.equal(evaluateReferee(GAMES.DICE, 0, 0, { diceA: a, diceB: b }), expected);
    }
  }
  assert.equal(evaluateReferee(GAMES.DICE, 0, 0, { diceA: 0, diceB: 6 }), OUTCOME.INVALID);
  assert.equal(evaluateReferee(GAMES.DICE, 0, 0, { diceA: 7, diceB: 6 }), OUTCOME.INVALID);
});
