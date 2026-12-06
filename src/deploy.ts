import { encodeDeployData, formatEther, isAddress, keccak256, toHex, type Abi, type Address, type Hex } from "viem";
import tokenArtifact from "../out/OnileDemoUSDT.sol/OnileDemoUSDT.json";
import arcadeArtifact from "../out/OnileArcade.sol/OnileArcade.json";
import { connectInjectedWallet, explorerTx, injectedProvider, publicClient, tapeoutProcessor, xLayer, XLAYER_CHAIN_ID, type Clients } from "./lib/chain";

const EXPECTED_PROCESSOR_HASH = "0x57aa306fd0be97087da3534e03398f5ff4efd533b5be4e45a405ce86fa6717d5";
const RECORD_KEY = "onile-wallet-deployment-v1";
const tokenBytecode = tokenArtifact.bytecode.object as Hex;
const tokenRuntimeHash = keccak256(tokenArtifact.deployedBytecode.object as Hex);
const arcadeBytecode = arcadeArtifact.bytecode.object as Hex;
const tokenAbi = tokenArtifact.abi as Abi;
const arcadeAbi = arcadeArtifact.abi as Abi;

type Deployed = { address: Address; txHash: Hex };
type Records = { chainId: number; deployer: Address; processor: Address; token?: Deployed; arcade?: Deployed; pendingTokenTx?: Hex; pendingArcadeTx?: Hex };
type FeeParameters =
  | { type: "legacy"; gasPrice: bigint; maxFeePerGas?: never; maxPriorityFeePerGas?: never }
  | { type: "eip1559"; maxFeePerGas: bigint; maxPriorityFeePerGas: bigint; gasPrice?: never }
  | { type?: never; gasPrice?: never; maxFeePerGas?: never; maxPriorityFeePerGas?: never };
type GasChoice = { label: string; gas: bigint; feePerGas: bigint; parameters: FeeParameters };

