# Existing mainnet deployment and publication

**Do not redeploy.** OnileDemoUSDT and OnileArcade were already deployed by the operator on X Layer mainnet, chain 196, using Foundry. The local `deploy.html` workflow is retained only as an archived operator utility; it is not needed for launch and is excluded from the public build.

| Contract | Address | Successful deployment TXID |
| --- | --- | --- |
| OnileDemoUSDT | `0xcBD65969F6F6648A5A5e4736117F679D4e16be09` | `0x0eb6b01c8e3889e38abc0300b8ae30a6d91ad5775eaba269de0342ef9241c261` |
| OnileArcade | `0x4fA497006CC9552D28b6BA32e285E1fd7D03859d` | `0x93416fc587fb6fd7b3eeb0b5f62d3dfe43393e2078d4313213394de1139f6ee3` |

The deployer and fee recipient are `0x414d8b4f60017f88a70785b4da8238acd8569c29`. Both receipts have status `0x1` at block `77768362`. Live read-only RPC verification found matching deployed runtime bytecode (masking immutable positions for OnileArcade), token `0xcBD...be09`, existing processor `0xB04...93FF`, `commissionBps = 500`, `randomnessSource = 0x000...000`, and `nextMatchId = 1` at the check. Processor bytecode hash was `0x57aa306fd0be97087da3534e03398f5ff4efd533b5be4e45a405ce86fa6717d5`. These checks verify bytecode and configuration, **not explorer source-code verification**; that status is unconfirmed.

Explorer links:

- [Token deployment](https://www.okx.com/web3/explorer/xlayer/tx/0x0eb6b01c8e3889e38abc0300b8ae30a6d91ad5775eaba269de0342ef9241c261)
- [Arcade deployment](https://www.okx.com/web3/explorer/xlayer/tx/0x93416fc587fb6fd7b3eeb0b5f62d3dfe43393e2078d4313213394de1139f6ee3)

## Run and test without new deployment

```bash
npm install
npm run build
npm run dev -- --host 127.0.0.1 --port 5173
npm test
forge test
forge test --match-contract OnileArcadeForkTest --fork-url https://rpc.xlayer.tech -vv
```

The frontend defaults to the deployed addresses. `.env.example` contains only public values. `npm run build` writes static assets to `dist/`; the app uses only a `/` page and `?ref=<reference>` invitation links (legacy `?match=<id>` links still work), so a free static host such as Netlify Drop can serve it without custom route rewrites. Do not upload `dist/` until publication is approved. Hosting account authentication and every mainnet wallet transaction remain operator actions. Do not share a wallet private key, seed phrase, keystore, `.env.local`, Foundry cache, or raw broadcast files.

## Minimum live demonstration actions

Both players need separate X Layer wallets with enough OKB for their own transactions. Each calls `faucet()` on the valueless otUSDT token if needed, approves the exact stake only if existing allowance is insufficient, and completes the match. The interface will not broadcast without explicit wallet confirmation. It should be tested for a win, draw, and timeout if the operator approves the fees. No real-money token is supported.

At the 2026-12-06 live read, `nextMatchId = 3`; match 2 was a confirmed Exact Guess draw with a real [settlement transaction](https://www.okx.com/web3/explorer/xlayer/tx/0x06a3784475420764a4e1e4ecae4283cd3674ba14f6d8557970c301d4682e4496). The `BLOCKHASH_DEMO` randomness path is not production-grade. All existing circuits are reused; circuit fabrication spend is zero.

## Indicative gas from the fork suite

The five live-processor fork tests passed without broadcasting. Test-level gas for isolated local fixtures plus each lifecycle: Exact Guess `2,587,271`; Closest Guess `1,678,279`; Higher or Lower `4,082,648`; Dice Duel `2,790,286`. These are simulation figures, not paid transaction quotes. Wallet quotes can differ. No further mainnet transaction will be initiated by repository commands without the operator's approval.
