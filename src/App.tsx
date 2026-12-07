import { useEffect, useMemo, useRef, useState } from "react";
import { formatUnits, parseEventLogs, parseUnits, parseAbiItem, type Address, type Hex } from "viem";
import { arcadeAbi, tokenAbi } from "./lib/contracts";
import { connectInjectedWallet, explorerTx, injectedProvider, isLiveConfigured, onileAddress, publicClient, tapeoutProcessor, tokenAddress, type Clients } from "./lib/chain";
import { makeCommitment, randomSalt } from "./lib/commitment";
import { demoOutcome, outcomeLabel, type GameKey } from "./lib/referee";
import { resultPresentation } from "./lib/resultPresentation";
import { verifyOnTapeOut } from "./lib/tapeoutVerify";
import { GameCover, MascotArt, SceneArt } from "./ArcadeArt";
import { challengeRef, parseChallengeRef } from "./lib/challengeRef";
import { loadRevealSecret, saveRevealSecret } from "./lib/revealStore";
import { InteractiveDemo } from "./InteractiveDemo";
import { scrollToGameSelection } from "./lib/gameSelection";

type Screen = "home" | "create" | "join" | "lobby" | "game" | "results" | "demo";
type HistoryItem = { game: string; outcome: string; code: string; matchId?: bigint; txHash?: Hex; live?: boolean; active?: boolean };
type Result = { outcome: number; target?: number; rangeStart?: number; choiceA?: number; choiceB?: number; revealedA?: boolean; revealedB?: boolean; dieA?: number; dieB?: number; playerA?: string; playerB?: string; game?: number; reason?: string; resolution?: "settled" | "refunded" | "forfeited"; txHash?: string; live?: boolean; fresh?: boolean; matchId?: bigint; stake?: bigint; pot?: bigint; commission?: bigint; payoutA?: bigint; payoutB?: bigint; randomSeed?: string; processorAddress?: string; ruleVersion?: number; verified?: boolean; verificationError?: string };

const matchSettledEvent = parseAbiItem("event MatchSettled(uint256 indexed matchId,uint8 game,uint256 round,address indexed playerA,address indexed playerB,uint256 choiceA,uint256 choiceB,uint256 target,uint256 dieA,uint256 dieB,uint8 outcome,uint256 pot,uint256 commission,uint256 payoutA,uint256 payoutB,bytes32 randomSeed,uint256 randomnessBlock,address processorAddress,uint256 xorCircuit,uint256 andCircuit,uint256 orCircuit,uint256 nandCircuit,uint256 ruleVersion)");
const matchRefundedEvent = parseAbiItem("event MatchRefunded(uint256 indexed matchId,uint8 game,uint256 round,address indexed playerA,address indexed playerB,string reason,uint256 refundA,uint256 refundB,uint256 ruleVersion)");

const games: Array<{ key: GameKey; chainId: number; title: string; short: string; detail: string; accent: string }> = [
  { key: "exact", chainId: 0, title: "Exact Guess", short: "One guess. Ten numbers.", detail: "Pick a number from a range of 10. Guess the hidden number to win.", accent: "mint" },
  { key: "closest", chainId: 1, title: "Closest Guess", short: "One pick. Closest wins.", detail: "Pick a number from 1–100. Closest to the hidden number wins.", accent: "lilac" },
  { key: "higher-lower", chainId: 2, title: "Higher or Lower", short: "Call the side of 50.", detail: "Is the hidden number higher or lower than 50?", accent: "coral" },
  { key: "dice", chainId: 3, title: "Dice Duel", short: "No hands on the dice.", detail: "Roll the dice. Highest number wins.", accent: "gold" },
];
const DEPLOYMENT_BLOCK = 77768362n;
const inviteUrl = (id: bigint) => `${window.location.origin}${window.location.pathname}?ref=${challengeRef(id)}`;
const linkedMatch = () => {
  const params = new URLSearchParams(window.location.search);
  return params.get("ref") || params.get("match");
};

function secureInt(min: number, max: number) {
  const size = max - min + 1;
  const maxUint = 0xffffffff;
  const limit = maxUint - (maxUint % size);
  const bytes = new Uint32Array(1);
  let value = 0;
  do {
    crypto.getRandomValues(bytes);
    value = bytes[0];
  } while (value >= limit);
  return min + (value % size);
}

function shorten(address?: string) {
  return address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "Not connected";
}

function matchObject(value: unknown): Record<string, unknown> {
  if (!Array.isArray(value)) return (value || {}) as Record<string, unknown>;
  const names = ["playerA", "playerB", "game", "phase", "stake", "createdAt", "fundedAt", "submissionDeadline", "revealDeadline", "randomnessBlock", "lastActivity", "commitmentA", "commitmentB", "choiceA", "choiceB", "submittedA", "submittedB", "revealedA", "revealedB", "randomnessRecorded", "randomSeed", "rangeStart", "target", "dieA", "dieB", "outcome", "settledAt"];
  return Object.fromEntries(names.map((name, index) => [name, value[index]]));
}