let clients: Clients | undefined;
let account: Address | undefined;
let processorVerified = false;
let tokenChoice: GasChoice | undefined;
let arcadeChoice: GasChoice | undefined;
let records: Records | undefined;
let busy = false;
let tokenGasRetry = false;
let arcadeGasRetry = false;

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing deployment control: ${id}`);
  return found;
}

function button(id: string): HTMLButtonElement {
  return element(id) as HTMLButtonElement;
}

function say(value: string) { element("status").textContent = value; }
function explainError(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth++) {
    const detail = current as Record<string, unknown>;
    const fields = ["name", "code", "shortMessage", "details", "message", "data"] as const;
    const summary = fields.flatMap((field) => {
      const value = detail[field];
      if (value === undefined || value === null) return [];
      let rendered: string;
      try {
        rendered = typeof value === "object" ? JSON.stringify(value, (_, part) => typeof part === "bigint" ? part.toString() : part) : String(value);
      } catch {
        rendered = String(value);
      }
      return [`${field}: ${rendered.slice(0, 1600)}`];
    });
    if (summary.length) parts.push(summary.join(" | "));
    current = detail.cause || detail.error;
  }
  return parts.join("\ncaused by: ") || String(error);
}
function showError(error: unknown) {
  const message = explainError(error);
  say(`Check failed: ${message.slice(0, 500)}`);
  element("diagnostics").textContent += `\n\nLatest error:\n${message}`;
}
function isFeeEstimationError(error: unknown): boolean {
  const message = explainError(error);
  return /(?:network fee|gas|fee).{0,40}(?:estimat|calculat|unsuccessful)|(?:estimat|calculat).{0,40}(?:network fee|gas|fee)/i.test(message);
}
function isUserRejection(error: unknown): boolean {
  return /(?:code: 4001|user rejected|user denied|user cancelled|user canceled)/i.test(explainError(error));
}
function setBusy(value: boolean) {
  busy = value;
  for (const id of ["connect", "estimate-token", "deploy-token", "retry-token-gas", "estimate-arcade", "deploy-arcade", "retry-arcade-gas"]) {
    button(id).disabled = value;
  }
  if (!value) refreshButtons();
}

function refreshButtons() {
  if (busy) return;
  const ready = Boolean(clients && account && processorVerified);
  button("estimate-token").disabled = !ready || Boolean(records?.token || records?.pendingTokenTx);
  button("deploy-token").disabled = !ready || !tokenChoice || Boolean(records?.token || records?.pendingTokenTx);
  button("retry-token-gas").disabled = !ready || !tokenChoice || !tokenGasRetry || Boolean(records?.token || records?.pendingTokenTx);
  button("retry-token-gas").hidden = !tokenGasRetry;
  button("estimate-arcade").disabled = !ready || !records?.token || Boolean(records?.arcade || records?.pendingArcadeTx);
  button("deploy-arcade").disabled = !ready || !records?.token || !arcadeChoice || Boolean(records?.arcade || records?.pendingArcadeTx);
  button("retry-arcade-gas").disabled = !ready || !records?.token || !arcadeChoice || !arcadeGasRetry || Boolean(records?.arcade || records?.pendingArcadeTx);
  button("retry-arcade-gas").hidden = !arcadeGasRetry;
  button("copy-records").disabled = !records?.token;
}

function renderRecords() {
  if (!records) return;
  element("records").textContent = JSON.stringify(records, null, 2);
  if (records.token) {
    renderConfirmed("token-result", records.token);
  } else if (records.pendingTokenTx) {
    element("token-result").textContent = `Pending token transaction: ${records.pendingTokenTx}`;
  }
  if (records.arcade) {
    renderConfirmed("arcade-result", records.arcade);
  } else if (records.pendingArcadeTx) {
    element("arcade-result").textContent = `Pending arcade transaction: ${records.pendingArcadeTx}`;
  }
  refreshButtons();
}

function renderConfirmed(id: string, deployment: Deployed) {
  const target = element(id);
  target.replaceChildren();
  target.append(document.createTextNode(`Address: ${deployment.address} · TXID: ${deployment.txHash} · `));
  const link = document.createElement("a");
  link.href = explorerTx(deployment.txHash);
  link.target = "_blank";
  link.rel = "noreferrer";
  link.textContent = "View transaction";
  target.append(link);
}

async function verifyToken(address: Address) {
  const code = await publicClient.getBytecode({ address });
  if (!code || keccak256(code) !== tokenRuntimeHash) throw new Error("Demo token runtime code does not match the compiled artifact.");
}

async function verifyArcade(address: Address, tokenAddress: Address, deployer: Address) {
  const [token, processor, recipient, fee, randomness] = await Promise.all([
    publicClient.readContract({ address, abi: arcadeAbi, functionName: "token" }),
    publicClient.readContract({ address, abi: arcadeAbi, functionName: "processor" }),
    publicClient.readContract({ address, abi: arcadeAbi, functionName: "feeRecipient" }),
    publicClient.readContract({ address, abi: arcadeAbi, functionName: "commissionBps" }),
    publicClient.readContract({ address, abi: arcadeAbi, functionName: "randomnessSource" }),
  ]);
  if (String(token).toLowerCase() !== tokenAddress.toLowerCase() || String(processor).toLowerCase() !== tapeoutProcessor.toLowerCase() || String(recipient).toLowerCase() !== deployer.toLowerCase() || fee !== 500n || randomness !== "0x0000000000000000000000000000000000000000") {
    throw new Error("Arcade constructor values differ from the intended demo configuration.");
  }
}

function saveRecords() {
  if (!records) return;
  localStorage.setItem(RECORD_KEY, JSON.stringify(records));
  renderRecords();
}

async function confirmDeployment(hash: Hex): Promise<Deployed> {
  say(`Waiting for receipt ${hash}…`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success" || !receipt.contractAddress) throw new Error(`Deployment failed. Inspect ${explorerTx(hash)}`);
  const bytecode = await publicClient.getBytecode({ address: receipt.contractAddress });
  if (!bytecode || bytecode === "0x") throw new Error(`Receipt has no deployed bytecode: ${hash}`);
  return { address: receipt.contractAddress, txHash: hash };
}

async function inspectCreation(data: Hex, kind: "token" | "arcade"): Promise<GasChoice> {
  const provider = injectedProvider();
  if (!provider || !account) throw new Error("Connect OKX Wallet first.");
  const lines = [
    `${kind} creation data: ${(data.length - 2) / 2} bytes; keccak256 ${keccak256(data)}`,
    kind === "token" ? "Constructor arguments: none" : `Constructor arguments: token ${records?.token?.address}, processor ${tapeoutProcessor}, fee recipient ${account}, commission 500 bps, randomness source zero address`,
    `Public RPC: ${xLayer.rpcUrls.default.http[0]}`,
    "Wallet RPC URL: not exposed by the injected provider; chain, block and fee readings are compared below.",
  ];
  element("diagnostics").textContent = lines.join("\n");

  const [walletChainRaw, walletAccountsRaw, publicChain, publicBlock, publicGasPrice] = await Promise.all([
    provider.request({ method: "eth_chainId" }),
    provider.request({ method: "eth_accounts" }),
    publicClient.getChainId(),
    publicClient.getBlock(),
    publicClient.getGasPrice(),
  ]);
  const walletChain = Number(BigInt(String(walletChainRaw)));
  const walletAccounts = walletAccountsRaw as string[];
  lines.push(`Connected address: ${account}`);
  lines.push(`Chain IDs: wallet ${walletChain}, public RPC ${publicChain}; required 196`);
  lines.push(`Public block: ${publicBlock.number}; base fee: ${publicBlock.baseFeePerGas?.toString() ?? "unavailable"} wei; gas price: ${publicGasPrice} wei`);
  if (walletChain !== 196 || publicChain !== 196 || !walletAccounts.some((candidate) => candidate.toLowerCase() === account!.toLowerCase())) {
    element("diagnostics").textContent = lines.join("\n");
    throw new Error("Connected wallet account or chain changed. Reconnect before estimating or deploying.");
  }
  let walletBlockNumber: bigint | undefined;
  let walletGasPrice: bigint | undefined;
  try {
    const [walletBlock, walletGasPriceRaw] = await Promise.all([
      provider.request({ method: "eth_blockNumber" }),
      provider.request({ method: "eth_gasPrice" }),
    ]);
    walletBlockNumber = BigInt(String(walletBlock));
    walletGasPrice = BigInt(String(walletGasPriceRaw));
    lines.push(`Wallet block: ${walletBlockNumber}; wallet gas price: ${walletGasPrice} wei`);
  } catch (error) {
    lines.push(`Wallet block/fee read: ${explainError(error)}`);
  }
  if (walletBlockNumber !== undefined && (walletBlockNumber > publicBlock.number + 128n || publicBlock.number > walletBlockNumber + 128n)) {
    element("diagnostics").textContent = lines.join("\n");
    throw new Error("Wallet and public RPC block heights differ by more than 128 blocks. Check the OKX Wallet X Layer RPC before deploying.");
  }

  let walletRuntimeMismatch = false;
  try {
    const call = await publicClient.call({ account, data, value: 0n });
    const result = call.data || "0x";
    lines.push(`Public eth_call: success; return ${Math.max(0, (result.length - 2) / 2)} bytes; hash ${keccak256(result)}`);
    if (kind === "token" && keccak256(result) !== tokenRuntimeHash) throw new Error("Token constructor simulation returned unexpected runtime bytecode.");
  } catch (error) {
    lines.push(`Public eth_call: ${explainError(error)}`);
    element("diagnostics").textContent = lines.join("\n");
    throw new Error("Public RPC constructor simulation failed. Deployment remains disabled.");
  }
  try {
    const result = await provider.request({ method: "eth_call", params: [{ from: account, data, value: "0x0" }, "latest"] });
    if (typeof result === "string" && result.startsWith("0x")) {
      lines.push(`Wallet eth_call: success; return ${Math.max(0, (result.length - 2) / 2)} bytes; hash ${keccak256(result as Hex)}`);
      if (kind === "token" && result !== "0x" && keccak256(result as Hex) !== tokenRuntimeHash) {
        walletRuntimeMismatch = true;
        lines.push("Wallet RPC simulated different token runtime code from the public RPC.");
      }
    } else {
      lines.push(`Wallet eth_call: unexpected result ${String(result).slice(0, 200)}`);
    }
  } catch (error) {
    lines.push(`Wallet eth_call: ${explainError(error)}`);
  }
  if (walletRuntimeMismatch) {
    element("diagnostics").textContent = lines.join("\n");
    throw new Error("Wallet RPC constructor simulation differs from the public X Layer RPC. Deployment remains disabled.");
  }

  const feeGasPrice = walletGasPrice && walletGasPrice > publicGasPrice ? walletGasPrice : publicGasPrice;
  const baseFee = publicBlock.baseFeePerGas || feeGasPrice;
  const modes: Array<{ label: string; parameters: FeeParameters; feePerGas: bigint }> = [
    { label: "wallet default", parameters: {}, feePerGas: feeGasPrice },
    { label: "legacy", parameters: { type: "legacy", gasPrice: feeGasPrice }, feePerGas: feeGasPrice },
    { label: "EIP-1559", parameters: { type: "eip1559", maxFeePerGas: feeGasPrice + baseFee, maxPriorityFeePerGas: 1n }, feePerGas: feeGasPrice + baseFee },
  ];
  let selected: GasChoice | undefined;
  for (const mode of modes) {
    const request: Record<string, string> = { from: account, data, value: "0x0" };
    if (mode.parameters.type === "legacy") request.type = "0x0";
    if (mode.parameters.type === "eip1559") request.type = "0x2";
    if (mode.parameters.gasPrice !== undefined) request.gasPrice = toHex(mode.parameters.gasPrice);
    if (mode.parameters.maxFeePerGas !== undefined) request.maxFeePerGas = toHex(mode.parameters.maxFeePerGas);
    if (mode.parameters.maxPriorityFeePerGas !== undefined) request.maxPriorityFeePerGas = toHex(mode.parameters.maxPriorityFeePerGas);
    try {
      const publicEstimate = await publicClient.estimateGas({ account, data, value: 0n, ...mode.parameters });
      lines.push(`${mode.label} public eth_estimateGas: ${publicEstimate} gas`);
      try {
        const walletEstimateRaw = await provider.request({ method: "eth_estimateGas", params: [request] });
        const walletEstimate = BigInt(String(walletEstimateRaw));
        if (walletEstimate === 0n) throw new Error("Wallet RPC returned zero gas for contract creation.");
        lines.push(`${mode.label} wallet eth_estimateGas: ${walletEstimate} gas`);
        if (!selected) selected = { label: mode.label, gas: publicEstimate > walletEstimate ? publicEstimate : walletEstimate, feePerGas: mode.feePerGas, parameters: mode.parameters };
      } catch (error) {
        lines.push(`${mode.label} wallet eth_estimateGas FAILED: ${explainError(error)}`);
      }
    } catch (error) {
      lines.push(`${mode.label} public eth_estimateGas FAILED: ${explainError(error)}`);
    }
  }
  lines.push(selected ? `Selected preflight estimate: ${selected.label}; gas estimate: ${selected.gas}` : "No transaction format passed both RPC estimates. Sending is disabled.");
  lines.push(`Planned eth_sendTransaction: from ${account}; data hash ${keccak256(data)}; value 0x0; to/type/gas/gasPrice/maxFeePerGas/maxPriorityFeePerGas omitted. OKX Wallet chooses fees.`);
  element("diagnostics").textContent = lines.join("\n");
  if (!selected || selected.label !== "wallet default") throw new Error("The minimal creation request did not pass both RPC gas estimates. Sending is disabled; copy diagnostics.");
  return selected;
}

async function estimateFee(choice: GasChoice, targetId: string) {
  const [gasPrice, balance] = await Promise.all([
    publicClient.getGasPrice(),
    publicClient.getBalance({ address: account! }),
  ]);
  const fee = choice.gas * gasPrice;
  const buffer = choice.gas * choice.feePerGas * 12n / 10n;
  element(targetId).textContent = `${choice.gas.toLocaleString()} gas, wallet-managed fees. Indicative fee at current gas price ≈ ${formatEther(fee)} OKB; wallet quote may differ. Balance: ${formatEther(balance)} OKB.`;
  if (balance < buffer) throw new Error(`Wallet balance is below the estimated fee plus a 20% buffer (${formatEther(buffer)} OKB).`);
}

async function sendCreation(data: Hex, gasLimit?: bigint): Promise<Hex> {
  if (!account) throw new Error("Connect OKX Wallet first.");
  const provider = injectedProvider();
  if (!provider) throw new Error("OKX Wallet provider is unavailable.");
  const transaction: Record<string, string> = { from: account, data, value: "0x0" };
  if (gasLimit !== undefined) transaction.gas = toHex(gasLimit);
  element("diagnostics").textContent += `\nWallet request: ${JSON.stringify({ ...transaction, data: `[${(data.length - 2) / 2} bytes; ${keccak256(data)}]` })}; to/type/fee fields omitted.`;
  const result = await provider.request({ method: "eth_sendTransaction", params: [transaction] });
  if (typeof result !== "string" || !/^0x[\da-fA-F]{64}$/.test(result)) throw new Error(`Wallet returned an invalid transaction hash: ${String(result).slice(0, 200)}`);
  return result as Hex;
}

async function preflightGasLimit(data: Hex, choice: GasChoice, targetId: string): Promise<bigint> {
  if (!account) throw new Error("Connect OKX Wallet first.");
  const gasLimit = (choice.gas * 120n + 99n) / 100n;
  const request = { from: account, data, value: "0x0", gas: toHex(gasLimit) };
  const [publicEstimate, walletRaw, gasPrice, balance] = await Promise.all([
    publicClient.estimateGas({ account, data, value: 0n, gas: gasLimit }),
    injectedProvider()!.request({ method: "eth_estimateGas", params: [request] }),
    publicClient.getGasPrice(),
    publicClient.getBalance({ address: account }),
  ]);
  const walletEstimate = BigInt(String(walletRaw));
  if (!walletEstimate || publicEstimate > gasLimit || walletEstimate > gasLimit) throw new Error("Gas-limit retry failed preflight; no transaction was sent.");
  const indicativeLimitFee = gasLimit * gasPrice;
  element("diagnostics").textContent += `\nGas-limit retry preflight: public ${publicEstimate}; wallet ${walletEstimate}; supplied limit ${gasLimit}; wallet still chooses the fee price.`;
  element(targetId).textContent = `${choice.gas.toLocaleString()} gas estimated; retry limit ${gasLimit.toLocaleString()} gas (+20%). At the current gas price, actual estimated fee ≈ ${formatEther(choice.gas * gasPrice)} OKB; full-limit cost ≈ ${formatEther(indicativeLimitFee)} OKB. Wallet quote may differ. Balance: ${formatEther(balance)} OKB.`;
  if (balance < indicativeLimitFee) throw new Error("Balance is below the indicative full-limit fee. Do not approve the retry.");
  return gasLimit;
}

async function run(action: () => Promise<void>) {
  setBusy(true);
  try { await action(); } catch (error) { showError(error); } finally { setBusy(false); }
}

button("connect").addEventListener("click", () => void run(async () => {
  const connection = await connectInjectedWallet();
  if (XLAYER_CHAIN_ID !== 196) throw new Error("This deployment page is configured only for X Layer mainnet, chain 196.");
  if ((await publicClient.getChainId()) !== 196) throw new Error("RPC is not on X Layer mainnet.");
  const code = await publicClient.getBytecode({ address: tapeoutProcessor });
  if (!code || keccak256(code).toLowerCase() !== EXPECTED_PROCESSOR_HASH) {
    throw new Error("TapeOut processor bytecode differs from the verified report. Deployment is disabled.");
  }
  account = connection.address;
  clients = { publicClient, wallet: connection.wallet };
  processorVerified = true;
  tokenChoice = undefined;
  arcadeChoice = undefined;
  tokenGasRetry = false;
  arcadeGasRetry = false;
  const saved = localStorage.getItem(RECORD_KEY);
  records = undefined;
  if (saved) {
    const parsed = JSON.parse(saved) as Records;
    if (parsed.chainId === 196 && parsed.deployer.toLowerCase() === account.toLowerCase() && parsed.processor.toLowerCase() === tapeoutProcessor.toLowerCase()) {
      if (parsed.token) {
        await verifyToken(parsed.token.address);
      }
      if (parsed.arcade) {
        if (!parsed.token) throw new Error("Saved arcade record has no token deployment.");
        await verifyArcade(parsed.arcade.address, parsed.token.address, account);
      }
      records = parsed;
    }
  }
  records ||= { chainId: 196, deployer: account, processor: tapeoutProcessor };
  element("wallet").textContent = `Connected: ${account}`;
  element("processor").textContent = `Verified processor: ${tapeoutProcessor} (bytecode hash matches report)`;
  element("balance").textContent = `Balance: ${formatEther(await publicClient.getBalance({ address: account }))} OKB`;
  renderRecords();
  if (records.pendingTokenTx && !records.token) {
    const hash = records.pendingTokenTx;
    records.token = await confirmDeployment(hash);
    delete records.pendingTokenTx;
    saveRecords();
  }
  if (records.pendingArcadeTx && !records.arcade) {
    const hash = records.pendingArcadeTx;
    records.arcade = await confirmDeployment(hash);
    delete records.pendingArcadeTx;
    saveRecords();
  }
  say("Connected. Estimate the token fee before asking OKX Wallet to approve its deployment.");
}));

button("estimate-token").addEventListener("click", () => void run(async () => {
  tokenChoice = undefined;
  tokenGasRetry = false;
  tokenChoice = await inspectCreation(encodeDeployData({ abi: tokenAbi, bytecode: tokenBytecode }), "token");
  await estimateFee(tokenChoice, "token-fee");
  say("Token simulations passed through both RPC paths. Review the indicative fee before requesting wallet approval.");
}));

button("deploy-token").addEventListener("click", () => void run(async () => {
  if (!clients || !account || !tokenChoice || !records || !processorVerified) throw new Error("Estimate the token fee first.");
  tokenChoice = await inspectCreation(encodeDeployData({ abi: tokenAbi, bytecode: tokenBytecode }), "token");
  await estimateFee(tokenChoice, "token-fee");
  say("Review the demo token transaction in OKX Wallet. Do not approve if the wallet shows an estimation or safety warning.");
  let hash: Hex;
  try {
    hash = await sendCreation(encodeDeployData({ abi: tokenAbi, bytecode: tokenBytecode }));
  } catch (error) {
    tokenGasRetry = !isUserRejection(error) && isFeeEstimationError(error);
    if (tokenGasRetry) element("diagnostics").textContent += "\nMinimal wallet request failed fee estimation. A separate retry with an independently estimated gas limit is now available; it requires a new wallet approval.";
    throw error;
  }
  tokenGasRetry = false;
  records.pendingTokenTx = hash;
  saveRecords();
  records.token = await confirmDeployment(hash);
  await verifyToken(records.token.address);
  delete records.pendingTokenTx;
  saveRecords();
  say("Demo token confirmed. Estimate the arcade fee next.");
}));

button("retry-token-gas").addEventListener("click", () => void run(async () => {
  if (!clients || !account || !tokenChoice || !records || !processorVerified || !tokenGasRetry) throw new Error("Try the minimal wallet request first.");
  const data = encodeDeployData({ abi: tokenAbi, bytecode: tokenBytecode });
  tokenChoice = await inspectCreation(data, "token");
  const limit = await preflightGasLimit(data, tokenChoice, "token-fee");
  say("Review the gas-limit retry in OKX Wallet. Stop if it still shows a fee-estimation or safety warning.");
  const hash = await sendCreation(data, limit);
  tokenGasRetry = false;
  records.pendingTokenTx = hash;
  saveRecords();
  records.token = await confirmDeployment(hash);
  await verifyToken(records.token.address);
  delete records.pendingTokenTx;
  saveRecords();
  say("Demo token confirmed. Estimate the arcade fee next.");
}));

button("estimate-arcade").addEventListener("click", () => void run(async () => {
  if (!records?.token || !account || !isAddress(records.token.address)) throw new Error("Confirm the token deployment first.");
  arcadeChoice = undefined;
  arcadeGasRetry = false;
  arcadeChoice = await inspectCreation(encodeDeployData({
    abi: arcadeAbi, bytecode: arcadeBytecode,
    args: [records.token.address, tapeoutProcessor, account, 500n, "0x0000000000000000000000000000000000000000"],
  }), "arcade");
  await estimateFee(arcadeChoice, "arcade-fee");
  say("Arcade simulations passed through both RPC paths. Review the indicative fee before requesting wallet approval.");
}));

button("deploy-arcade").addEventListener("click", () => void run(async () => {
  if (!clients || !account || !arcadeChoice || !records?.token || !processorVerified) throw new Error("Estimate the arcade fee first.");
  arcadeChoice = await inspectCreation(encodeDeployData({
    abi: arcadeAbi, bytecode: arcadeBytecode,
    args: [records.token.address, tapeoutProcessor, account, 500n, "0x0000000000000000000000000000000000000000"],
  }), "arcade");
  await estimateFee(arcadeChoice, "arcade-fee");
  say("Review the arcade transaction in OKX Wallet. Do not approve if the wallet shows an estimation or safety warning.");
  let hash: Hex;
  try {
    hash = await sendCreation(encodeDeployData({
      abi: arcadeAbi, bytecode: arcadeBytecode,
      args: [records.token.address, tapeoutProcessor, account, 500n, "0x0000000000000000000000000000000000000000"],
    }));
  } catch (error) {
    arcadeGasRetry = !isUserRejection(error) && isFeeEstimationError(error);
    if (arcadeGasRetry) element("diagnostics").textContent += "\nMinimal wallet request failed fee estimation. A separate retry with an independently estimated gas limit is now available; it requires a new wallet approval.";
    throw error;
  }
  arcadeGasRetry = false;
  records.pendingArcadeTx = hash;
  saveRecords();
  records.arcade = await confirmDeployment(hash);
  delete records.pendingArcadeTx;
  try {
    await verifyArcade(records.arcade.address, records.token.address, account);
  } catch (error) {
    saveRecords();
    throw error;
  }
  saveRecords();
  say("Onile arcade confirmed. Copy the records and share them for frontend configuration.");
}));

button("retry-arcade-gas").addEventListener("click", () => void run(async () => {
  if (!clients || !account || !arcadeChoice || !records?.token || !processorVerified || !arcadeGasRetry) throw new Error("Try the minimal wallet request first.");
  const data = encodeDeployData({
    abi: arcadeAbi, bytecode: arcadeBytecode,
    args: [records.token.address, tapeoutProcessor, account, 500n, "0x0000000000000000000000000000000000000000"],
  });
  arcadeChoice = await inspectCreation(data, "arcade");
  const limit = await preflightGasLimit(data, arcadeChoice, "arcade-fee");
  say("Review the gas-limit retry in OKX Wallet. Stop if it still shows a fee-estimation or safety warning.");
  const hash = await sendCreation(data, limit);
  arcadeGasRetry = false;
  records.pendingArcadeTx = hash;
  saveRecords();
  records.arcade = await confirmDeployment(hash);
  delete records.pendingArcadeTx;
  await verifyArcade(records.arcade.address, records.token.address, account);
  saveRecords();
  say("Onile arcade confirmed. Copy the records and share them for frontend configuration.");
}));

button("copy-records").addEventListener("click", () => void run(async () => {
  if (!records) return;
  await navigator.clipboard.writeText(JSON.stringify(records, null, 2));
  say("Confirmed deployment records copied.");
}));

button("copy-diagnostics").addEventListener("click", () => void run(async () => {
  await navigator.clipboard.writeText(element("diagnostics").textContent || "");
  say("Wallet and RPC diagnostics copied. They contain public addresses and transaction data only.");
}));
