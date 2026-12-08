/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GNO_CHAIN_ID?: string;
  readonly VITE_GNO_RPC_URL?: string;
  readonly VITE_GNO_PKG_PATH?: string;
  readonly VITE_GNO_WEB_URL?: string;
  readonly VITE_TX_EXPLORER_TEMPLATE?: string;
  readonly VITE_PUBLIC_URL?: string;
  readonly VITE_REPO_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
