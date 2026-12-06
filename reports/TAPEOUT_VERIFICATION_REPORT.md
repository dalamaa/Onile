# Onile TapeOut verification report

## Result

`VERIFIED_LIVE_RPC`

The generated read-only report was run against `https://rpc.xlayer.tech` on X Layer mainnet, chain ID `196`, at `2026-12-06T03:40:17.594Z`. No transaction was sent.

| Field | Observed value |
| --- | --- |
| Processor | `0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF` |
| Deployed bytecode | `295` bytes |
| Bytecode keccak | `0x57aa306fd0be97087da3534e03398f5ff4efd533b5be4e45a405ce86fa6717d5` |
| `nextId` | `38` |
| Bit packing | LSB-first, verified by all truth-table rows |

## Verified circuits

Every row in the generated JSON report passed.

| ID | Name | I/O | Netlist bytes | Netlist hash | Maximum observed gas |
| ---: | --- | --- | ---: | --- | ---: |
| 1 | AND | 2 → 1 | 14 | `0x04669453a8027de5f595aa0edb7ecde0ceeeeb53fa00d00d726ee64082e46be3` | 51,183 |
| 2 | OR | 2 → 1 | 21 | `0x8dda771dbb33a42f429f036e96cc5709964079be4ac3112a9bee273dd6efbfd4` | 53,826 |
| 3 | NAND | 2 → 1 | 7 | `0x2264f951c081419cda26506f341a82729d2ad2298e55c2d8371ce1a805730479` | 48,805 |
| 4 | XOR | 2 → 1 | 42 | `0x56367821a8d054c1ae479434055f53f2eb35a650436fc6b7c0095ec4b29bd263` | 60,482 |
| 5 | XOR_REF | 2 → 1 | 111 | `0xaf654440443a6fbd0d5d22226905e7468312fe2d7163ecc82edf8501f591dbc3` | 181,181 |
| 6 | MAJORITY_3 | 3 → 1 | 42 | `0xc7a890c6d8ce989698418f1f9f0b6a2963dd2169a26fd809d1e243385edba0c7` | 61,062 |
| 10 | ANY_OF_3 | 3 → 1 | 42 | `0x9bc22ce8810a1c1b0148488bde098201b030bb866e72f1a19b51a9447f985184` | 61,062 |
| 13 | TWO_BIT_ADDER | 4 → 3 | 98 | `0xa55b6548a5cfbe6330332620db416555a014aa00d34f75fb69c7e69c3860018c` | 80,535 |

## Adapter decision

Circuits `#4` and `#5` return the same XOR truth table. Onile uses `#4` as the authoritative XOR circuit because its maximum observed standalone estimate is `60,482` gas, versus `181,181` for `#5`. Circuit `#5` remains documented as a verified reference-composition candidate, not as a hidden dependency.

Circuits `#6`, `#10`, and `#13` were investigated for call reduction. The two three-input predicates do not reduce the binary equality/comparison composition, and the two-bit adder is too narrow for the seven-bit distances used by Closest Guess. No circuit or processor was fabricated.

## Mutability boundary

The report proves the observed bytecode, metadata, netlists, evaluation outputs, and gas estimates at the verification block. EIP-1967 implementation, admin, and beacon slots all read as zero. A byte scan found the `implementation()` selector bytes but no `admin()`, `upgradeTo()`, or `upgradeToAndCall()` selector bytes; selector scans and zero slots are evidence only, not a proof of immutability. The processor and circuit governance boundary remains a production-review item.

## Evidence files

- Machine report: `reports/tapeout-verification.json` (environment-specific and ignored by Git).
- Verifier: `scripts/verify-tapeout.mjs`.
- Reusable contract adapter: `contracts/TapeOutAdapter.sol`.
- Mainnet fork test: `test/OnileArcadeFork.t.sol`.
