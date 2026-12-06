// A reversible display reference for the public sequential contract ID.
// This is presentation only: it is not an invitation secret or access control.
const MODULUS = 36n ** 7n;
const MULTIPLIER = 104729n; // Coprime with 36, so every supported ID maps uniquely.
const OFFSET = 29591847281n;
const INVERSE = (() => {
  let [a, b] = [MULTIPLIER, MODULUS];
  let [x, y] = [1n, 0n];
  while (b) {
    const q = a / b;
    [a, b] = [b, a - q * b];
    [x, y] = [y, x - q * y];
  }
  return (x % MODULUS + MODULUS) % MODULUS;
})();

export function challengeRef(id: bigint): string {
  if (id < 1n || id >= MODULUS) return id.toString();
  return `K${((id * MULTIPLIER + OFFSET) % MODULUS).toString(36).toUpperCase().padStart(7, "0")}`;
}

export function parseChallengeRef(input: string): bigint {
  const text = input.trim().toUpperCase();
  if (/^[1-9]\d*$/.test(text)) return BigInt(text); // Existing numeric invitations still work.
  if (!/^K[0-9A-Z]{7}$/.test(text)) throw new Error("Enter an eight-character challenge reference or a numeric match ID.");
  let packed = 0n;
  for (const character of text.slice(1)) packed = packed * 36n + BigInt(parseInt(character, 36));
  const id = (((packed - OFFSET + MODULUS) % MODULUS) * INVERSE) % MODULUS;
  if (id === 0n) throw new Error("That challenge reference does not identify a match.");
  return id;
}
