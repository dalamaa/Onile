export const OUTCOME = Object.freeze({
  DRAW: 0,
  PLAYER_A_WINS: 1,
  PLAYER_B_WINS: 2,
  INVALID: 3,
});

export const GAMES = Object.freeze({
  EXACT: "exact",
  CLOSEST: "closest",
  HIGHER_LOWER: "higher-lower",
  DICE: "dice",
});

const inRange = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;

export function equalGuess(a, b, target) {
  if (!inRange(target, 1, 100) || !inRange(a, 1, 127) || !inRange(b, 1, 127)) {
    return OUTCOME.INVALID;
  }
  const aCorrect = a === target;
  const bCorrect = b === target;
  if (a === b || aCorrect === bCorrect) return OUTCOME.DRAW;
  return aCorrect ? OUTCOME.PLAYER_A_WINS : OUTCOME.PLAYER_B_WINS;
}

export function evaluateReferee(game, a, b, values = {}) {
  if (game === GAMES.EXACT) {
    const { target, rangeStart } = values;
    if (!inRange(rangeStart, 1, 91) || !inRange(target, rangeStart, rangeStart + 9)) {
      return OUTCOME.INVALID;
    }
    if (!inRange(a, rangeStart, rangeStart + 9) || !inRange(b, rangeStart, rangeStart + 9)) {
      return OUTCOME.INVALID;
    }
    return equalGuess(a, b, target);
  }

  if (game === GAMES.CLOSEST) {
    const { target } = values;
    if (!inRange(target, 1, 100) || !inRange(a, 1, 100) || !inRange(b, 1, 100)) {
      return OUTCOME.INVALID;
    }
    if (a === b) return OUTCOME.DRAW;
    const aDistance = Math.abs(a - target);
    const bDistance = Math.abs(b - target);
    if (aDistance === bDistance) return OUTCOME.DRAW;
    return aDistance < bDistance ? OUTCOME.PLAYER_A_WINS : OUTCOME.PLAYER_B_WINS;
  }

  if (game === GAMES.HIGHER_LOWER) {
    const { target } = values;
    if (!inRange(target, 1, 100) || ![1, 2].includes(a) || ![1, 2].includes(b)) {
      return OUTCOME.INVALID;
    }
    if (a === b || target === 50) return OUTCOME.DRAW;
    const expected = target > 50 ? 1 : 2;
    const aCorrect = a === expected;
    const bCorrect = b === expected;
    if (aCorrect === bCorrect) return OUTCOME.DRAW;
    return aCorrect ? OUTCOME.PLAYER_A_WINS : OUTCOME.PLAYER_B_WINS;
  }

  if (game === GAMES.DICE) {
    const { diceA, diceB } = values;
    if (!inRange(diceA, 1, 6) || !inRange(diceB, 1, 6)) return OUTCOME.INVALID;
    if (diceA === diceB) return OUTCOME.DRAW;
    return diceA > diceB ? OUTCOME.PLAYER_A_WINS : OUTCOME.PLAYER_B_WINS;
  }

  return OUTCOME.INVALID;
}

export function outcomeLabel(outcome) {
  return Object.entries(OUTCOME).find(([, value]) => value === outcome)?.[0] ?? "INVALID";
}