function faucetErrorMessage(error: unknown, stage: string): string {
  const detail = error as { name?: string; shortMessage?: string; message?: string; code?: number; cause?: unknown };
  const cause = detail?.cause as { name?: string; shortMessage?: string; message?: string; code?: number } | undefined;
  const raw = [detail?.name, detail?.shortMessage, detail?.message, cause?.name, cause?.shortMessage, cause?.message].filter(Boolean).join(" ");
  if (detail?.code === 4001 || cause?.code === 4001 || /user rejected|user denied/i.test(raw)) return "You cancelled the wallet request. No credits were claimed.";
  if (/AccountNotFoundError|Could not find an Account/i.test(raw)) return "No selected wallet account was supplied. Reconnect OKX Wallet and try again.";
  if (/account changed|account or X Layer|selected OKX Wallet/i.test(raw)) return "Your selected OKX account changed. Wait for its balance to load, then try again.";
  if (/chain 196|wrong network|chain mismatch|chain id/i.test(raw)) return "Switch OKX Wallet to X Layer mainnet (chain 196), then try again.";
  if (/insufficient funds/i.test(raw)) return "This account needs a little OKB for the X Layer network fee. No demo credits were claimed.";
  if (/execution reverted|contract function reverted/i.test(raw)) return "The demo-token faucet rejected the read-only simulation. Check the browser console for the contract reason.";
  if (/estimate|gas limit|network fee/i.test(raw)) return "OKX Wallet could not estimate the faucet fee. Check its X Layer network settings; technical details are in the browser console.";
  if (/timeout|fetch failed|failed to fetch|network request|http request failed|connection refused|service unavailable/i.test(raw)) return "The X Layer RPC did not respond to the faucet check. Check your connection and try again.";
  if (stage === "wallet request" && /unknown rpc error|internal json-rpc error/i.test(raw)) return "OKX Wallet could not prepare the faucet request after the X Layer check passed. Check the selected account and network; details are in the browser console.";
  const summary = detail?.shortMessage || cause?.shortMessage || detail?.message?.split("\n")[0];
  return summary ? `Demo-credit claim stopped: ${summary.slice(0, 120)}. Details are in the browser console.` : "Demo-credit claim stopped before wallet approval. Details are in the browser console.";
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [selectedGame, setSelectedGame] = useState<GameKey>("exact");
  const [stake, setStake] = useState("0.01");
  const [joinCode, setJoinCode] = useState("");
  const [joinPreview, setJoinPreview] = useState<Record<string, unknown>>();
  const [matchId, setMatchId] = useState<bigint | null>(null);
  const [matchCode, setMatchCode] = useState("");
  const [wallet, setWallet] = useState<Address>();
  const activeWallet = useRef<Address | undefined>(undefined);
  const [clients, setClients] = useState<Clients>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const messageTimer = useRef<number | undefined>(undefined);
  const [isDemo, setIsDemo] = useState(!isLiveConfigured());
  const [countdown, setCountdown] = useState(8);
  const [committed, setCommitted] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [choice, setChoice] = useState<number | null>(null);
  const [salt, setSalt] = useState<Hex>();
  const [demoRound, setDemoRound] = useState<{ rangeStart: number; target: number; opponent: number; dieA: number; dieB: number }>();
  const [result, setResult] = useState<Result>();
  const currentResult = useRef<Result | undefined>(undefined);
  currentResult.current = result;
  const [liveMatch, setLiveMatch] = useState<Record<string, unknown>>();
  const [tokenBalance, setTokenBalance] = useState<bigint>();
  const [submissionDeadline, setSubmissionDeadline] = useState<number>();
  const [showTransparency, setShowTransparency] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    if (isLiveConfigured()) return [];
    try { return JSON.parse(localStorage.getItem("onile-history") || "[]") as HistoryItem[]; } catch { return []; }
  });

  const currentGame = useMemo(() => games.find((game) => game.key === selectedGame) || games[0], [selectedGame]);
  const liveReady = Boolean(clients?.wallet && wallet && isLiveConfigured() && !isDemo);
  const feeLabel = "5% on wins and forfeits · no fee on draws or refunds";

  async function walletWrite(args: Record<string, unknown>): Promise<Hex> {
    if (!clients?.wallet || !wallet) throw new Error("Connect OKX Wallet first.");
    const [chainId, accounts] = await Promise.all([clients.wallet.getChainId(), clients.wallet.getAddresses()]);
    if (chainId !== 196) throw new Error("Switch OKX Wallet to X Layer mainnet (chain 196) before signing.");
    if (accounts[0]?.toLowerCase() !== wallet.toLowerCase()) throw new Error("Selected OKX Wallet account changed. Wait for Onile to update, then try again.");
    // An injected Viem wallet client has no bound account. Without this, Viem
    // throws AccountNotFoundError before eth_sendTransaction reaches OKX Wallet.
    return clients.wallet.writeContract({ ...args, account: wallet } as never) as Promise<Hex>;
  }

  async function refreshTokenBalance(address: Address) {
    try {
      const balance = await publicClient.readContract({ address: tokenAddress, abi: tokenAbi, functionName: "balanceOf", args: [address] }) as bigint;
      if (activeWallet.current?.toLowerCase() === address.toLowerCase()) setTokenBalance(balance);
    } catch (error) {
      console.warn("[Onile balance refresh after settlement]", error);
    }
  }

  useEffect(() => {
    if (!clients?.wallet) return undefined;
    const provider = injectedProvider();
    if (!provider?.on) return undefined;
    let active = true;
    let updateId = 0;
    const sync = async () => {
      const id = ++updateId;
      try {
        const [chainId, accounts] = await Promise.all([
          provider.request({ method: "eth_chainId" }),
          provider.request({ method: "eth_accounts" }),
        ]);
        if (!active || id !== updateId) return;
        const next = Number(chainId) === 196 ? (accounts as string[])[0] as Address | undefined : undefined;
        activeWallet.current = next;
        setWallet(next);
        setTokenBalance(undefined);
        setHistory([]);
        setMessage("");
        setChoice(null);
        setSalt(undefined);
        setCommitted(false);
        setRevealed(false);
        setLiveMatch(undefined);
        setMatchId(null);
        setJoinPreview(undefined);
        setScreen((current) => current === "results" && currentResult.current?.live ? "results" : "home");
        if (!next) return;
        const balance = await publicClient.readContract({ address: tokenAddress, abi: tokenAbi, functionName: "balanceOf", args: [next] }) as bigint;
        if (!active || id !== updateId) return;
        setTokenBalance(balance);
        void refreshChainHistory(next);
      } catch (error) {
        console.error("[Onile wallet sync]", error);
        if (active && id === updateId) setTokenBalance(undefined);
      }
    };
    const listener = () => { void sync(); };
    provider.on("accountsChanged", listener);
    provider.on("chainChanged", listener);
    return () => {
      active = false;
      provider.removeListener?.("accountsChanged", listener);
      provider.removeListener?.("chainChanged", listener);
    };
  }, [clients]);

  useEffect(() => {
    if (screen !== "game") return undefined;
    const timer = window.setInterval(() => setCountdown((value) => submissionDeadline ? Math.max(0, submissionDeadline - Math.floor(Date.now() / 1000)) : Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [screen, submissionDeadline]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("demo") === "1") { setScreen("demo"); return; }
    const linked = linkedMatch();
    if (linked) { setJoinCode(linked); setScreen("join"); }
  }, []);

  useEffect(() => {
    const linked = linkedMatch();
    if (linked) {
      try { void openMatch(parseChallengeRef(linked)).catch((error) => flash(error instanceof Error ? error.message : "Could not load invitation.")); }
      catch (error) { flash(error instanceof Error ? error.message : "Invalid invitation."); }
    }
  }, [wallet]);

  useEffect(() => {
    if (!wallet || !matchId || !isLiveConfigured() || (screen !== "lobby" && screen !== "game")) return undefined;
    let active = true;
    const update = async () => {
      try {
        const state = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [matchId] }));
        if (!active) return;
        setLiveMatch(state);
        if (screen === "game") {
          const isA = String(state.playerA).toLowerCase() === wallet.toLowerCase();
          setCommitted(Boolean(isA ? state.submittedA : state.submittedB));
          setRevealed(Boolean(isA ? state.revealedA : state.revealedB));
          setSubmissionDeadline(Number(state.submissionDeadline || 0));
        }
        if (Number(state.phase) >= 4) {
          const txHash = await resolutionTx(matchId);
          if (txHash && active) await openOnchainHistory({ game: "", outcome: "", code: challengeRef(matchId), matchId, txHash, live: true });
        } else if (screen === "lobby" && Number(state.phase) >= 1) {
          enterGameplay(matchId, state);
        }
      } catch { /* Keep the current screen; the next poll retries. */ }
    };
    void update();
    const timer = window.setInterval(() => void update(), 5000);
    return () => { active = false; window.clearInterval(timer); };
  }, [wallet, matchId, screen]);

  function flash(text: string, exact = false) {
    const friendly = exact ? text : /user rejected|user denied|rejected the request/i.test(text) ? "Wallet approval was cancelled. Nothing was sent." : /insufficient funds/i.test(text) ? "Not enough OKB for network fees. Add mainnet OKB to this wallet before trying again." : /execution reverted|contract function reverted/i.test(text) ? "The match action was rejected by the on-chain rules. Check the match status and deadline before trying again." : /request arguments|raw call arguments|rpc request|stack trace/i.test(text) || text.length > 180 ? "Your wallet or the X Layer connection could not complete this action. Check your network and try again." : text;
    setMessage(friendly);
    window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setMessage(""), exact ? 8000 : 4200);
  }

  function remember(outcomeValue: number) {
    const next = [{ game: currentGame.title, outcome: outcomeLabel(outcomeValue), code: matchCode || "preview", live: false }, ...history].slice(0, 4);
    setHistory(next);
    if (isDemo) localStorage.setItem("onile-history", JSON.stringify(next));
  }

  async function resolutionTx(id: bigint) {
    if (!isLiveConfigured()) return undefined;
    const state = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [id] }));
    const settledAt = BigInt(state.settledAt as bigint || 0n);
    const cancelledUnfunded = Number(state.phase) === 5 && settledAt === 0n;
    if (settledAt === 0n && !cancelledUnfunded) return undefined;
    const latest = await publicClient.getBlockNumber();
    const findInRange = async (start: bigint, end: bigint) => {
      const [settled, refunded] = await Promise.all([
        publicClient.getLogs({ address: onileAddress, event: matchSettledEvent, args: { matchId: id }, fromBlock: start, toBlock: end }),
        publicClient.getLogs({ address: onileAddress, event: matchRefundedEvent, args: { matchId: id }, fromBlock: start, toBlock: end }),
      ]);
      return [...settled, ...refunded].at(-1)?.transactionHash;
    };
    const recent = await findInRange(latest > 99n ? latest - 99n : 0n, latest);
    if (recent) return recent;
    // Normal settlements often follow the authenticated randomness block soon after.
    // This read-only hint avoids a slow full-chain timestamp search on a shared RPC.
    const randomnessBlock = BigInt(state.randomnessBlock as bigint || 0n);
    if (randomnessBlock > 0n && randomnessBlock < latest) {
      const start = randomnessBlock + 1n;
      const early = await findInRange(start, start + 99n < latest ? start + 99n : latest);
      if (early) return early;
    }
    const firstAt = async (timestamp: bigint) => {
      let low = DEPLOYMENT_BLOCK;
      let high = latest + 1n;
      while (low < high) {
        const mid = (low + high) / 2n;
        const block = await publicClient.getBlock({ blockNumber: mid });
        if (block.timestamp >= timestamp) high = mid;
        else low = mid + 1n;
      }
      return low;
    };
    // Deployed cancelUnfunded emits MatchRefunded but does not write settledAt.
    // Its earliest valid time is creation + the ten-minute join window.
    const from = await firstAt(cancelledUnfunded ? BigInt(state.createdAt as bigint) + 600n : settledAt);
    const after = cancelledUnfunded ? latest + 1n : await firstAt(settledAt + 1n);
    for (let start = from; start < after; start += 100n) {
      const end = start + 99n < after ? start + 99n : after - 1n;
      const found = await findInRange(start, end);
      if (found) return found;
    }
    return undefined;
  }

  async function refreshChainHistory(address: Address) {
    if (!isLiveConfigured()) return;
    try {
      const ids = await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getPlayerMatchIds", args: [address] }) as bigint[];
      const items = await Promise.all(ids.slice(-8).reverse().map(async (id) => {
        const state = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [id] }));
        const phase = Number(state.phase || 0);
        const txHash = phase >= 4 ? await resolutionTx(id) : undefined;
        const presentation = resultPresentation({ outcome: Number(state.outcome || 0), playerA: String(state.playerA), playerB: String(state.playerB), resolution: phase === 5 || phase === 6 ? "refunded" : phase === 7 ? "forfeited" : "settled" }, address);
        return { game: games[Number(state.game || 0)]?.title || "Onile game", outcome: phase < 4 ? "In progress" : presentation.heading, code: challengeRef(id), matchId: id, txHash, live: true, active: phase < 4 } satisfies HistoryItem;
      }));
      if (activeWallet.current?.toLowerCase() === address.toLowerCase()) setHistory(items.filter(Boolean) as HistoryItem[]);
    } catch (error) {
      flash(error instanceof Error ? `History unavailable: ${error.message}` : "On-chain history unavailable.");
    }
  }

  async function openOnchainHistory(item: HistoryItem, fresh = false) {
    if (!item.matchId || !item.live) return;
    try {
      const state = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [item.matchId] }));
      const game = games[Number(state.game || 0)] || games[0];
      setSelectedGame(game.key);
      setMatchId(item.matchId);
      setMatchCode(challengeRef(item.matchId));
      const settlement = item.txHash ? await publicClient.getTransactionReceipt({ hash: item.txHash }) : undefined;
      if (!settlement || settlement.status !== "success") throw new Error("Resolution receipt is unavailable or failed.");
      const contractLogs = settlement.logs.filter((log) => log.address.toLowerCase() === onileAddress.toLowerCase());
      const logs = parseEventLogs({ abi: arcadeAbi, logs: contractLogs, eventName: "MatchSettled" });
      const refunds = parseEventLogs({ abi: arcadeAbi, logs: contractLogs, eventName: "MatchRefunded" });
      const forfeits = parseEventLogs({ abi: arcadeAbi, logs: contractLogs, eventName: "MatchForfeited" });
      const details = logs[0]?.args as { matchId?: bigint; outcome?: number; playerA?: Address; playerB?: Address; pot?: bigint; commission?: bigint; payoutA?: bigint; payoutB?: bigint; processorAddress?: Address; randomSeed?: Hex; ruleVersion?: bigint } | undefined;
      const refund = refunds[0]?.args as { reason?: string; refundA?: bigint; refundB?: bigint; ruleVersion?: bigint } | undefined;
      const rawForfeit = forfeits[0]?.args as { reason?: string } | undefined;
      const forfeit = rawForfeit ? { reason: `${rawForfeit.reason || "forfeit"}; ${game.key === "dice" ? "official rolls not generated" : `revealed values: A ${state.revealedA ? state.choiceA : "not revealed"}, B ${state.revealedB ? state.choiceB : "not revealed"}`}` } : undefined;
      if (!details && !refund) throw new Error("Resolution receipt contains no Onile settlement or refund event.");
      if (details && (details.matchId !== item.matchId || Number(details.outcome) !== Number(state.outcome) || details.playerA?.toLowerCase() !== String(state.playerA).toLowerCase() || details.playerB?.toLowerCase() !== String(state.playerB).toLowerCase())) throw new Error("Settlement event does not match the authoritative on-chain match.");
      setResult({ matchId: item.matchId, outcome: Number(state.outcome), target: Number(state.target), rangeStart: Number(state.rangeStart), choiceA: Number(state.choiceA), choiceB: Number(state.choiceB), revealedA: Boolean(state.revealedA), revealedB: Boolean(state.revealedB), dieA: Number(state.dieA), dieB: Number(state.dieB), playerA: String(state.playerA), playerB: String(state.playerB), game: Number(state.game), resolution: refund ? "refunded" : forfeit ? "forfeited" : "settled", reason: refund?.reason || forfeit?.reason, txHash: item.txHash, live: true, fresh, stake: state.stake as bigint, pot: details?.pot ?? (refund ? (refund.refundA || 0n) + (refund.refundB || 0n) : undefined), commission: details?.commission ?? 0n, payoutA: details?.payoutA ?? refund?.refundA, payoutB: details?.payoutB ?? refund?.refundB, processorAddress: details?.processorAddress, randomSeed: details?.randomSeed, ruleVersion: Number(details?.ruleVersion ?? refund?.ruleVersion ?? 0n) });
      if (wallet) void refreshTokenBalance(wallet);
      setScreen("results");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Could not load the on-chain result.");
    }
  }

  async function verifyResult() {
    if (!result?.live || !result.matchId) {
      flash("Preview results do not have an on-chain referee to verify.");
      return;
    }
    setBusy(true);
    try {
      const state = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [result.matchId] }));
      const processorAddress = await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "processor" }) as Address;
      const expected = await verifyOnTapeOut(publicClient, processorAddress, {
        game: Number(state.game),
        choiceA: Number(state.choiceA),
        choiceB: Number(state.choiceB),
        rangeStart: Number(state.rangeStart),
        target: Number(state.target),
        dieA: Number(state.dieA),
        dieB: Number(state.dieB),
      });
      const official = Number(state.outcome);
      setResult({ ...result, processorAddress, verified: expected === official, verificationError: expected === official ? undefined : `TapeOut recomputed ${expected}, contract stored ${official}.` });
      flash(expected === official ? "Verified: the processor reproduced the on-chain outcome." : "Verification mismatch — do not treat this result as verified.");
    } catch (error) {
      setResult({ ...result, verified: false, verificationError: error instanceof Error ? error.message : "Independent TapeOut verification failed." });
      flash("Independent TapeOut verification failed.");
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    try {
      const connection = await connectInjectedWallet();
      activeWallet.current = connection.address;
      setWallet(connection.address);
      setClients({ publicClient, wallet: connection.wallet });
      setIsDemo(false);
      setTokenBalance(undefined);
      setHistory([]);
      const balance = await publicClient.readContract({ address: tokenAddress, abi: tokenAbi, functionName: "balanceOf", args: [connection.address] }) as bigint;
      if (activeWallet.current?.toLowerCase() === connection.address.toLowerCase()) setTokenBalance(balance);
      void refreshChainHistory(connection.address);
      flash(`Connected ${shorten(connection.address)} on X Layer. Everybody ready?`);
    } catch (error) {
      flash(error instanceof Error ? error.message : "Wallet connection failed.");
    }
  }

  function disconnect() {
    activeWallet.current = undefined;
    setWallet(undefined);
    setClients(undefined);
    setTokenBalance(undefined);
    setHistory([]);
    setChoice(null);
    setSalt(undefined);
    setCommitted(false);
    setRevealed(false);
    setLiveMatch(undefined);
    setMatchId(null);
    setJoinPreview(undefined);
    setScreen("home");
    window.history.replaceState({}, "", window.location.pathname);
    flash("Disconnected from Onile. Your OKX Wallet remains installed and can reconnect anytime.");
  }

  async function claimDemoTokens() {
    if (!wallet) { flash("Connect OKX Wallet first."); return; }
    const account = wallet;
    let stage = "RPC chain check";
    setBusy(true);
    try {
      const rpcChainId = await publicClient.getChainId();
      if (rpcChainId !== 196) throw new Error(`X Layer RPC returned chain ${rpcChainId}, not 196.`);
      stage = "faucet simulation";
      await publicClient.simulateContract({ address: tokenAddress, abi: tokenAbi, functionName: "faucet", account });
      stage = "gas estimation";
      const estimatedGas = await publicClient.estimateContractGas({ address: tokenAddress, abi: tokenAbi, functionName: "faucet", account });
      console.info("[Onile faucet preflight]", { account, tokenAddress, rpcChainId, estimatedGas: estimatedGas.toString() });
      stage = "wallet request";
      const hash = await walletWrite({ address: tokenAddress, abi: tokenAbi, functionName: "faucet", args: [] });
      stage = "transaction confirmation";
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error(`Demo-token faucet failed: ${explorerTx(hash)}`);
      const balance = await publicClient.readContract({ address: tokenAddress, abi: tokenAbi, functionName: "balanceOf", args: [account] }) as bigint;
      if (activeWallet.current?.toLowerCase() === account.toLowerCase()) setTokenBalance(balance);
      flash("Free demo credits received. Your wallet transaction is confirmed.");
    } catch (error) {
      console.error("[Onile faucet claim failed]", { stage, account, tokenAddress, error });
      flash(faucetErrorMessage(error, stage), true);
    }
    finally { setBusy(false); }
  }

  async function openMatch(id: bigint) {
    const state = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [id] }));
    if (!state.playerA || state.playerA === "0x0000000000000000000000000000000000000000") throw new Error("Match not found on X Layer.");
    setMatchId(id);
    setMatchCode(challengeRef(id));
    window.history.replaceState({}, "", inviteUrl(id));
    setLiveMatch(state);
    setStake(formatUnits(state.stake as bigint, 6));
    setSelectedGame(games[Number(state.game)]?.key || "exact");
    const phase = Number(state.phase);
    if (phase >= 4) {
      const txHash = await resolutionTx(id);
      if (txHash) await openOnchainHistory({ game: "", outcome: "", code: challengeRef(id), matchId: id, txHash, live: true });
      else throw new Error("Match is complete but its resolution transaction could not be loaded.");
    } else if (phase === 0 && wallet?.toLowerCase() !== String(state.playerA).toLowerCase() && state.playerB === "0x0000000000000000000000000000000000000000") {
      setJoinCode(challengeRef(id));
      const feeBps = await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "commissionBps" });
      setJoinPreview({ ...state, feeBps });
      setScreen("join");
    } else if (phase === 0 && wallet && [String(state.playerA).toLowerCase(), String(state.playerB).toLowerCase()].includes(wallet.toLowerCase())) setScreen("lobby");
    else if (phase === 0) { setJoinPreview(undefined); setJoinCode(challengeRef(id)); setScreen("join"); flash("This challenge is already funded by two players. You cannot join it."); }
    else if (wallet && [String(state.playerA).toLowerCase(), String(state.playerB).toLowerCase()].includes(wallet.toLowerCase())) enterGameplay(id, state);
    else { setJoinPreview(undefined); setScreen("join"); flash("This challenge already started. Connect a participating wallet to continue."); }
  }

  function enterGameplay(id: bigint, state: Record<string, unknown>) {
    const game = games[Number(state.game)] || games[0];
    const rangeStart = Number(state.rangeStart || 0);
    const deadline = Number(state.submissionDeadline || 0);
    setMatchId(id);
    setMatchCode(challengeRef(id));
    setSelectedGame(game.key);
    setSubmissionDeadline(deadline);
    setDemoRound({ rangeStart, target: 0, opponent: 0, dieA: 0, dieB: 0 });
    setCountdown(Math.max(0, deadline - Math.floor(Date.now() / 1000)));
    const secret = wallet ? loadRevealSecret(196, id, wallet) : undefined;
    const isA = String(state.playerA).toLowerCase() === wallet?.toLowerCase();
    const onchainCommitment = String(isA ? state.commitmentA : state.commitmentB).toLowerCase();
    const validSecret = secret && wallet && makeCommitment(id, wallet, game.chainId, BigInt(secret.choice), secret.salt).toLowerCase() === onchainCommitment ? secret : undefined;
    setChoice(validSecret?.choice ?? (game.key === "exact" ? rangeStart : game.key === "closest" ? 50 : game.key === "higher-lower" ? 1 : 0));
    setSalt(validSecret?.salt);
    const playerA = String(state.playerA).toLowerCase() === wallet?.toLowerCase();
    setCommitted(Boolean(playerA ? state.submittedA : state.submittedB));
    setRevealed(Boolean(playerA ? state.revealedA : state.revealedB));
    setScreen("game");
  }

  function openCreate(game: GameKey) {
    setIsDemo(false);
    setSelectedGame(game);
    setScreen("create");
  }

  function openDemo() {
    window.history.replaceState({}, "", `${window.location.pathname}?demo=1`);
    setScreen("demo");
  }

  function closeDemo() {
    window.history.replaceState({}, "", window.location.pathname);
    setScreen("home");
  }

  function startDemoLobby() {
    setIsDemo(true);
    setMatchCode(`ONI-${secureInt(1000, 9999)}`);
    setMatchId(42n);
    setScreen("lobby");
    flash("Demo room ready. Nothing has been sent to a chain.");
  }

  async function ensureAllowance(amount: bigint) {
    if (!wallet) throw new Error("Connect OKX Wallet first.");
    const current = await publicClient.readContract({ address: tokenAddress, abi: tokenAbi, functionName: "allowance", args: [wallet, onileAddress] }) as bigint;
    if (current >= amount) return;
    const approval = await walletWrite({ address: tokenAddress, abi: tokenAbi, functionName: "approve", args: [onileAddress, amount] });
    if ((await publicClient.waitForTransactionReceipt({ hash: approval })).status !== "success") throw new Error("Token approval failed.");
  }

  async function previewChallenge() {
    setBusy(true);
    try {
      const id = parseChallengeRef(joinCode);
      const state = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [id] }));
      if (!state.playerA || state.playerA === "0x0000000000000000000000000000000000000000") throw new Error("Challenge not found on X Layer.");
      if (Number(state.phase) !== 0 || state.playerB !== "0x0000000000000000000000000000000000000000") throw new Error("This challenge is no longer open for joining.");
      const feeBps = await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "commissionBps" });
      setJoinPreview({ ...state, feeBps });
      setMatchId(id);
      setSelectedGame(games[Number(state.game)]?.key || "exact");
    } catch (error) {
      setJoinPreview(undefined);
      flash(error instanceof Error ? error.message : "Could not load challenge terms.");
    } finally { setBusy(false); }
  }

  async function createLiveMatch() {
    if (!clients?.wallet || !wallet) throw new Error("Connect a wallet first.");
    const amount = parseUnits(stake, 6);
    if (amount < 10_000n) throw new Error("Minimum stake is 0.01 demo credits.");
    const balance = await publicClient.readContract({ address: tokenAddress, abi: tokenAbi, functionName: "balanceOf", args: [wallet] }) as bigint;
    if (balance < amount) throw new Error("Not enough demo credits. Get free demo credits first.");
    await ensureAllowance(amount);
    const hash = await walletWrite({ address: onileAddress, abi: arcadeAbi, functionName: "createMatch", args: [currentGame.chainId, amount] });
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error(`Match creation failed: ${explorerTx(hash)}`);
    const logs = parseEventLogs({ abi: arcadeAbi, logs: receipt.logs, eventName: "MatchCreated" });
    const id = (logs[0]?.args as { matchId?: bigint } | undefined)?.matchId;
    if (!id) throw new Error("Match was created but the MatchCreated event was not found.");
    setMatchId(id);
    setMatchCode(challengeRef(id));
    setLiveMatch(matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [id] })));
    window.history.replaceState({}, "", inviteUrl(id));
    setScreen("lobby");
    flash(`Challenge ${challengeRef(id)} created. Share the reference.`);
  }

  async function handleCreate() {
    setBusy(true);
    try {
      if (liveReady) await createLiveMatch();
      else if (isDemo) startDemoLobby();
      else throw new Error("Connect OKX Wallet on X Layer before creating a live match.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Could not create the match.");
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin() {
    setBusy(true);
    try {
      if (liveReady) {
        if (!clients?.wallet || !wallet) throw new Error("Connect a wallet first.");
        const id = parseChallengeRef(joinCode);
        if (!joinPreview || matchId !== id) throw new Error("Review the challenge terms before accepting.");
        const state = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [id] }));
        if (Number(state.phase) !== 0 || state.playerB !== "0x0000000000000000000000000000000000000000") throw new Error("This match is no longer open for joining.");
        if (String(state.playerA).toLowerCase() === wallet.toLowerCase()) throw new Error("A second wallet must join this match.");
        const amount = state.stake as bigint;
        const balance = await publicClient.readContract({ address: tokenAddress, abi: tokenAbi, functionName: "balanceOf", args: [wallet] }) as bigint;
        if (balance < amount) throw new Error("Not enough demo credits. Get free demo credits first.");
        await ensureAllowance(amount);
        const hash = await walletWrite({ address: onileAddress, abi: arcadeAbi, functionName: "joinMatch", args: [id] });
        if ((await publicClient.waitForTransactionReceipt({ hash })).status !== "success") throw new Error(`Join failed: ${explorerTx(hash)}`);
        const joined = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [id] }));
        const joinedGame = games[Number(joined.game || 0)];
        if (joinedGame) setSelectedGame(joinedGame.key);
        setLiveMatch(joined);
        setMatchId(id);
        setMatchCode(challengeRef(id));
        setStake(formatUnits(amount, 6));
        window.history.replaceState({}, "", inviteUrl(id));
        setScreen("lobby");
        flash("You joined. Both stakes are now held by Onile.");
      } else if (isDemo) {
        setMatchCode(joinCode || "ONI-2026");
        setMatchId(42n);
        setScreen("lobby");
        flash("Demo room joined. Nothing has been sent to a chain.");
      } else throw new Error("Connect OKX Wallet to join a live match.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Could not join the match.");
    } finally {
      setBusy(false);
    }
  }

  async function startRound() {
    setBusy(true);
    try {
      if (liveReady && clients?.wallet && matchId !== null) {
        const before = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [matchId] }));
        if (Number(before.phase) === 0) {
          if (before.playerB === "0x0000000000000000000000000000000000000000") throw new Error("Your friend has not funded this match yet.");
          const hash = await walletWrite({ address: onileAddress, abi: arcadeAbi, functionName: "startMatch", args: [matchId] });
          if ((await publicClient.waitForTransactionReceipt({ hash })).status !== "success") throw new Error(`Round start failed: ${explorerTx(hash)}`);
        }
        const data = await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [matchId] });
        const state = matchObject(data);
        setLiveMatch(state);
        enterGameplay(matchId, state);
        return;
      }
      const rangeStart = selectedGame === "exact" ? secureInt(1, 91) : 0;
      const target = selectedGame === "exact" ? rangeStart + secureInt(0, 9) : secureInt(1, 100);
      const opponent = selectedGame === "exact" ? rangeStart + secureInt(0, 9) : selectedGame === "higher-lower" ? secureInt(1, 2) : selectedGame === "closest" ? secureInt(1, 100) : 0;
      setDemoRound({ rangeStart, target, opponent, dieA: secureInt(1, 6), dieB: secureInt(1, 6) });
      setChoice(selectedGame === "exact" ? rangeStart : selectedGame === "closest" ? 50 : selectedGame === "higher-lower" ? 1 : 0);
      setCommitted(false);
      setRevealed(false);
      setSalt(undefined);
      setCountdown(isDemo ? 8 : 60);
      setSubmissionDeadline(undefined);
      setScreen("game");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Could not start the round.");
    } finally {
      setBusy(false);
    }
  }

  async function commitChoice() {
    if (choice === null || matchId === null || committed) return;
    setBusy(true);
    try {
      if (selectedGame === "exact" && (choice < Number(liveMatch?.rangeStart || demoRound?.rangeStart || 0) || choice > Number(liveMatch?.rangeStart || demoRound?.rangeStart || 0) + 9)) throw new Error("Choose one number from the displayed range.");
      if (selectedGame === "closest" && (!Number.isInteger(choice) || choice < 1 || choice > 100)) throw new Error("Choose an integer from 1 to 100.");
      if (selectedGame === "higher-lower" && choice !== 1 && choice !== 2) throw new Error("Choose Higher or Lower.");
      const nextSalt = randomSalt();
      if (liveReady && clients?.wallet && wallet) {
        const latest = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [matchId] }));
        const playerA = String(latest.playerA).toLowerCase() === wallet.toLowerCase();
        if (Boolean(playerA ? latest.submittedA : latest.submittedB)) throw new Error("This wallet already locked a choice. Reopen the match to recover its saved reveal secret.");
        const commitment = makeCommitment(matchId, wallet, currentGame.chainId, BigInt(choice), nextSalt);
        saveRevealSecret(196, matchId, wallet, { choice, salt: nextSalt });
        const hash = await walletWrite({ address: onileAddress, abi: arcadeAbi, functionName: "submitCommitment", args: [matchId, commitment] });
        if ((await publicClient.waitForTransactionReceipt({ hash })).status !== "success") throw new Error(`Commitment failed: ${explorerTx(hash)}`);
      }
      setSalt(nextSalt);
      setCommitted(true);
      flash("Locked. No changing your mind. Your reveal secret is saved in this browser.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Commitment failed.");
    } finally {
      setBusy(false);
    }
  }

  async function revealChoice() {
    if (choice === null || !salt || matchId === null) { flash("Your original locked choice is missing from this browser. It cannot be replaced. Check the deadline options below."); return; }
    setBusy(true);
    try {
      let txHash: string | undefined;
      if (liveReady && clients?.wallet) {
        const hash = await walletWrite({ address: onileAddress, abi: arcadeAbi, functionName: "revealChoice", args: [matchId, BigInt(choice), salt] });
        if ((await publicClient.waitForTransactionReceipt({ hash })).status !== "success") throw new Error(`Reveal failed: ${explorerTx(hash)}`);
        txHash = hash;
      }
      setRevealed(true);
      if (isDemo) {
        const round = demoRound!;
        const value = demoOutcome(selectedGame, choice, round.opponent, { target: round.target, rangeStart: round.rangeStart, dieA: round.dieA, dieB: round.dieB });
        setResult({ outcome: value, target: selectedGame === "dice" ? undefined : round.target, rangeStart: round.rangeStart, choiceA: choice, choiceB: selectedGame === "dice" ? undefined : round.opponent, dieA: round.dieA, dieB: round.dieB, live: false });
        remember(value);
        setScreen("results");
      } else {
        flash("Revealed. Wait for both players, then record randomness and settle. No peeping.");
      }
      if (txHash) flash("Choice revealed on X Layer.");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Reveal failed.");
    } finally {
      setBusy(false);
    }
  }

  async function settleLive() {
    if (!clients?.wallet || matchId === null) return;
    setBusy(true);
    try {
      const before = matchObject(await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [matchId] }));
      if (Number(before.phase) !== 3 || !before.revealedA || !before.revealedB) throw new Error("Both players must reveal before settlement. Wait for your friend or use the timeout action after the deadline.");
      if (!before.randomnessRecorded) {
        const block = await publicClient.getBlockNumber();
        if (block <= (before.randomnessBlock as bigint)) throw new Error(`Demo randomness is not ready. Wait until after block ${before.randomnessBlock}.`);
        if (block - (before.randomnessBlock as bigint) > 256n) throw new Error("Demo randomness block expired. Use the referee-failure refund after its deadline.");
        const randomHash = await walletWrite({ address: onileAddress, abi: arcadeAbi, functionName: "recordRandomness", args: [matchId] });
        if ((await publicClient.waitForTransactionReceipt({ hash: randomHash })).status !== "success") throw new Error(`Randomness recording failed: ${explorerTx(randomHash)}`);
      }
      const settleHash = await walletWrite({ address: onileAddress, abi: arcadeAbi, functionName: "settle", args: [matchId] });
      if ((await publicClient.waitForTransactionReceipt({ hash: settleHash })).status !== "success") throw new Error(`Settlement failed: ${explorerTx(settleHash)}`);
      const data = await publicClient.readContract({ address: onileAddress, abi: arcadeAbi, functionName: "getMatch", args: [matchId] });
      const state = matchObject(data);
      const receipt = await publicClient.getTransactionReceipt({ hash: settleHash });
      const settlementLogs = parseEventLogs({ abi: arcadeAbi, logs: receipt.logs.filter((log) => log.address.toLowerCase() === onileAddress.toLowerCase()), eventName: "MatchSettled" });
      const details = settlementLogs[0]?.args as { matchId?: bigint; outcome?: number; playerA?: Address; playerB?: Address; pot?: bigint; commission?: bigint; payoutA?: bigint; payoutB?: bigint; processorAddress?: Address; randomSeed?: Hex; ruleVersion?: bigint } | undefined;
      if (!details) throw new Error(`Settlement receipt has no MatchSettled event: ${explorerTx(settleHash)}`);
      if (details.matchId !== matchId || Number(details.outcome) !== Number(state.outcome) || details.playerA?.toLowerCase() !== String(state.playerA).toLowerCase() || details.playerB?.toLowerCase() !== String(state.playerB).toLowerCase()) throw new Error("Settlement event does not match the authoritative on-chain match.");
      const officialResult: Result = { outcome: Number(state.outcome), target: Number(state.target), rangeStart: Number(state.rangeStart), choiceA: Number(state.choiceA), choiceB: Number(state.choiceB), revealedA: Boolean(state.revealedA), revealedB: Boolean(state.revealedB), dieA: Number(state.dieA), dieB: Number(state.dieB), playerA: String(state.playerA), playerB: String(state.playerB), game: Number(state.game), resolution: "settled", txHash: settleHash, live: true, fresh: true, matchId, stake: state.stake as bigint, randomSeed: String(state.randomSeed || ""), pot: details.pot, commission: details.commission, payoutA: details.payoutA, payoutB: details.payoutB, processorAddress: details.processorAddress, ruleVersion: details.ruleVersion ? Number(details.ruleVersion) : undefined };
      setResult(officialResult);
      if (wallet) void refreshTokenBalance(wallet);
      void refreshChainHistory(wallet as Address);
      setScreen("results");
    } catch (error) {
      flash(error instanceof Error ? error.message : "Settlement is not ready yet. Check the countdown and future block.");
    } finally {
      setBusy(false);
    }
  }

  async function resolveByDeadline(functionName: "cancelUnfunded" | "claimForfeit" | "claimInactivityRefund" | "claimRefereeFailureRefund") {
    if (matchId === null || !wallet) return;
    setBusy(true);
    try {
      const hash = await walletWrite({ address: onileAddress, abi: arcadeAbi, functionName, args: [matchId] });
      if ((await publicClient.waitForTransactionReceipt({ hash })).status !== "success") throw new Error(`Resolution failed: ${explorerTx(hash)}`);
      await openOnchainHistory({ game: currentGame.title, outcome: "", code: challengeRef(matchId), matchId, txHash: hash, live: true }, true);
      void refreshChainHistory(wallet);
      flash("Onile has spoken. Verify for yourself.");
    } catch (error) { flash(error instanceof Error ? error.message : "Deadline action failed."); }
    finally { setBusy(false); }
  }

  function reset() {
    setResult(undefined);
    setCommitted(false);
    setRevealed(false);
    setCountdown(isDemo ? 8 : 60);
    setSubmissionDeadline(undefined);
    window.history.replaceState({}, "", window.location.pathname);
    setScreen("home");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const phase = Number(liveMatch?.phase ?? -1);
  const noOpponent = liveMatch?.playerB === "0x0000000000000000000000000000000000000000";
  const canCancel = !isDemo && phase === 0 && noOpponent && wallet?.toLowerCase() === String(liveMatch?.playerA).toLowerCase() && nowSeconds > Number(liveMatch?.createdAt || 0) + 600;
  const canForfeit = !isDemo && (phase === 1 || phase === 2) && nowSeconds > Number(liveMatch?.revealDeadline || 0) && (Boolean(liveMatch?.revealedA) !== Boolean(liveMatch?.revealedB) || Boolean(liveMatch?.submittedA) !== Boolean(liveMatch?.submittedB));
  const canInactiveRefund = !isDemo && (phase === 1 || phase === 2 || phase === 3) && !liveMatch?.revealedA && !liveMatch?.revealedB && nowSeconds >= Number(liveMatch?.lastActivity || 0) + 3600;
  const canRefereeRefund = !isDemo && phase === 3 && nowSeconds > Number(liveMatch?.revealDeadline || 0) + 600;

  return (
    <main className="app-shell antialiased">
      <header className="topbar">
        <button className="brand" onClick={reset} aria-label="Onile home"><span className="brand-mark">O</span><span>onile</span></button>
        <div className="topbar-actions">
          <span className="network-chip"><span className="pulse-dot" /> X Layer {Number(import.meta.env.VITE_CHAIN_ID || 196) === 1952 ? "testnet" : "mainnet"}</span>
          <button className="wallet-button" onClick={connect} title={wallet ? "Reconnect or switch OKX Wallet account" : "Connect OKX Wallet"}>{wallet ? shorten(wallet) : "Connect wallet"}</button>
          {wallet && <button className="disconnect-button" onClick={disconnect}>Disconnect</button>}
        </div>
      </header>

      {message && <div className="toast" role="status">{message}</div>}

      {screen === "home" && <Home history={history} onCreate={openCreate} onJoin={() => { setJoinPreview(undefined); setScreen("join"); }} onDemo={openDemo} onTransparency={() => setShowTransparency((value) => !value)} onHistory={(item) => item.active && item.matchId ? void openMatch(item.matchId).catch((error) => flash(error instanceof Error ? error.message : "Could not reopen match.")) : void openOnchainHistory(item)} wallet={wallet} balance={tokenBalance} onFaucet={claimDemoTokens} busy={busy} />}
      {screen === "create" && <Create game={currentGame} stake={stake} setStake={setStake} feeLabel={feeLabel} onBack={() => setScreen("home")} onCreate={handleCreate} busy={busy} />}
      {screen === "join" && <Join code={joinCode} setCode={(value) => { setJoinCode(value); setJoinPreview(undefined); }} preview={joinPreview} onBack={() => setScreen("home")} onReview={previewChallenge} onJoin={handleJoin} onDecline={() => { setJoinPreview(undefined); setScreen("home"); window.history.replaceState({}, "", window.location.pathname); }} onFaucet={claimDemoTokens} balance={tokenBalance} wallet={wallet} busy={busy} />}
      {screen === "lobby" && <Lobby game={currentGame} code={matchCode} matchId={matchId} stake={stake} isDemo={isDemo} wallet={wallet} matchState={liveMatch} onBack={() => setScreen("home")} onStart={startRound} onCancel={() => resolveByDeadline("cancelUnfunded")} canCancel={Boolean(canCancel)} busy={busy} />}
      {screen === "game" && <Gameplay game={currentGame} demoRound={demoRound} choice={choice} setChoice={setChoice} countdown={countdown} committed={committed} revealed={revealed} onCommit={commitChoice} onReveal={revealChoice} onSettle={settleLive} onForfeit={() => resolveByDeadline("claimForfeit")} onInactivityRefund={() => resolveByDeadline("claimInactivityRefund")} onRefereeRefund={() => resolveByDeadline("claimRefereeFailureRefund")} canForfeit={Boolean(canForfeit)} canInactiveRefund={Boolean(canInactiveRefund)} canRefereeRefund={Boolean(canRefereeRefund)} matchState={liveMatch} busy={busy} live={liveReady} />}
      {screen === "results" && <Results game={currentGame} result={result} viewer={wallet} isDemo={isDemo} busy={busy} onVerify={verifyResult} onRematch={() => { reset(); setScreen("create"); }} onHome={reset} onTransparency={() => setShowTransparency((value) => !value)} />}
      {screen === "demo" && <InteractiveDemo onExit={closeDemo} onLive={closeDemo} />}

      {showTransparency && <Transparency onClose={() => setShowTransparency(false)} />}
      <footer className="footer"><span>Onile · Our house. Your game.</span><span>Demo credits have no monetary value. Real OKB pays network fees.</span></footer>
    </main>
  );
}

