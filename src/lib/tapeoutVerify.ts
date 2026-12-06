import { type Address, type Hex, type PublicClient } from "viem";
import { tapeoutAbi } from "./contracts";
import { outcome } from "./referee";

const XOR = 4;
const AND = 1;
const OR = 2;
const NAND = 3;

export type OnchainRefereeInput = {
  game: number;
  choiceA: number;
  choiceB: number;
  rangeStart: number;
  target: number;
  dieA: number;
  dieB: number;
};

async function evalBit(client: PublicClient, processor: Address, circuitId: number, a: boolean, b: boolean) {
  const packed = `0x${((a ? 1 : 0) | (b ? 2 : 0)).toString(16).padStart(2, "0")}` as Hex;
  const raw = await client.readContract({ address: processor, abi: tapeoutAbi, functionName: "eval", args: [BigInt(circuitId), packed] }) as Hex;
  if (!raw || raw.length !== 4) throw new Error(`TapeOut circuit #${circuitId} returned malformed output.`);
  const value = Number.parseInt(raw.slice(2), 16);
  if (value > 1) throw new Error(`TapeOut circuit #${circuitId} returned a non-boolean output.`);
  return value === 1;
}

async function not(client: PublicClient, processor: Address, value: boolean) {
  return evalBit(client, processor, NAND, value, value);
}

async function equal7(client: PublicClient, processor: Address, a: number, b: number) {
  let mismatch = false;
  for (let bit = 0; bit < 7; bit += 1) {
    const aBit = ((a >> bit) & 1) === 1;
    const bBit = ((b >> bit) & 1) === 1;
    const bitMismatch = await evalBit(client, processor, XOR, aBit, bBit);
    mismatch = await evalBit(client, processor, OR, mismatch, bitMismatch);
  }
  return not(client, processor, mismatch);
}

async function lessThan7(client: PublicClient, processor: Address, a: number, b: number) {
  let less = false;
  let equal = true;
  for (let bit = 6; bit >= 0; bit -= 1) {
    const aBit = ((a >> bit) & 1) === 1;
    const bBit = ((b >> bit) & 1) === 1;
    const aLessHere = await evalBit(client, processor, AND, await not(client, processor, aBit), bBit);
    const sameHere = await not(client, processor, await evalBit(client, processor, XOR, aBit, bBit));
    less = await evalBit(client, processor, OR, less, await evalBit(client, processor, AND, equal, aLessHere));
    equal = await evalBit(client, processor, AND, equal, sameHere);
  }
  return less;
}

async function outcomeFromCorrect(client: PublicClient, processor: Address, aCorrect: boolean, bCorrect: boolean, identical: boolean) {
  const bothCorrect = await evalBit(client, processor, AND, aCorrect, bCorrect);
  const eitherCorrect = await evalBit(client, processor, OR, aCorrect, bCorrect);
  const exactlyOne = await evalBit(client, processor, XOR, aCorrect, bCorrect);
  if (identical || bothCorrect || !eitherCorrect || !exactlyOne) return outcome.DRAW;
  return aCorrect ? outcome.PLAYER_A_WINS : outcome.PLAYER_B_WINS;
}

/**
 * Reconstructs the contract's referee inputs and repeats its TapeOut calls
 * against the configured processor. This is intentionally independent of the
 * contract's stored outcome; callers must compare the returned code themselves.
 */
export async function verifyOnTapeOut(client: PublicClient, processor: Address, input: OnchainRefereeInput) {
  if (input.game === 0) {
    if (input.choiceA < input.rangeStart || input.choiceA > input.rangeStart + 9 || input.choiceB < input.rangeStart || input.choiceB > input.rangeStart + 9 || input.target < input.rangeStart || input.target > input.rangeStart + 9) return outcome.INVALID;
    const aCorrect = await equal7(client, processor, input.choiceA, input.target);
    const bCorrect = await equal7(client, processor, input.choiceB, input.target);
    const identical = await equal7(client, processor, input.choiceA, input.choiceB);
    return outcomeFromCorrect(client, processor, aCorrect, bCorrect, identical);
  }
  if (input.game === 1) {
    if (input.choiceA < 1 || input.choiceA > 100 || input.choiceB < 1 || input.choiceB > 100 || input.target < 1 || input.target > 100) return outcome.INVALID;
    const distanceA = Math.abs(input.choiceA - input.target);
    const distanceB = Math.abs(input.choiceB - input.target);
    if (await equal7(client, processor, input.choiceA, input.choiceB) || await equal7(client, processor, distanceA, distanceB)) return outcome.DRAW;
    return await lessThan7(client, processor, distanceA, distanceB) ? outcome.PLAYER_A_WINS : outcome.PLAYER_B_WINS;
  }
  if (input.game === 2) {
    if (![1, 2].includes(input.choiceA) || ![1, 2].includes(input.choiceB) || input.target < 1 || input.target > 100) return outcome.INVALID;
    if (await equal7(client, processor, input.target, 50) || await equal7(client, processor, input.choiceA, input.choiceB)) return outcome.DRAW;
    const targetHigher = await lessThan7(client, processor, 50, input.target);
    const expected = targetHigher ? 1 : 2;
    return outcomeFromCorrect(
      client,
      processor,
      await equal7(client, processor, input.choiceA, expected),
      await equal7(client, processor, input.choiceB, expected),
      false,
    );
  }
  if (input.game === 3) {
    if (input.dieA < 1 || input.dieA > 6 || input.dieB < 1 || input.dieB > 6) return outcome.INVALID;
    if (await equal7(client, processor, input.dieA, input.dieB)) return outcome.DRAW;
    return await lessThan7(client, processor, input.dieA, input.dieB) ? outcome.PLAYER_B_WINS : outcome.PLAYER_A_WINS;
  }
  return outcome.INVALID;
}
