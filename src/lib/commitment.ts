import { encodeAbiParameters, keccak256, type Address, type Hex } from "viem";

export function randomSalt(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return `0x${Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("")}` as Hex;
}

export function makeCommitment(matchId: bigint, player: Address, game: number, choice: bigint, salt: Hex): Hex {
  return keccak256(encodeAbiParameters(
    [{ type: "uint256" }, { type: "uint256" }, { type: "address" }, { type: "uint8" }, { type: "uint256" }, { type: "bytes32" }],
    [matchId, 1n, player, game, choice, salt],
  ));
}