const scenarios = [
  { title: "That friend who always beats you?", body: "Challenge them at something they can't practise." },
  { title: "Party getting dry?", body: "Spice things up with a little friendly competition." },
  { title: "Truth or Dare night?", body: "Switch things up with a quick game of chance." },
  { title: "Think luck is on your side today?", body: "No training. No tutorials. Just play." },
  { title: "Your friend has skills. You've got a chance.", body: "For once, years of practice won't make the difference." },
];

function RotatingScenarios() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (paused || interacting || reduceMotion) return undefined;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % scenarios.length), 5500);
    return () => window.clearInterval(timer);
  }, [paused, interacting, reduceMotion]);
  let touchStart = 0;
  return <div
    className="scenario"
    onTouchStart={(event) => { touchStart = event.touches[0].clientX; }}
    onTouchEnd={(event) => {
      const difference = event.changedTouches[0].clientX - touchStart;
      if (Math.abs(difference) > 55) setIndex((value) => (value + (difference < 0 ? 1 : scenarios.length - 1)) % scenarios.length);
    }}
    onMouseEnter={() => setInteracting(true)}
    onMouseLeave={() => setInteracting(false)}
    onFocusCapture={() => setInteracting(true)}
    onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false); }}
  >
    <div key={index} className="scenario-slide" aria-live={paused ? "polite" : "off"}>
      <SceneArt scene={index} />
      <div className="scenario-caption">
        <strong>{scenarios[index].title}</strong>
        <span>{scenarios[index].body}</span>
      </div>
    </div>
    <div className="scenario-controls">
      <button type="button" aria-label="Previous scenario" onClick={() => setIndex((index + scenarios.length - 1) % scenarios.length)}>←</button>
      <div className="scenario-dots" role="group" aria-label="Choose a scenario">
        {scenarios.map((_, item) => <button key={item} type="button" className={index === item ? "active" : ""} aria-label={`Scenario ${item + 1}`} aria-current={index === item ? "true" : undefined} onClick={() => setIndex(item)} />)}
      </div>
      <button type="button" className="scenario-pause" aria-label={reduceMotion ? "Carousel motion disabled by reduced-motion preference" : paused ? "Play carousel" : "Pause carousel"} aria-pressed={paused} onClick={() => setPaused((value) => !value)} disabled={reduceMotion}>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="currentColor">{paused ? <path d="M5 3.5v13l11-6.5z" /> : <><rect x="4" y="3.5" width="4" height="13" rx=".7" /><rect x="12" y="3.5" width="4" height="13" rx=".7" /></>}</svg>
      </button>
      <button type="button" aria-label="Next scenario" onClick={() => setIndex((index + 1) % scenarios.length)}>→</button>
    </div>
  </div>;
}

