# Onile

**How's your luck today?** Our house. Your game.

*Luck decides. Onile enforces.*

Onile is a mobile-first, two-friend vintage arcade for the TapeOut Accelerate hackathon. Luck decides; Onile enforces the agreed rules. Four simple games—Exact Guess, Closest Guess, Higher or Lower, and Dice Duel—let friends compete without years of practice or complex strategy. A player connects OKX Wallet, obtains valueless demo credits, challenges a friend, and the second player joins with the exact on-chain stake. Choices stay sealed through a 60-second submission window. X Layer records the match and settles directly to player wallets; existing TapeOut circuits are the deterministic referee, not the randomness source.

This is a **live X Layer mainnet demonstration using valueless `otUSDT`**, not a real-money wagering product. The `BLOCKHASH_DEMO` randomness path is demonstration-grade, not production-grade fair randomness. Future real-money use would require a production randomness source, security review, and applicable regulatory compliance. Past outcomes do not predict future outcomes or make play a reliable way to earn money.

## The problem and the four games

Friends should not have to trust a game host's private server to decide who won or whether the agreed payout happened. Onile puts escrow, deadlines, the referee result and payment on X Layer. The browser is the interface; TapeOut's existing circuits contribute to the authoritative deterministic decision. Randomness is a separate, explicitly demo-grade mechanism.

| Game | What the players do | Result |
| --- | --- | --- |
| Exact Guess | Each secretly picks one number in a displayed range of ten. | A sole exact guess wins; otherwise draw. |
| Closest Guess | Each secretly picks 1–100. | Closest to a hidden target wins; equal distances draw. |
| Higher or Lower | Each predicts whether a hidden target is above or below 50. | A sole correct prediction wins; equal predictions or a target of 50 draw. |
| Dice Duel | Neither player chooses a value; each gets an independent hidden die roll. | Higher roll wins; equal rolls draw. |

Two players fund equal stakes. The minimum is `0.01 otUSDT`; a successful win or forfeit takes a disclosed 5% commission from the pot, while ordinary draws and refunds take none. For example, two `0.01` stakes form a `0.02` pot; the fee is `0.001` and the winner receives `0.019`. This illustrates a possible future business model, **not actual revenue or permission for real-money play**.

## Verified deployment

