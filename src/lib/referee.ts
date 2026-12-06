export const outcome = {
  DRAW: 0,
  PLAYER_A_WINS: 1,
  PLAYER_B_WINS: 2,
  INVALID: 3,
} as const;

export type GameKey = "exact" | "closest" | "higher-lower" | "dice";

export function demoOutcome(game: GameKey, a: number, b: number, values: { target?: number; rangeStart?: number; dieA?: number; dieB?: number }) {
  if (game === "exact") {
    const start = values.rangeStart ?? 0;
    const target = values.target ?? 0;
    if (a < start || a > start + 9 || b < start || b > start + 9 || target < start || target > start + 9) return outcome.INVALID;
    if (a === b || (a === target) === (b === target)) return outcome.DRAW;
    return a === target ? outcome.PLAYER_A_WINS : outcome.PLAYER_B_WINS;
  }
  if (game === "closest") {
    const target = values.target ?? 0;
    if (a < 1 || a > 100 || b < 1 || b > 100 || target < 1 || target > 100) return outcome.INVALID;
    const da = Math.abs(a - target);
    const db = Math.abs(b - target);
    return a === b || da === db ? outcome.DRAW : da < db ? outcome.PLAYER_A_WINS : outcome.PLAYER_B_WINS;
  }
  if (game === "higher-lower") {
    const target = values.target ?? 0;
    if (![1, 2].includes(a) || ![1, 2].includes(b) || target < 1 || target > 100) return outcome.INVALID;
    if (a === b || target === 50) return outcome.DRAW;
    const expected = target > 50 ? 1 : 2;
    return (a === expected) === (b === expected) ? outcome.DRAW : a === expected ? outcome.PLAYER_A_WINS : outcome.PLAYER_B_WINS;
  }
  const dieA = values.dieA ?? 0;
  const dieB = values.dieB ?? 0;
  if (dieA < 1 || dieA > 6 || dieB < 1 || dieB > 6) return outcome.INVALID;
  return dieA === dieB ? outcome.DRAW : dieA > dieB ? outcome.PLAYER_A_WINS : outcome.PLAYER_B_WINS;
}

export function outcomeLabel(value: number) {
  return value === outcome.PLAYER_A_WINS ? "You win" : value === outcome.PLAYER_B_WINS ? "Opponent wins" : value === outcome.DRAW ? "Draw" : "Invalid — refund path";
}