function Home({ history, onCreate, onJoin, onDemo, onTransparency, onHistory, wallet, balance, onFaucet, busy }: { history: HistoryItem[]; onCreate: (game: GameKey) => void; onJoin: () => void; onDemo: () => void; onTransparency: () => void; onHistory: (item: HistoryItem) => void; wallet?: Address; balance?: bigint; onFaucet: () => void; busy: boolean }) {
  return <section className="page home-page">
    <div className="hero-grid">
      <div className="hero-copy">
        <div className="eyebrow"><span className="signal-line" /> Our house. Your game.</div>
        <h1>How's your luck today?</h1>
        <p className="hero-text"><span className="hero-lead">Forget who's better. Let's see who's luckier.</span><span className="hero-support">Quick games of luck for you and a friend.</span></p>
        <div className="hero-actions">
          <div className="hero-cta-row"><button className="primary-button" onClick={scrollToGameSelection}>Challenge a friend <span aria-hidden="true">↗</span></button><button className="primary-button demo-entry" onClick={onDemo}>Try a free demo <span aria-hidden="true">↗</span></button></div>
          <div className="hero-cta-secondary"><button className="text-button" onClick={onJoin}>Join your friend</button><span className="demo-helper">No wallet needed for demo.</span></div>
        </div>
        <div className="proof-strip"><span><b>4</b> games &amp; counting</span><span><b>60s</b> countdown</span><span><b>5%</b> house fee</span></div>
        <p className="proof-note">Winner takes 95% of the pot. Draws? No fees.</p>
        <div className="faucet-strip"><span>{wallet ? `Your demo credits: ${balance === undefined ? "loading…" : formatUnits(balance, 6)}` : <>Connect <a className="wallet-guidance-link" href="https://web3.okx.com/" target="_blank" rel="noopener noreferrer">OKX Wallet</a> to play on X Layer.</>}</span>{wallet && <button className="outline-button" onClick={onFaucet} disabled={busy}>{busy ? "Waiting for wallet…" : "Get free demo credits"}</button>}</div>
      </div>
      <RotatingScenarios />
    </div>
    <div className="section-heading" id="game-selection"><div><span className="eyebrow">Pick your game</span><h2>Four games. One fair house.</h2></div><button className="outline-button" onClick={onTransparency}>How the referee works <span>+</span></button></div>
    <div className="game-grid">{games.map((game) => <button key={game.key} className={`game-card accent-${game.accent}`} onClick={() => onCreate(game.key)}><GameCover game={game.key} /><span className="game-title">{game.title}</span><span className="game-detail">{game.detail}</span><span className="card-arrow" aria-hidden="true">↗</span></button>)}</div>
    <div className="meet-onile"><div className="meet-portrait"><MascotArt /></div><div><span className="eyebrow">Meet Onile</span><h2>Friendly host. Strict referee.</h2><p>Luck decides. Onile enforces. He takes no sides and plays no games against you.</p><div className="meet-grid"><div><b>No favourites. No funny business.</b><span>Same rules for both friends.</span></div><div><b>No withdrawal brouhaha.</b><span>Confirmed winnings go straight to the winner's wallet.</span></div><div><b>No changing your story.</b><span>Once a choice is locked, it can't be switched.</span></div><div><b>No disappearing acts.</b><span>Missing a deadline can mean forfeiting your stake.</span></div><div><b>No hidden charges.</b><span>See the stake and fee before you play.</span></div><div><b>Don't just trust. Verify.</b><span>Inspect the result and its X Layer transaction.</span></div></div></div></div>
    <div className="history-row"><div><span className="eyebrow">recent rooms</span><h2>{history.length ? "Your paper trail." : "Nothing to hide."}</h2></div>{history.length ? <div className="history-list">{history.map((item, index) => item.live ? <button className="history-item" key={`${item.code}-${index}`} onClick={() => onHistory(item)}><span className="empty-dot" /><span><b>{item.game}</b><small>{item.code} · {item.outcome}</small></span></button> : <div className="history-item" key={`${item.code}-${index}`}><span className="empty-dot" /><span><b>{item.game}</b><small>{item.code} · {item.outcome}</small></span></div>)}</div> : <div className="empty-history"><span className="empty-dot" /><span>Your settled matches will show here.</span><button className="text-button" onClick={onJoin}>Enter a room</button></div>}</div>
  </section>;
}