| Contract | Address | Deployment transaction |
| --- | --- | --- |
| OnileDemoUSDT | `0xcBD65969F6F6648A5A5e4736117F679D4e16be09` | [View transaction](https://www.okx.com/web3/explorer/xlayer/tx/0x0eb6b01c8e3889e38abc0300b8ae30a6d91ad5775eaba269de0342ef9241c261) |
| OnileArcade | `0x4fA497006CC9552D28b6BA32e285E1fd7D03859d` | [View transaction](https://www.okx.com/web3/explorer/xlayer/tx/0x93416fc587fb6fd7b3eeb0b5f62d3dfe43393e2078d4313213394de1139f6ee3) |
| Existing TapeOut processor | `0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF` | Reused; not deployed by Onile |

Read-only RPC checks on chain 196 confirmed both successful deployment receipts, matching local runtime bytecode (with arcade immutables masked), token and processor wiring, deployer/fee recipient `0x414d8b4f60017f88a70785b4da8238acd8569c29`, 500 basis-point commission, and zero-address demo randomness source. **Explorer source-code verification is separate and has not been established.** On 2026-12-06, `nextMatchId` was `3`; public match 2 was a settled Exact Guess draw. Its real [settlement transaction](https://www.okx.com/web3/explorer/xlayer/tx/0x06a3784475420764a4e1e4ecae4283cd3674ba14f6d8557970c301d4682e4496) emitted `MatchSettled` with target 38, choices 36 and 40, a 20,000-base-unit pot, no fee, and 10,000-base-unit refunds to each player.

## Run locally

```bash
npm ci
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173/` with OKX Wallet. The wallet-free interactive demo is at `http://127.0.0.1:5173/?demo=1`. The checked-in public address defaults point to the existing deployment; `.env.example` documents overrides. For local/fork testing run `npm test`, `forge test`, and `forge test --match-contract OnileArcadeForkTest --fork-url https://rpc.xlayer.tech -vv`. These do not broadcast transactions.

The wallet-free demo is also available from **Try a free demo** on the home page. It uses a simulated opponent, fictional credits, a six-second clock and local referee logic. It does not connect a wallet, call TapeOut, send a transaction or produce a settlement TXID. Select any game, accept the simulated challenge, make a choice where applicable, wait for the reveal and play again. It is a product preview—not evidence of a live result.

## Playing and verifying

1. Each player connects a separate OKX Wallet on X Layer mainnet and calls the public demo-token faucet. A faucet call and every match action require explicit wallet approval and network fees in OKB.
2. Player A chooses one of the four games and a stake of at least `0.01 otUSDT`. Player B opens the `?ref=<reference>` invitation link, reviews the game, challenger, exact stake, pot, fee, payout, and forfeiture terms read from the contract, then accepts or declines. The stake cannot be edited. Existing `?match=<id>` links still work. The eight-character reference reversibly encodes the public on-chain ID; it is not private or access control. Anyone can discover IDs via `getAllMatchIds` and join an unfunded open match. Token approval is requested only if existing allowance is insufficient.
3. Either player starts the round. Both submit one sealed choice; official dice rolls are not player-selected. The contract rejects reveals before the full 60-second deadline. Reveals have a further two-minute window.
4. Once both reveals and the future block are ready, a player records demo randomness and settles. The contract consumes TapeOut evaluations for the ordinary game result. A draw returns original stakes; a winning or forfeiture settlement charges 5% of the pot. Refunds carry no commission.
5. Open the genuine settlement transaction and use **Verify result** to replay the rule evaluation against the TapeOut processor. Completed and in-progress matches are indexed on-chain by wallet; browser storage is only a local aid for an unrevealed commitment's secret salt.

The choice and salt are saved in this browser's local storage under chain ID, match ID, and wallet address, then checked against the on-chain commitment when reopened. This survives refreshes and browser restarts on the same device. **Do not clear site data before revealing.** A different device cannot recover an unrevealed secret from the blockchain; a missed reveal can forfeit the stake. Separate commit and reveal transactions and manual post-deadline reveal remain necessary with the deployed contract and wallet-consent model. Recording randomness and settlement are separate on-chain calls. Invite links, completed results, and settlement records are cross-device.

## Architecture and verification

React, TypeScript and Vite provide a static mobile-first interface; viem reads X Layer and requests explicit OKX Wallet approvals. `OnileDemoUSDT.sol` supplies valueless six-decimal faucet credits. `OnileArcade.sol` stores two-player matches, commitments, deadlines, escrow and terminal results. Its `TapeOutAdapter.sol` composes verified existing processor circuits `#1` AND, `#2` OR, `#3` NAND and `#4` XOR to determine the ordinary game outcome. TapeOut is **not** the randomness source. On-chain `MatchSettled`, `MatchRefunded`, `MatchForfeited` and `TapeOutEvaluation` records make outcomes inspectable; the interface recovers match history from chain state and links genuine receipts to the X Layer explorer.

The exact rules and timeout paths are in [REFEREE_RULES.md](./REFEREE_RULES.md). [TAPEOUT_INTEGRATION.md](./TAPEOUT_INTEGRATION.md) and the [live verification report](./reports/TAPEOUT_VERIFICATION_REPORT.md) document the processor and circuit evidence. [ARCHITECTURE.md](./ARCHITECTURE.md) describes the shared contract and trust boundaries. [DEPLOYMENT.md](./DEPLOYMENT.md) records deployment evidence and indicative gas. [DEMO_SCRIPT.md](./DEMO_SCRIPT.md) provides the judge walkthrough.

## Verified checks and limits

The most recent local regression before publication preparation passed 6/6 frontend/referee tests and 18/18 Foundry tests. An explicit X Layer mainnet fork run passed 5/5 processor lifecycle tests without broadcasting. Run the commands above to reproduce; ordinary `forge test` does not by itself establish a live fork connection. The production Vite build passes, with a non-blocking large-chunk warning.

`BLOCKHASH_DEMO` can become knowable before reveal closes, so players or block producers may have influence; it is **not production-grade fairness**. Reveal choices and salts are retained in that browser's local storage until reveal and are not recoverable on another device. A lost secret can cause a forfeit. Challenge references are reversible public IDs, not access control. Players must individually approve faucet, funding, commitment, reveal, randomness-recording and settlement transactions as applicable; existing allowance can save an approval, but commit and reveal cannot be combined with the deployed architecture. Public RPC availability and wallet compatibility are external dependencies. Explorer source-code verification has not been established. No real-money readiness or security-audit certification is claimed.

## Why this matters

Onile demonstrates consumer-facing reuse of existing TapeOut computation infrastructure, not fabrication revenue. X Layer provides the shared state, inspectable transactions, and atomic payouts; OKX Wallet handles onboarding and transaction approval. A future commercial model could take the disclosed 5% win commission from peer-to-peer social play, regardless of which friend wins, but the current valueless-token demo is not revenue and does not enable real-money operation.

## Roadmap and publication

Before any production or real-money consideration: integrate verifiable on-chain randomness, commission an independent contract/security review, evaluate applicable regulation, and improve recoverability of unrevealed secrets without weakening commitment privacy. These are future work, not hackathon-MVP features.

`npm run build` produces a static `dist/` directory. Invitation links (`?ref=` and legacy `?match=`) and the wallet-free demo (`?demo=1`) are query strings on `/`, so a basic free static host is sufficient. The default RPC, explorer and deployed addresses are public; **never put secrets in `VITE_` variables**, which Vite embeds into browser assets. Keep `.env.local`, Foundry caches, wallet files, raw broadcast data and generated builds out of Git. No public frontend URL is claimed yet.

For the simplest free static publication after approval, run `npm ci` and `npm run build`, sign in to [Netlify Drop](https://app.netlify.com/drop), and drag the **`dist/` folder**, not the repository root, onto the deploy area. The built-in public X Layer configuration needs no environment variables. On the assigned HTTPS domain, check `/`, `/?demo=1`, and a genuine `/?ref=<reference>` link; refresh each URL, connect an existing OKX Wallet on chain 196, and inspect a genuine result's explorer link. This manual upload does not automatically publish future Git commits. Do not upload until public frontend hosting is approved.
