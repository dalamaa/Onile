# Onile — Our house. Your game.

<img src="docs/assets/onile-logo.png" alt="Onile logo" width="280" />

**[Watch the hackathon demo video](https://youtu.be/soIyL0GulhM)** · **[Play on the live website](https://onile-one.vercel.app/)** · **[Try the wallet-free interactive demo](https://onile-one.vercel.app/?demo=1)** · [Follow Onile on X](https://x.com/PlayOnile)

**Live and playable on X Layer mainnet · Free demo credits · Direct wallet settlement when the transaction confirms**

In the Western world, you have the house or the bookmaker. Here in Nigeria, we have Onile.

From local snooker spots to friendly wagers, Onile is a familiar figure in our gaming culture — the one who oversees the game, enforces the rules and settles the outcome. We're bringing that familiar concept on-chain.

But our Onile is different. It doesn't compete against the players. No favourites. No funny business. Just two friends, a game of luck and an impartial referee.

Onile is the impartial house that brings friends together for games of luck. **TapeOut powers the referee logic; X Layer records the result and settles directly to wallets in the confirmed transaction.**

**Luck. The one edge everyone has.** Ever had a friend who beats you at everything? Challenge them at something they can't practise.

[**Play Onile**](https://onile-one.vercel.app/) · [**Try the interactive demo — no wallet required**](https://onile-one.vercel.app/?demo=1)

![Genuine screenshot of the public Onile homepage, showing the two-player arcade artwork and game selection](docs/assets/onile-homepage.png)

| At a glance | Onile |
| --- | --- |
| Category | Peer-to-peer social / Web3 gaming |
| Network | X Layer mainnet · chain ID `196` |
| Status | Live contracts and public website |
| TapeOut | Existing on-chain logic circuits contribute to the authoritative game decision |
| Games | Four games and counting |
| Players | Two friends per match |
| House model | 5% of the pot on wins and forfeits; no fee on draws or refunds |
| Settlement | Direct token payouts in the settlement transaction; no separate withdrawal |
| Hackathon credit | Valueless six-decimal `otUSDT` demo token, claimable from the faucet |
| Judge routes | [Wallet-free simulation](https://onile-one.vercel.app/?demo=1) · [Genuine mainnet play](https://onile-one.vercel.app/) |
| Code | [GitHub repository](https://github.com/dalamaa/Onile) |

## Contents

- [Why Onile](#why-onile)
- [Four games and counting](#four-games-and-counting)
- [How a match works](#how-a-match-works)
- [TapeOut is the referee](#tapeout-is-the-referee)
- [Architecture](#architecture)
- [Live deployment and evidence](#live-deployment-and-evidence)
- [Try it](#try-it)
- [Business model and roadmap](#business-model-and-roadmap)
- [Tests and local development](#tests-and-local-development)
- [Trust boundaries and limitations](#trust-boundaries-and-limitations)

## Why Onile

Skill gaps can make friendly competition one-sided. Informal challenges can end in arguments about rules or payouts; opaque game servers ask players to trust the host. Onile offers simple games of luck, agreed stakes and deadlines, sealed choices, an inspectable referee and a permanent on-chain result. X Layer transfers the pot directly to wallets as part of settlement. **No withdrawal brouhaha.**

The browser makes the experience approachable, but it cannot declare an official winner. The contract records the match, checks the reveals and calls TapeOut's existing circuits to decide ordinary game outcomes. **Luck decides. Onile enforces.**

## Four games and counting

| Game | Player action | Winning rule |
| --- | --- | --- |
| Exact Guess | Secretly pick one number in a displayed ten-number range. | A sole exact match wins; both or neither correct is a draw. |
| Closest Guess | Secretly pick a number from 1 to 100. | Closest to the hidden target wins; equal distances draw. |
| Higher or Lower | Predict above or below 50. | A sole correct prediction wins; target 50 or identical predictions draw. |
| Dice Duel | Commit a readiness marker; players do **not** pick official dice values. | Two separately derived rolls from 1 to 6; higher wins, equal rolls draw. |

Identical player choices draw where applicable. Invalid inputs cannot trigger a winner payout. The complete rules, including timeouts, are in [REFEREE_RULES.md](./REFEREE_RULES.md).

## How a match works

**Challenge → Accept and match the stake → Start → Commit → Wait 60 seconds → Reveal → Record randomness → TapeOut rule evaluation → Settle.** Each on-chain action requires an explicit wallet transaction; settlement is not an unattended background service.

1. Both players connect separate OKX Wallet accounts on X Layer and claim free `otUSDT` credits. Player A approves the token if needed, creates the challenge, and deposits the first stake. The minimum is **0.01 otUSDT** (`10,000` base units).
2. Player B opens the invitation `?ref=<code>`, reviews the immutable game and equal stake, approves if needed, then accepts and deposits. Either player starts the round. The share code reversibly represents a public on-chain match ID; it is **not** a secret or access control.
3. Each player commits a hash of the match ID, round, wallet, game, choice and a random salt. Dice Duel commits a readiness marker, not a chosen roll. No choice can be revealed on-chain before the full **60-second** submission deadline, even if both commitments arrive early. The separate reveal window lasts two minutes; the contract checks each hash preimage.
4. After both reveals, a player records the match-bound demo random seed when its future block is available. The contract derives the target or dice values; another transaction calls TapeOut-backed referee logic and atomically records the outcome and transfers tokens. The result, TapeOut inputs/outputs, rule version, processor, circuit IDs and payout are inspectable in the settlement receipt. **Onile has spoken. Verify for yourself.**

If the opponent never joins, the creator can cancel after ten minutes. A sole submitter or revealer can claim a 5%-fee forfeit after the reveal deadline. If neither player reveals and the funded match is inactive for an hour, either can claim a fee-free refund. A failed referee or unavailable randomness has a separate fee-free refund path after its grace period. Details and eligibility are [specified here](./REFEREE_RULES.md). Ordinary draws return both original stakes with **zero house fee**.

Unrevealed choice salts are kept in that browser's local storage, keyed by chain, match and wallet, so a refresh on the same device can resume. A different device cannot reconstruct an unrevealed salt from the blockchain. **Keep the original browser data until reveal, or risk forfeiture.** Completed matches and their transaction records are recovered from on-chain state, not browser memory.

## TapeOut is the referee

Onile reuses the [existing TapeOut processor](https://www.okx.com/web3/explorer/xlayer/address/0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF) at `0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF`. No new circuit or processor was fabricated. The deployed arcade calls four verified two-input circuits: **#1 AND, #2 OR, #3 NAND and #4 XOR**. Inputs are bit-packed, and every response must be a valid single Boolean byte. The [adapter](./contracts/TapeOutAdapter.sol) and [arcade referee](./contracts/OnileArcade.sol) compose those bits into seven-bit equality and comparison predicates.

| Game | Solidity supplies | Authoritative TapeOut-dependent conditions |
| --- | --- | --- |
| Exact Guess | Valid ten-number range, choices and random target. | Equality of each guess to target, identical-guess check, sole-correct/winner logic. |
| Closest Guess | Input bounds and absolute-distance arithmetic. | Identical guesses, equal distances, seven-bit distance comparison. |
| Higher or Lower | Choice bounds and target. | Target-equals-50, identical picks, target-vs-50 comparison and correctness. |
| Dice Duel | Two contract-derived dice rolls and 1–6 validation. | Equal dice and seven-bit roll comparison. |

All four games use the active Boolean building blocks through composed predicates; this is not a decorative processor call after a JavaScript winner calculation. A test changes the mocked TapeOut output and observes the authoritative result change; another confirms processor failure prevents ordinary settlement and leaves the safe refund path. Circuit **#5 XOR_REF, #6 MAJORITY_3, #10 ANY_OF_3 and #13 TWO_BIT_ADDER** passed the live catalogue tests but are **not** called in gameplay. #4 is preferred over #5 because its verified standalone gas estimate was lower. See the [integration notes](./TAPEOUT_INTEGRATION.md) and [live circuit verification report](./reports/TAPEOUT_VERIFICATION_REPORT.md).

TapeOut evaluates deterministic rules; **it does not generate randomness**. The contract handles authenticated match state, timestamps, escrow, range checks, absolute differences and transfers. If a required TapeOut call fails or returns malformed data, ordinary winner settlement reverts. Forfeits and timeout refunds follow contract state/deadline rules rather than pretending a circuit judged an unplayed round.

## Architecture

```mermaid
flowchart LR
  A[Player A] --> UI[Onile React frontend]
  B[Player B] --> UI
  UI --> W[OKX Wallet approvals]
  W --> C[OnileArcade on X Layer mainnet]
  C --> T[otUSDT demo token / escrow]
  C --> P[Existing TapeOut processor]
  C --> R[On-chain result and events]
  R --> A
  R --> B
  T --> A
  T --> B
```

The frontend is static React/TypeScript/Vite with viem wallet and read-only chain access. `OnileArcade.sol` is the shared two-player state machine; `OnileDemoUSDT.sol` supplies valueless faucet credits. TapeOut evaluates the decisive logic, while the arcade records decisions and executes direct payouts/refunds in the same X Layer transaction. The contract emits `MatchSettled`, `MatchRefunded`, `MatchForfeited`, `RefereeEvaluated` and `TapeOutEvaluation` records as applicable. See [ARCHITECTURE.md](./ARCHITECTURE.md).

## Live deployment and evidence

**X Layer mainnet · chain ID 196.** Read-only RPC checks confirmed nonempty deployed bytecode, successful receipts and live match state. This is **deployed-bytecode evidence**, not a claim that source code is explorer-verified.

| Component | Address / explorer | Genuine deployment transaction |
| --- | --- | --- |
| Onile Arcade | [`0x4fA497006CC9552D28b6BA32e285E1fd7D03859d`](https://www.okx.com/web3/explorer/xlayer/address/0x4fA497006CC9552D28b6BA32e285E1fd7D03859d) | [View deployment](https://www.okx.com/web3/explorer/xlayer/tx/0x93416fc587fb6fd7b3eeb0b5f62d3dfe43393e2078d4313213394de1139f6ee3) |
| Onile demo token | [`0xcBD65969F6F6648A5A5e4736117F679D4e16be09`](https://www.okx.com/web3/explorer/xlayer/address/0xcBD65969F6F6648A5A5e4736117F679D4e16be09) | [View deployment](https://www.okx.com/web3/explorer/xlayer/tx/0x0eb6b01c8e3889e38abc0300b8ae30a6d91ad5775eaba269de0342ef9241c261) |
| Reused TapeOut processor | [`0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF`](https://www.okx.com/web3/explorer/xlayer/address/0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF) | Existing infrastructure; not deployed by Onile |

**Real completed mainnet matches:** [Exact Guess match #2](https://onile-one.vercel.app/?ref=KDLECH43) has a successful [draw settlement transaction](https://www.okx.com/web3/explorer/xlayer/tx/0x06a3784475420764a4e1e4ecae4283cd3674ba14f6d8557970c301d4682e4496). The target was 38; the players revealed 36 and 40. Each received their original 10,000 base units (`0.01 otUSDT`), with **zero commission**. [Closest Guess match #5](https://onile-one.vercel.app/?ref=KDLEJ7JI) has a successful [winning settlement transaction](https://www.okx.com/web3/explorer/xlayer/tx/0x23d690ceed37c8a880993323f3281cb91139aaa70be9cc5ea9cd5f42eeaba62d): target 72, choices 33 and 60, Player B wins. The 20,000-unit pot produced a **19,000-unit winner payout (`0.019 otUSDT`)** and **1,000-unit commission (`0.001 otUSDT`)**. In this test, the winning participant was also the configured treasury/fee recipient, so both token transfers went to the same wallet; the event still records the prize and fee separately. These are valueless demo credits, not monetary winnings. Both challenge references were independently derived from on-chain match IDs. [DEPLOYMENT.md](./DEPLOYMENT.md) contains further deployment evidence and indicative gas.

## Try it

**Option A — instant judge tour:** Open the [wallet-free interactive demo](https://onile-one.vercel.app/?demo=1), select any of the four games and play against the clearly labelled simulated opponent. It has fictional credits and a shorter local countdown. It **does not** connect a wallet, call TapeOut, settle on X Layer or generate a transaction ID.

**Option B — genuine two-player mainnet match:** Open [Onile](https://onile-one.vercel.app/) in two separate OKX Wallet accounts. Switch both to X Layer mainnet, claim free `otUSDT`, and keep a small amount of **OKB for gas** in each wallet. Create a challenge with at least `0.01 otUSDT`; share the invite link; the second player accepts and matches the stake. Start, commit, wait for the 60-second countdown, reveal from the original browsers, then record randomness and settle when eligible. Open the real settlement TXID and **Verify result** to inspect the TapeOut trail. **No purchased USDT is needed.** Every transaction requires wallet approval; an allowance approval may also be needed.

## Business model and roadmap

The deployed contract implements a **5% house commission on the total pot** for wins and forfeits, irrespective of *which* friend wins. Two 50-credit stakes yield a 100-credit pot, 95 credits to the winner and 5 to the house. Draws return both 50-credit stakes; refunds are fee-free. Social invitations, rematches and mobile-first play make the concept repeatable, with room for more luck-based games. **The current valueless-token demonstration earns no monetary revenue and does not support real-money stakes.**

Future commercial work requires production-grade verifiable randomness, further independent security review, applicable regulatory compliance and a smoother wallet transaction flow. More games and any monetary-value stakes are future possibilities, not current capabilities. The Nigerian cultural idea has global social-game appeal; no user, revenue or market-size claims are asserted here.

## Tests and local development

The latest regression run passed **6/6 frontend and referee tests**, **18/18 Foundry contract tests**, **5/5 explicit X Layer mainnet fork tests using the live TapeOut processor**, and the Vite production build. Contract tests cover all four game lifecycles, invalid inputs, premature reveals, draws, forfeits, refunds, fee math, double-settlement prevention, TapeOut output dependency and processor failure. The ordinary `forge test` run includes 5 fork-test functions that short-circuit without a fork; **only the explicit `--fork-url` command proves live-processor execution**. The build has a non-blocking large-chunk warning. None of these tests broadcast transactions. Browser simulations and mocked wallet tests are not proof of the installed OKX extension.

```bash
npm ci
npm test
forge test
forge test --match-contract OnileArcadeForkTest --fork-url https://rpc.xlayer.tech -vv
npm run build
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173/` for the wallet flow or `http://127.0.0.1:5173/?demo=1` for the simulation. `.env.example` lists optional **public** overrides; the checked-in defaults target the existing deployment. Never place secrets in `VITE_` variables. `npm run build` produces static `dist/`; the public frontend is already hosted at [onile-one.vercel.app](https://onile-one.vercel.app/). Query-string routes (`?demo=1`, `?ref=…` and legacy `?match=…`) work on the root URL and survive refreshes. [DEMO_SCRIPT.md](./DEMO_SCRIPT.md) offers a short walkthrough.

## Trust boundaries and limitations

The current `BLOCKHASH_DEMO` source is **demo-grade**. A future block hash and the contract's range-start derivation are not production-grade unpredictable or manipulation-resistant; once the relevant block exists, the target may be knowable before the reveal window closes. TapeOut cannot fix this randomness risk. Commitment secrets are browser-local until reveal; losing that browser data can cause a forfeit. Public challenge references are not private invitations. The site and wallet depend on public RPC availability; transactions, including faucet calls, require OKB gas and explicit approval. Explorer source-code verification and an independent security audit have **not** been established. Onile is not ready for real-money use.

**Luck. The one skill you can't practise. Our house. Your game.**