function Create({ game, stake, setStake, feeLabel, onBack, onCreate, busy }: { game: typeof games[number]; stake: string; setStake: (value: string) => void; feeLabel: string; onBack: () => void; onCreate: () => void; busy: boolean }) {
  let amount: bigint | undefined;
  try { amount = parseUnits(stake, 6); } catch { /* Invalid input is explained below. */ }
  const valid = amount !== undefined && amount >= 10_000n;
  const pot = (amount || 0n) * 2n;
  const fee = pot * 500n / 10_000n;
  const payout = pot - fee;
  const credits = (value: bigint) => `${formatUnits(value, 6)} demo credits`;
  return <section className="page narrow-page"><button className="back-button" onClick={onBack}>← Back</button><div className="form-heading"><span className="eyebrow">Challenge a friend</span><h1>{game.title}</h1><p>{game.detail}</p></div><div className="create-layout"><div className={`feature-game accent-${game.accent}`}><GameCover game={game.key} /><span className="feature-rule">One choice each. Both stay hidden for the full 60-second clock.</span></div><div className="form-card"><label htmlFor="stake">Your stake</label><div className="amount-input"><input id="stake" value={stake} onChange={(event) => setStake(event.target.value)} inputMode="decimal" aria-describedby="stake-help" /><span>demo credits</span></div><div id="stake-help" className="amount-hint">Minimum 0.01 demo credits · no monetary value</div>{!valid && <p className="input-error" role="alert">Enter at least 0.01, with up to six digits after the decimal.</p>}<div className="prize-breakdown"><div className="fee-line"><span>Your stake</span><b>{credits(amount || 0n)}</b></div><div className="fee-line"><span>Friend's stake</span><b>{credits(amount || 0n)}</b></div><div className="fee-line prize-total"><span>Total prize</span><b>{credits(pot)}</b></div><div className="fee-line"><span>Onile's fee if someone wins</span><b>{credits(fee)}</b></div><div className="fee-line prize-winner"><span>Winner receives</span><b>{credits(payout)}</b></div><div className="fee-line"><span>Winner's net profit</span><b>{credits(payout - (amount || 0n))}</b></div></div><p className="rules-note">{feeLabel}. A draw returns both stakes. Missing the submission or reveal deadline may forfeit your stake. Demo credits are free; wallet transactions still cost real OKB.</p><button className="primary-button full-button" onClick={onCreate} disabled={busy || !valid}>{busy ? "Waiting for wallet…" : "Challenge a friend"}<span aria-hidden="true">↗</span></button></div></div></section>;
}

