# Onile architecture

Onile is a deliberately small, two-player arcade. The blockchain owns escrow, deadlines, commitments, random-result recording, referee calls, settlement, and history. The browser owns presentation, wallet requests, and local preparation of salts; it never owns the outcome.

```text
OKX Wallet / injected EIP-1193 provider
                 |
           React + Vite UI
                 |
        viem read/write adapter
                 |
 X Layer mainnet (chain 196)
       |                         |
 OnileArcade.sol             TapeOut processor
       |                         |
 OnileDemoUSDT.sol       eval(circuitId, packedBits)
```

## Contract boundaries

- `OnileDemoUSDT.sol`: a faucetable, valueless six-decimal demo ERC-20. It is not USDT and is not suitable for production.
- `OnileArcade.sol`: one shared match engine. It stores match state, holds stakes, verifies commitments, derives the demo random result, composes TapeOut Boolean calls, and pays terminal outcomes.
- Every terminal result is keyed by an on-chain `matchId`. `MatchSettled`, `MatchRefunded`, and `MatchForfeited` include terminal inputs, payout data, rule version, and verification references. A per-player match ID index lets a wallet reload history without local storage.
- Each authoritative TapeOut call emits `TapeOutEvaluation(matchId, circuitId, inputs, outputs)`. The frontend's `Verify result` action reads official state and replays the same rule composition against the recorded processor.
- TapeOut’s existing processor: read-only external circuit evaluation. Onile does not fabricate, mint, upgrade, or modify circuits.

## Fairness boundary

The current no-oracle path is a fixed future X Layer blockhash mixed with the match ID. This is marked `BLOCKHASH_DEMO` in events and the UI. Players commit before the reveal stage, and the target is not stored until after the countdown, but a block producer can influence a blockhash. A production launch should replace this source with an X Layer-compatible VRF or drand-backed verifier whose proof is checked on-chain. No such deployment was verified in this environment.

## TapeOut boundary

The contract does not call TapeOut for decoration. It decomposes equality, comparison, tie detection, and winner selection into TapeOut Boolean calls. Solidity performs only input validation, absolute-distance subtraction, random sampling, and orchestration. Any malformed or failed circuit result blocks ordinary settlement and exposes a safe timeout refund.

## Frontend modes

- **Live mode**: the built-in public address defaults reference the already-deployed mainnet contracts. Wallet writes require user approval. On-chain match state and receipts, not browser memory, determine results and recoverable history.
- **Interactive demo**: a dedicated `?demo=1` route with fictional credits, simulated opponent and local referee logic. It needs no wallet and never claims a TapeOut call or on-chain settlement. The current mainnet build never treats a disconnected wallet as a successful live match.

## Threat model notes

- Commitments bind match, round, player, game, choice, and salt, preventing replay across matches or players.
- State is marked terminal before ERC-20 transfers and guarded against reentrancy.
- No owner can alter a funded match’s game, stake, fee, processor, or circuit IDs.
- TapeOut’s supplied processor is an upgradeability and circuit-mutability risk; the transparency screen links the exact processor and reports the verifier evidence.
- The demo token is intentionally permissionless/faucetable. Never reuse it as a real asset.
