import type { Address, Hex } from "viem";

export type RevealSecret = { choice: number; salt: Hex };

export function revealStorageKey(chainId: number, matchId: bigint, player: Address): string {
  return `onile-reveal-v2:${chainId}:${matchId}:${player.toLowerCase()}`;
}

export function saveRevealSecret(chainId: number, matchId: bigint, player: Address, secret: RevealSecret): void {
  localStorage.setItem(revealStorageKey(chainId, matchId, player), JSON.stringify(secret));
}

export function loadRevealSecret(chainId: number, matchId: bigint, player: Address): RevealSecret | undefined {
  const saved = localStorage.getItem(revealStorageKey(chainId, matchId, player));
  if (!saved) return undefined;
  try {
    const value = JSON.parse(saved) as RevealSecret;
    return Number.isSafeInteger(value.choice) && /^0x[0-9a-fA-F]{64}$/.test(value.salt) ? value : undefined;
  } catch { return undefined; }
}