function Join({ code, setCode, preview, onBack, onReview, onJoin, onDecline, onFaucet, balance, wallet, busy }: { code: string; setCode: (value: string) => void; preview?: Record<string, unknown>; onBack: () => void; onReview: () => void; onJoin: () => void; onDecline: () => void; onFaucet: () => void; balance?: bigint; wallet?: Address; busy: boolean }) {
  const game = preview ? games[Number(preview.game)] : undefined;
  const stake = preview ? BigInt(preview.stake as bigint) : 0n;
  const pot = stake * 2n;
  const fee = pot * BigInt(preview?.feeBps as bigint || 500n) / 10_000n;
  const credits = (value: bigint) => `${formatUnits(value, 6)} demo credits`;
  return <section className="page narrow-page">
    <button className="back-button" onClick={onBack}>← Back</button>
    <div className="form-heading"><span className="eyebrow">Join your friend</span><h1>Bring your best guess.</h1><p>Review the on-chain challenge terms before accepting. The stake is set by the challenger and cannot be changed.</p></div>
    <div className="form-card join-card">
      <label htmlFor="code">Challenge reference or match ID</label>
      <input className="code-input" id="code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="K7M9X2P4" autoCapitalize="characters" />
      {!preview ? <button className="primary-button full-button" onClick={onReview} disabled={!code || busy}>{busy ? "Checking X Layer…" : "Review challenge"} <span aria-hidden="true">↗</span></button> : <>
        <div className="join-terms" aria-label="Authoritative on-chain challenge terms">
          <div className="fee-line"><span>Game</span><b>{game?.title || "Unknown game"}</b></div>
          <div className="fee-line"><span>Challenger</span><b className="address-value">{String(preview.playerA)}</b></div>
          <div className="fee-line"><span>Your required stake</span><b>{credits(stake)}</b></div>
          <div className="fee-line prize-total"><span>Total prize</span><b>{credits(pot)}</b></div>
          <div className="fee-line"><span>Onile's fee on a win or forfeit</span><b>{credits(fee)} ({Number(preview.feeBps || 500n) / 100}%)</b></div>
          <div className="fee-line prize-winner"><span>Winner receives</span><b>{credits(pot - fee)}</b></div>
        </div>
        <p className="rules-note">Draw: both original stakes returned, no fee. A missed submission or reveal deadline may forfeit your stake; forfeiture settlements charge the 5% house fee. If nobody joins within ten minutes, the challenger may cancel; a funded match abandoned for one hour has a refund path. This reference is public, not access control.</p>
        <button className="primary-button full-button" onClick={onJoin} disabled={busy || !wallet || !game}>{busy ? "Waiting for wallet…" : "Accept challenge and deposit stake"} <span aria-hidden="true">↗</span></button>
        <button className="text-button" onClick={onDecline}>Decline challenge</button>
      </>}
      <p className="muted-note">{wallet ? `Your demo credits: ${balance === undefined ? "loading…" : formatUnits(balance, 6)}. ` : "Connect OKX Wallet to accept. "}Free demo credits have no monetary value. Wallet transactions use real OKB for fees.</p>
      {wallet && <button className="outline-button full-button" onClick={onFaucet} disabled={busy}>Get free demo credits</button>}
    </div>
  </section>;
}

