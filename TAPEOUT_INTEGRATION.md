# Onile TapeOut integration

## Candidate processor

| Field | Value | Status |
| --- | --- | --- |
| Chain | X Layer mainnet, chain ID `196` | Confirmed by OKX docs and public research references |
| Processor | `0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF` | Live read verified on X Layer mainnet, chain `196` |
| Processor bytecode | `295` bytes, keccak `0x57aa306fd0be97087da3534e03398f5ff4efd533b5be4e45a405ce86fa6717d5` | Read-only evidence in the generated report |
| `nextId` | `38` | Live read verified |
| Candidate circuit IDs | `1, 2, 3, 4, 5, 6, 10, 13` | Live metadata, netlists, truth tables, and gas estimates verified |
| Candidate processor ABI | `nextId`, `circuitInfo`, `netlist`, `eval` | Live calls succeeded with the adapter ABI |

The processor address is a circuits ERC-721 contract, not a random-number source. Onile treats TapeOut as deterministic computation only.

## Research references checked

The supplied references are reachable public repositories as of the research pass on 2026-12-06:

- [Cerebr](https://github.com/NetLayerLabs/Cerebr) publishes the candidate X Layer processor address, the circuit catalog, the `eval()` ABI behavior, bit packing, and a fork-verification narrative.
- [circuit-ci](https://github.com/driedsandwich/circuit-ci) is a read-only CI, drift-watching, and public-index project for TapeOut circuits on X Layer. It supports the decision to keep Onile’s verifier read-only and reproducible.
- [tapeout-forge](https://github.com/davieslennox0/tapeout-forge) is a NAND/LATCH optimizer and equivalence-checking project for TapeOut circuits on X Layer. It is useful research tooling, not a dependency of the MVP.
- [TapeOut TAPs](https://github.com/TapeOutProtocol/TAPs) is an active proposals repository. Its circuit and netlist documents are treated as draft protocol material until the deployed processor’s live bytecode and behavior are independently checked.

These repositories are evidence about the ecosystem and tooling, not proof that the supplied address is immutable or that every candidate circuit remains unchanged. The live report proves the observed bytecode and behavior at verification time. It does not prove future immutability: this report did not find an exposed upgradeability method or independently prove proxy/admin storage semantics. Re-run the verifier and inspect the processor before accepting production funds.

## Candidate catalog

| ID | Published label | Published I/O | Intended Onile use |
| ---: | --- | --- | --- |
| 1 | AND Neuron | 2 → 1 | Boolean AND |
| 2 | OR Neuron | 2 → 1 | Boolean OR |
| 3 | Inhibitory Neuron (NAND) | 2 → 1 | Boolean NAND / NOT |
| 4 | The XOR Problem | 2 → 1 | Authoritative direct XOR |
| 5 | The XOR Problem (REF-composed) | 2 → 1 | Verified fallback/catalog entry; not used because it is more expensive |
| 6 | Majority-3 | 3 → 1 | Aggregate predicate / future extension |
| 10 | Any-of-3 Neuron | 3 → 1 | Aggregate predicate / future extension |
| 13 | 2-bit Adder | 4 → 3 | Arithmetic candidate; pin convention must be confirmed live |

The source catalog also records IDs 7–12 and 14–17, and the live processor reports `nextId = 38`, but Onile only depends on the verified candidate set above. No additional existing circuit in the checked set reduces Onile's external call count: `#6` and `#10` require three inputs, while `#13` is only a two-bit adder and cannot replace seven-bit comparison/distance logic. No circuit or processor was fabricated.

## Verified gas comparison and adapter policy

The maximum standalone `eval` estimates recorded by the live report are:

| Circuit | Max gas | Onile policy |
| ---: | ---: | --- |
| `#1` AND | `51,183` | authoritative |
| `#2` OR | `53,826` | authoritative |
| `#3` NAND | `48,805` | authoritative |
| `#4` XOR | `60,482` | authoritative |
| `#5` XOR_REF | `181,181` | verified but unused |
| `#6` MAJORITY_3 | `61,062` | catalogued, not needed |
| `#10` ANY_OF_3 | `61,062` | catalogued, not needed |
| `#13` TWO_BIT_ADDER | `80,535` | catalogued, not wide enough |

The reusable Solidity boundary is `contracts/TapeOutAdapter.sol`. `OnileArcade` emits one `TapeOutEvaluation` trace for every accepted call, including the packed input and one-byte output. A malformed output or processor revert causes the normal settlement to revert; only the safe timeout refund remains available.

## Verification procedure

Run:

```bash
npm install
X_LAYER_RPC_URL=https://rpc.xlayer.tech npm run tapeout:verify
```

The script performs only read-only RPC operations:

1. Read `eth_chainId` and require `196` for mainnet verification.
2. Read deployed bytecode at the processor address.
3. Read `nextId` and `circuitInfo` for every candidate.
4. Read each raw netlist and record its byte length/hash.
5. Run the expected truth table through `eval` with LSB-first bit packing.
6. Compare returned outputs with the expected truth table.
7. Attempt gas estimation for each read-only call and report failures without sending anything.

The output is written to `reports/tapeout-verification.json`, which is ignored because it is environment-specific. A checked-in status snapshot is included at `reports/tapeout-verification.example.json`.

## Remaining verification boundary

The live dependency check is green. The remaining TapeOut limitation is governance, not truth-table behavior: the report records observed bytecode and does not certify that the processor or circuits are immutable forever. The mainnet fork test is included and requires a reachable RPC at run time. A hackathon demo may use the configured address with valueless test tokens; production funds still require a fresh processor mutability review, security review, and a production randomness source.

## Cost boundary

No circuit fabrication, processor creation, tapeout, wallet-opening, or paid transaction is part of this repository’s setup. Existing circuits are read only. Any deployment script requires an explicit operator wallet and an explicit broadcast command.
