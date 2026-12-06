# Onile — three-minute hackathon pitch

## The opening

“How's your luck today? Our house. Your game. That friend who beats you at everything? Challenge them at something they can't practise. Luck decides. Onile enforces.”

## The problem

Small multiplayer games usually rely on a server or on one player to reveal an outcome. That makes the most important moment opaque: who actually won, and did anyone change the rules?

## The product

Onile gives two friends four predominantly luck-based games: Exact Guess, Closest Guess, Higher or Lower, and Dice Duel. The interface is intentionally simple: connect OKX Wallet, obtain valueless demo tokens, create a room, share a link, fund, submit, wait, reveal, settle. No favourites. No funny business. A winning settlement pays directly to the wallet—no withdrawal brouhaha.

## The TapeOut moment

TapeOut is not a decorative API call and it is not pretending to be randomness. The Onile contract composes existing deployed TapeOut circuits for XOR, AND, OR, and NAND. Those outputs drive equality, numerical comparison, tie detection, and winner selection. The settlement receipt records the processor, circuit IDs, rule version, random seed, revealed values, payout, and per-call TapeOut inputs/outputs so a judge can replay the same evaluation.

## The X Layer moment

The match, escrow, commitments, result, fee, refund, and verification events live on X Layer. OKX Wallet is the entry point. The already-deployed demo token has no monetary value. The proposed future commercial model is a disclosed 5% commission on winning matches, regardless of which friend wins; draws and ordinary refunds are fee-free. This is not real-money operation or guaranteed revenue.

## The honesty line

The MVP uses a fixed future blockhash as a clearly labeled demo randomness source because no verified X Layer VRF deployment was available in this environment. A production version would use an on-chain verified VRF or drand-backed proof. We do not claim the demo is production-grade randomness.

## Closing

“TapeOut supplies independently inspectable computation. X Layer supplies shared state and settlement. Onile turns both into a consumer experience that takes seconds to understand. Onile has spoken. Verify for yourself.”