function Lobby({ game, code, matchId, stake, isDemo, wallet, matchState, onBack, onStart, onCancel, canCancel, busy }: { game: typeof games[number]; code: string; matchId: bigint | null; stake: string; isDemo: boolean; wallet?: string; matchState?: Record<string, unknown>; onBack: () => void; onStart: () => void; onCancel: () => void; canCancel: boolean; busy: boolean }) {
  const playerB = typeof matchState?.playerB === "string" && matchState.playerB !== "0x0000000000000000000000000000000000000000" ? matchState.playerB : undefined;
  const funded = isDemo || Boolean(playerB);
  const creator = typeof matchState?.playerA === "string" ? matchState.playerA : wallet;
  return <section className="page narrow-page"><button className="back-button" onClick={onBack}>← Leave room</button><div className="form-heading"><span className="eyebrow">Challenge {code}</span><h1>Everybody ready?</h1><p>{isDemo ? "Local preview only — no transaction will be sent." : funded ? "Both stakes are in. Start the game when you're ready." : "Your friend never reach? Share this invitation."}</p></div><div className="lobby-card"><div className="lobby-host"><MascotArt small /><span>{funded ? "Both friends are here. Let's play!" : "Waiting for your friend."}</span></div><div className="lobby-code"><span>Challenge reference</span><b>{code}</b><button className="copy-button" onClick={() => navigator.clipboard?.writeText(code)}>Copy reference</button></div>{!isDemo && matchId !== null && <div className="invite-link"><span>Shareable invitation</span><code>{inviteUrl(matchId)}</code><button className="outline-button" onClick={() => navigator.clipboard?.writeText(inviteUrl(matchId))}>Copy link</button><small>Public reference; anyone with the on-chain match ID can find an open challenge.</small></div>}<div className="players"><div className="player-row"><span className="player-avatar">A</span><span><b>{creator ? shorten(creator) : "Player A"}</b><small>created · funded</small></span><span className="status-check">✓</span></div><div className="player-row"><span className="player-avatar lilac-avatar">B</span><span><b>{playerB ? shorten(playerB) : "Waiting for friend"}</b><small>{playerB ? "joined · funded" : "invitation not claimed"}</small></span><span className="status-check">{playerB ? "✓" : "…"}</span></div></div><div className="lobby-rule"><span className="signal-line" /><span>{game.title} · {stake} demo credits each · {isDemo ? "local preview" : "demo-grade randomness"}</span></div><button className="primary-button full-button" onClick={onStart} disabled={busy || !funded}>{busy ? "Opening round…" : funded ? "Start or enter the game" : "Waiting for your friend…"}<span>↗</span></button>{canCancel && <button className="outline-button full-button" onClick={onCancel} disabled={busy}>Cancel after 10 minutes · get your stake back</button>}</div></section>;
}

function Gameplay({ game, demoRound, choice, setChoice, countdown, committed, revealed, onCommit, onReveal, onSettle, onForfeit, onInactivityRefund, onRefereeRefund, canForfeit, canInactiveRefund, canRefereeRefund, matchState, busy, live }: { game: typeof games[number]; demoRound?: { rangeStart: number; target: number; opponent: number; dieA: number; dieB: number }; choice: number | null; setChoice: (value: number) => void; countdown: number; committed: boolean; revealed: boolean; onCommit: () => void; onReveal: () => void; onSettle: () => void; onForfeit: () => void; onInactivityRefund: () => void; onRefereeRefund: () => void; canForfeit: boolean; canInactiveRefund: boolean; canRefereeRefund: boolean; matchState?: Record<string, unknown>; busy: boolean; live: boolean }) {
  const progress = Math.min(100, Math.max(0, Math.round(((live ? 60 : 8) - countdown) / (live ? 60 : 8) * 100)));
  const bothRevealed = Boolean(matchState?.revealedA && matchState?.revealedB);
  return <section className="page game-page"><div className="game-topline"><span className="eyebrow">{game.title}</span><span className="demo-pill">{live ? "X Layer · demo-grade randomness" : "Local preview only"}</span></div><div className="countdown-panel"><div><span className="countdown-label">Time remaining</span><strong>{countdown.toString().padStart(2, "0")}<small>s</small></strong></div><div className="countdown-track"><span style={{ width: `${progress}%` }} /></div><span className="countdown-note">No peeping. Choices stay hidden until the full clock ends.</span></div><div className="gameplay-card"><div className="instruction"><div className="gameplay-cover"><GameCover game={game.key} /></div><div><h2>{game.title}</h2><p>{game.key === "exact" ? `Pick ONE number from ${demoRound?.rangeStart || "the range"} to ${(demoRound?.rangeStart || 0) + 9}.` : game.key === "closest" ? "Pick one number from 1–100. Closest to the hidden target wins." : game.key === "higher-lower" ? "Is the hidden target higher or lower than 50?" : "Highest roll wins. Onile generates both official dice rolls."}</p></div></div>{game.key === "exact" && <div className="number-range">{Array.from({ length: 10 }, (_, index) => (demoRound?.rangeStart || 1) + index).map((value) => <button key={value} aria-pressed={choice === value} className={choice === value ? "selected-choice" : ""} onClick={() => setChoice(value)} disabled={committed || busy || countdown === 0}>{value}</button>)}</div>}{game.key === "closest" && <div className="closest-control"><div className="number-select"><input aria-label="Your number from 1 to 100" type="number" min="1" max="100" value={choice ?? 50} onChange={(event) => setChoice(Number(event.target.value))} disabled={committed || busy || countdown === 0} /><span>out of 100</span></div><input className="number-slider" aria-label="Choose a number from 1 to 100" type="range" min="1" max="100" value={Math.min(100, Math.max(1, choice ?? 50))} onChange={(event) => setChoice(Number(event.target.value))} disabled={committed || busy || countdown === 0}/></div>}{game.key === "higher-lower" && <><div className="reference-number">50</div><div className="choice-pair"><button aria-pressed={choice === 1} className={choice === 1 ? "selected-choice" : ""} onClick={() => setChoice(1)} disabled={committed || busy || countdown === 0}><span>↑</span> Higher</button><button aria-pressed={choice === 2} className={choice === 2 ? "selected-choice" : ""} onClick={() => setChoice(2)} disabled={committed || busy || countdown === 0}><span>↓</span> Lower</button></div></>}{game.key === "dice" && <div className="ready-state dice-ready"><GameCover game="dice"/><div><b>Your rolls are hidden.</b><small>Neither player chooses or controls an official roll.</small></div></div>}<div className="opponent-hidden"><span className="mini-lock">◆</span><span>Your friend's choice is hidden</span><span className="dots">•••</span></div>{!committed ? countdown === 0 ? <p className="action-note">Submission closed. No leave your friend hanging o! Check the timeout options below.</p> : <button className="primary-button full-button" onClick={onCommit} disabled={busy}>{busy ? "Waiting for wallet…" : game.key === "dice" ? "Lock in my roll" : "Lock in my choice"}<span>↗</span></button> : countdown > 0 ? <div className="committed-state"><span className="check-badge">✓</span><span>Locked. No changing your mind.</span></div> : !revealed ? <button className="primary-button full-button" onClick={onReveal} disabled={busy}>{busy ? "Revealing…" : game.key === "dice" ? "Confirm my reveal" : "Reveal my choice"}<span>↗</span></button> : live && bothRevealed ? <button className="primary-button full-button" onClick={onSettle} disabled={busy}>{busy ? "Waiting for wallet…" : "Reveal result and settle"}<span>↗</span></button> : live ? <p className="action-note">Your reveal is confirmed. Waiting for your friend or the deadline.</p> : <div className="committed-state"><span className="check-badge">✓</span><span>Both choices are open. Reading the result…</span></div>}{canForfeit && <button className="outline-button full-button" onClick={onForfeit} disabled={busy}>Claim forfeit after missed deadline</button>}{canInactiveRefund && <button className="outline-button full-button" onClick={onInactivityRefund} disabled={busy}>Claim inactivity refund</button>}{canRefereeRefund && <button className="outline-button full-button" onClick={onRefereeRefund} disabled={busy}>Claim referee-failure refund</button>}</div></section>;
}

