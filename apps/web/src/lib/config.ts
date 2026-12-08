/** Build-time configuration from VITE_* env vars, with sensible defaults. */
const env = import.meta.env;

const pkgPath = (env.VITE_GNO_PKG_PATH ?? "").trim();

export const config = {
  defaultMode: (env.VITE_FIXTRACE_MODE === "gno" || env.VITE_FIXTRACE_MODE === "demo"
    ? env.VITE_FIXTRACE_MODE
    : pkgPath
      ? "gno"
      : "demo") as "gno" | "demo",
  gno: {
    chainId: env.VITE_GNO_CHAIN_ID || "onyx-1",
    rpcUrl: env.VITE_GNO_RPC_URL || "https://rpc.onyx.testnets.gno.land:443",
    pkgPath,
    webUrl: (env.VITE_GNO_WEB_URL || "https://onyx.testnets.gno.land").replace(/\/$/, ""),
    txExplorer: env.VITE_TX_EXPLORER || "https://gnoscan.io/transactions/details?txhash={hash}&chainId={chainId}",
    gasFee: Number(env.VITE_GAS_FEE) || 1_000_000,
    gasWanted: Number(env.VITE_GAS_WANTED) || 20_000_000,
  },
  ollama: {
    url: env.VITE_OLLAMA_URL || "http://localhost:11434",
    model: env.VITE_OLLAMA_MODEL || "llama3.2",
  },
  gatewayUrl: env.VITE_GATEWAY_URL || "http://localhost:8787",
  publicUrl: (env.VITE_PUBLIC_URL || "").replace(/\/$/, ""),
  faucetUrl: "https://faucet.gno.land",
  adenaUrl: "https://www.adena.app",
} as const;

export function publicBaseUrl(): string {
  return config.publicUrl || window.location.origin;
}
