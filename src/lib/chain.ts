import {
  createPublicClient,
  createWalletClient,
  custom,
  defineChain,
  http,
  type Address,
  type PublicClient,
  type WalletClient,
} from "viem";

export const XLAYER_CHAIN_ID = Number(import.meta.env.VITE_CHAIN_ID || 196);
export const xLayer = defineChain({
  id: XLAYER_CHAIN_ID,
  name: XLAYER_CHAIN_ID === 1952 ? "X Layer testnet" : "X Layer mainnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: {
    default: { http: [import.meta.env.VITE_XLAYER_RPC_URL || "https://rpc.xlayer.tech"] },
  },
  blockExplorers: {
    default: { name: "OKX Explorer", url: import.meta.env.VITE_XLAYER_EXPLORER_URL || "https://www.okx.com/web3/explorer/xlayer" },
  },
});

export const onileAddress = (import.meta.env.VITE_ONILE_CONTRACT_ADDRESS || "0x4fA497006CC9552D28b6BA32e285E1fd7D03859d") as Address;
export const tokenAddress = (import.meta.env.VITE_DEMO_TOKEN_ADDRESS || "0xcBD65969F6F6648A5A5e4736117F679D4e16be09") as Address;
export const tapeoutProcessor = (import.meta.env.VITE_TAPEOUT_PROCESSOR_ADDRESS || "0xB04EB79D1A5EECaabAAfF7B77d7c27578EE693FF") as Address;

export const publicClient = createPublicClient({
  chain: xLayer,
  transport: http(import.meta.env.VITE_XLAYER_RPC_URL || "https://rpc.xlayer.tech"),
});

export function injectedProvider() {
  return window.okxwallet || window.ethereum;
}

export function createConnectedWallet(): WalletClient | null {
  const provider = injectedProvider();
  if (!provider) return null;
  return createWalletClient({ chain: xLayer, transport: custom(provider) });
}

export async function connectInjectedWallet(): Promise<{ address: Address; wallet: WalletClient }> {
  const provider = injectedProvider();
  if (!provider) throw new Error("Install OKX Wallet or another EIP-1193 wallet to connect.");
  const accounts = (await provider.request({ method: "eth_requestAccounts" })) as string[];
  if (!accounts[0]) throw new Error("Wallet did not return an account.");
  await switchToXLayer(provider);
  const wallet = createConnectedWallet();
  if (!wallet) throw new Error("Wallet provider unavailable.");
  // Switching chains can also change the selected account in an injected wallet.
  const selected = (await wallet.getAddresses())[0];
  if (!selected) throw new Error("Wallet did not return an account on X Layer.");
  return { address: selected, wallet };
}

export async function switchToXLayer(provider = injectedProvider()) {
  if (!provider) throw new Error("Wallet provider unavailable.");
  const chainHex = `0x${XLAYER_CHAIN_ID.toString(16)}`;
  try {
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: chainHex }] });
  } catch (error) {
    const code = (error as { code?: number }).code;
    if (code !== 4902) throw error;
    await provider.request({
      method: "wallet_addEthereumChain",
      params: [{
        chainId: chainHex,
        chainName: xLayer.name,
        nativeCurrency: xLayer.nativeCurrency,
        rpcUrls: [xLayer.rpcUrls.default.http[0]],
        blockExplorerUrls: [xLayer.blockExplorers.default.url],
      }],
    });
  }
}

export function isLiveConfigured() {
  return Boolean(onileAddress && tokenAddress && /^0x[a-fA-F0-9]{40}$/.test(onileAddress) && /^0x[a-fA-F0-9]{40}$/.test(tokenAddress));
}

export function explorerTx(hash: string) {
  return `${xLayer.blockExplorers.default.url}/tx/${hash}`;
}

export type Clients = { publicClient: PublicClient; wallet: WalletClient };