function Results({ game, result, viewer, isDemo, busy, onVerify, onRematch, onHome, onTransparency }: { game: typeof games[number]; result?: Result; viewer?: string; isDemo: boolean; busy: boolean; onVerify: () => void; onRematch: () => void; onHome: () => void; onTransparency: () => void }) {
  const presentation = resultPresentation({ outcome: result?.outcome ?? 3, playerA: result?.playerA, playerB: result?.playerB, payoutA: result?.payoutA, payoutB: result?.payoutB, stake: result?.stake, resolution: result?.resolution }, viewer, isDemo, result?.fresh);
  const canVerify = Boolean(result?.live && result?.resolution === "settled" && result?.randomSeed && result.outcome <= 2);
  const value = (amount?: bigint) => amount === undefined ? "Not recorded" : `${formatUnits(amount, 6)} demo credits`;
  const choiceLabel = (number?: number) => number === undefined ? "Not recorded" : number === 0 && result?.resolution !== "settled" ? "Not revealed" : game.key === "higher-lower" ? number === 1 ? "Higher" : number === 2 ? "Lower" : "Invalid" : String(number);
  return (
    <section className="page results-page">
      <span className="eyebrow">{game.title} · Challenge {result?.matchId ? challengeRef(result.matchId) : "preview"}</span>
      <div className={"result-stamp " + (presentation.winnerRole ? "result-win" : "result-draw")}>
        <MascotArt small />
        <div>
          <span className="stamp-kicker">{isDemo ? "Local preview" : "Confirmed result"}</span>
          <h1>{presentation.heading}</h1>
          <span className="stamp-code">{presentation.subtitle}</span>
        </div>
      </div>
      <p className="result-confirmation">{isDemo ? "Local preview only. No on-chain transaction exists." : "Onile has spoken. Verify for yourself."}</p>
      <p className="settlement-copy">{presentation.confirmation}</p>
      <div className="result-grid">
        <div className="result-panel">
          <div className="panel-heading"><span>The game</span><span>{isDemo ? "Preview" : "X Layer"}</span></div>
          <div className="reveal-row"><span>Game</span><b>{game.title}</b></div>
          <div className="reveal-row"><span>Challenge</span><b>{result?.matchId ? challengeRef(result.matchId) : "Preview"}</b></div>
          {result?.reason && <div className="reveal-row"><span>Reason</span><b>{result.reason}</b></div>}
          {result?.resolution === "settled" || isDemo ? (
            <>
              {game.key !== "dice" && <div className="reveal-row"><span>Hidden number</span><b>{game.key === "exact" ? String(result?.target ?? "—") + " (range " + String(result?.rangeStart ?? "—") + "–" + String(result?.rangeStart ? result.rangeStart + 9 : "—") + ")" : result?.target ?? "—"}</b></div>}
              {game.key === "dice" ? (
                <>
                  <div className="reveal-row"><span>Player A rolled</span><b>{result?.dieA ?? "—"}</b></div>
                  <div className="reveal-row"><span>Player B rolled</span><b>{result?.dieB ?? "—"}</b></div>
                </>
              ) : (
                <>
                  <div className="reveal-row"><span>Player A chose</span><b>{choiceLabel(result?.choiceA)}</b></div>
                  <div className="reveal-row"><span>Player B chose</span><b>{choiceLabel(result?.choiceB)}</b></div>
                  {game.key === "closest" && result?.target !== undefined && (
                    <>
                      <div className="reveal-row"><span>Player A distance</span><b>{Math.abs((result.choiceA || 0) - result.target)}</b></div>
                      <div className="reveal-row"><span>Player B distance</span><b>{Math.abs((result.choiceB || 0) - result.target)}</b></div>
                    </>
                  )}
                </>
              )}
            </>
          ) : <div className="reveal-row"><span>Game values</span><b>Not refereed</b></div>}
        </div>
        <div className="result-panel payout-panel">
          <div className="panel-heading"><span>Prize</span><span>Demo credits</span></div>
          <div className="payout-number">{value(presentation.amount)}<small>{presentation.amountLabel}</small></div>
          <div className="reveal-row"><span>Total prize</span><b>{value(result?.pot)}</b></div>
          <div className="reveal-row"><span>Player A received</span><b>{value(result?.payoutA)}</b></div>
          <div className="reveal-row"><span>Player B received</span><b>{value(result?.payoutB)}</b></div>
          <div className="reveal-row"><span>Onile's fee</span><b>{value(result?.commission)}</b></div>
        </div>
      </div>
      <div className="results-actions">
        <button className="primary-button" onClick={onRematch}>Play again <span>↗</span></button>
        <button className="outline-button" onClick={onVerify} disabled={busy || isDemo || !canVerify}>{busy ? "Verifying…" : result?.verified ? "TapeOut verified" : canVerify ? "Verify result" : "Deadline result"}</button>
        <button className="text-button" onClick={onHome}>Back to games</button>
      </div>
      {result?.verificationError && <p className="verification-error">{result.verificationError}</p>}
      {result?.txHash && <a className="tx-link" href={explorerTx(result.txHash)} target="_blank" rel="noreferrer">View transaction on X Layer ↗</a>}
      <details className="result-technical">
        <summary>Verification details</summary>
        <div className="reveal-row"><span>Player A wallet</span><b className="address-value">{result?.playerA || "Preview"}</b></div>
        <div className="reveal-row"><span>Player B wallet</span><b className="address-value">{result?.playerB || "Preview"}</b></div>
        <div className="reveal-row"><span>On-chain match ID</span><b>{result?.matchId?.toString() || "Not on-chain"}</b></div>
        <div className="reveal-row"><span>Referee decision</span><b>{result?.outcome ?? 3}</b></div>
        <div className="reveal-row"><span>Rule version</span><b>{result?.ruleVersion ?? "Not recorded"}</b></div>
        <div className="reveal-row"><span>Processor</span><b className="address-value">{result?.processorAddress || tapeoutProcessor}</b></div>
        <div className="reveal-row"><span>Circuits</span><b>#4 XOR · #1 AND · #2 OR · #3 NAND</b></div>
        <div className="reveal-row"><span>Randomness evidence</span><b className="address-value">{result?.randomSeed || "Not recorded"}</b></div>
        {result?.txHash && <div className="result-txid">Settlement TXID: <code>{result.txHash}</code></div>}
        <button className="outline-button" onClick={onTransparency}>How verification works</button>
      </details>
    </section>
  );
}

function TransparencyStepArt({ step }: { step: number }) {
  return <svg className="transparency-step-art" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {step === 1 && <><rect x="7" y="10" width="27" height="29" rx="4" /><path d="m14 25 5 5 10-11" /><path d="M37 17h4v17h-4" /></>}
    {step === 2 && <><path d="M13 7h22M13 41h22M16 7c0 9 7 9 8 17-1 8-8 8-8 17M32 7c0 9-7 9-8 17 1 8 8 8 8 17" /><path d="m20 15 4 5 4-5m-8 19 4-5 4 5" /></>}
    {step === 3 && <><path d="M4 24s8-11 20-11 20 11 20 11-8 11-20 11S4 24 4 24Z" /><circle cx="24" cy="24" r="6" /><path d="M24 21v6" /></>}
    {step === 4 && <><circle cx="17" cy="18" r="9" /><path d="M14 18h6m-3-3v6M27 30h14m-5-5 5 5-5 5M7 37h16" /></>}
  </svg>;
}

function Transparency({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog) return undefined;
    dialog.querySelector<HTMLButtonElement>(".close-button")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onCloseRef.current(); return; }
      if (event.key !== "Tab") return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]"));
      if (!focusable.length) return;
      if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable[focusable.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) { event.preventDefault(); focusable[0].focus(); }
    };
    dialog.addEventListener("keydown", onKeyDown);
    return () => { dialog.removeEventListener("keydown", onKeyDown); opener?.focus(); };
  }, []);
  const steps = [
    { title: "Make your choice", body: "Both players lock in their choices. No changing your mind afterwards." },
    { title: "Wait for it...", body: "Neither player can see the other's choice during the countdown." },
    { title: "The big reveal", body: "The choices are revealed and checked against the game rules." },
    { title: "Onile has spoken", body: "The result is recorded on X Layer, and the payout goes directly to the appropriate wallets." },
  ];
  const github = "https://github.com/dalamaa/Onile/blob/main";
  const historicalSettlement = "https://www.okx.com/web3/explorer/xlayer/tx/0x06a3784475420764a4e1e4ecae4283cd3674ba14f6d8557970c301d4682e4496";
  return <div className="drawer-backdrop" onClick={onClose}>
    <aside ref={dialogRef} className="transparency-drawer" role="dialog" aria-modal="true" aria-labelledby="transparency-title" onClick={(event) => event.stopPropagation()}>
      <div className="drawer-head"><div><span className="eyebrow">open book</span><h2 id="transparency-title">Referee transparency</h2></div><button className="close-button" onClick={onClose} aria-label="Close transparency">×</button></div>
      <section className="transparency-section" aria-labelledby="transparency-player-title">
        <h3 id="transparency-player-title">No favourites. No funny business.</h3>
        <p className="drawer-lede">Our house. Your game. Onile never plays against you. Two friends play; Onile enforces the rules, determines the outcome and distributes the pot.</p>
        <div className="player-steps">{steps.map((step, index) => <div className="player-step" key={step.title}><TransparencyStepArt step={index + 1} /><div><b>{String(index + 1).padStart(2, "0")} — {step.title}</b><p>{step.body}</p></div></div>)}</div>
        <p className="drawer-dice-note">Dice Duel works a little differently: neither player picks a die value. Each locks in readiness, then Onile generates the official rolls after the reveal.</p>
        <p className="drawer-friendly-note">The house fee is 5% of the pot on wins and forfeits. Draws return both stakes with zero house fee. Every genuine settlement is recorded on X Layer so anyone can check the outcome and payout independently.</p>
      </section>
      <div className="transparency-divider" role="separator" aria-label="Under the hood" />
      <section className="transparency-section transparency-technical" aria-labelledby="transparency-technical-title">
        <h3 id="transparency-technical-title">Under the hood</h3>
        <p className="drawer-subtitle">For developers, curious players and anyone who wants to verify how Onile works.</p>
        <p className="drawer-lede">The browser hashes each choice with a secret salt and match details. The contract holds the commitment through the full 60-second countdown, verifies the revealed preimage, calls TapeOut to evaluate the game rules, and records the settlement on X Layer.</p>
        <div className="architecture-steps"><div><b>01</b><span>commit</span><small>choice + salt → hash</small></div><div><b>02</b><span>wait</span><small>60 second countdown</small></div><div><b>03</b><span>reveal</span><small>preimage checked</small></div><div><b>04</b><span>referee</span><small>TapeOut eval → payout</small></div></div>
        <div className="proof-list"><div><span>processor</span><code>{tapeoutProcessor}</code></div><div><span>active circuits</span><code>#4 XOR · #1 AND · #2 OR · #3 NAND</code></div><div><span>verified catalog</span><code>#1 AND · #2 OR · #3 NAND · #4 XOR · #5 XOR_REF · #6 MAJORITY_3 · #10 ANY_OF_3 · #13 TWO_BIT_ADDER</code></div><div><span>outcomes</span><code>0 draw · 1 A · 2 B · 3 invalid</code></div><div><span>randomness</span><code>BLOCKHASH_DEMO / production VRF pending</code></div></div>
        <p className="drawer-note">TapeOut evaluates deterministic game rules; it does not generate randomness. The read-only report verified all eight listed circuits on X Layer mainnet, chain 196. On-chain results are genuine, but blockhash-based randomness is demo-grade and not production-grade fair.</p>
        <p className="drawer-limits">Current MVP limits: reveal secrets live in the submitting browser until reveal, so clearing site data or changing devices can cause a missed reveal. Each on-chain action needs wallet approval and OKB gas. Challenge references are public, and contract source verification and production randomness remain future work. The wallet-free interactive demo is a local simulation: it does not use TapeOut, send transactions or create a settlement TXID.</p>
        <div className="drawer-links"><a href={`${github}/REFEREE_RULES.md`} target="_blank" rel="noopener noreferrer">Referee rules ↗</a><a href={`${github}/ARCHITECTURE.md`} target="_blank" rel="noopener noreferrer">Architecture ↗</a><a href={`${github}/TAPEOUT_INTEGRATION.md`} target="_blank" rel="noopener noreferrer">TapeOut integration ↗</a><a href={`${github}/reports/TAPEOUT_VERIFICATION_REPORT.md`} target="_blank" rel="noopener noreferrer">Mainnet circuit report ↗</a><a href={historicalSettlement} target="_blank" rel="noopener noreferrer">Genuine settlement transaction ↗</a></div>
      </section>
    </aside>
  </div>;
}
