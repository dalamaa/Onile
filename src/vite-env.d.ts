/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_XLAYER_RPC_URL?: string;
  readonly VITE_XLAYER_EXPLORER_URL?: string;
  readonly VITE_ONILE_CONTRACT_ADDRESS?: string;
  readonly VITE_DEMO_TOKEN_ADDRESS?: string;
  readonly VITE_TAPEOUT_PROCESSOR_ADDRESS?: string;
  readonly VITE_CHAIN_ID?: string;
  readonly VITE_DEMO_MODE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
}

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
    okxwallet?: Eip1193Provider;
  }
}

export {};
