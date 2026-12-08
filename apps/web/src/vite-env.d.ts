/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIXTRACE_MODE?: string;
  readonly VITE_GNO_CHAIN_ID?: string;
  readonly VITE_GNO_RPC_URL?: string;
  readonly VITE_GNO_PKG_PATH?: string;
  readonly VITE_GNO_WEB_URL?: string;
  readonly VITE_TX_EXPLORER?: string;
  readonly VITE_GAS_FEE?: string;
  readonly VITE_GAS_WANTED?: string;
  readonly VITE_OLLAMA_URL?: string;
  readonly VITE_OLLAMA_MODEL?: string;
  readonly VITE_GATEWAY_URL?: string;
  readonly VITE_PUBLIC_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
