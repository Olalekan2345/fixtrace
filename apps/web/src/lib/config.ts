/**
 * Build-time configuration from VITE_* variables (see .env.example).
 *
 * Only public values live here: chain id, RPC URL, realm path. Never put a
 * private key, mnemonic or password in a VITE_* variable: everything here is
 * shipped to the browser.
 */
const env = import.meta.env;

function clean(v: string | undefined): string {
  return (v ?? "").trim().replace(/\/+$/, "");
}

const pkgPath = clean(env.VITE_GNO_PKG_PATH);

export const config = {
  chainId: clean(env.VITE_GNO_CHAIN_ID) || "onyx-1",
  rpcUrl: clean(env.VITE_GNO_RPC_URL) || "https://rpc.onyx.testnets.gno.land:443",
  /** Deployed realm path, e.g. gno.land/r/g1…/fixtrace. Empty = live mode unavailable. */
  pkgPath,
  /** gnoweb base for "view on chain" links, e.g. https://onyx.testnets.gno.land */
  gnowebUrl: clean(env.VITE_GNO_WEB_URL),
  /**
   * Optional transaction explorer URL template with {hash} and {chainId}.
   * Left empty unless the deployer has checked the template works.
   */
  txExplorerTemplate: clean(env.VITE_TX_EXPLORER_TEMPLATE),
  /** Public origin used in QR codes; defaults to the current origin. */
  publicUrl: clean(env.VITE_PUBLIC_URL),
  faucetUrl: "https://faucet.gno.land",
  adenaUrl: "https://www.adena.app",
  repoUrl: clean(env.VITE_REPO_URL),
} as const;

export const liveConfigured = /^gno\.land\/r\/[a-z0-9_]+(\/[a-z0-9_]+)*\/fixtrace$/.test(pkgPath);

export function publicBaseUrl(): string {
  return config.publicUrl || window.location.origin;
}

export function gnowebRealmUrl(assetId?: string): string | null {
  if (!config.gnowebUrl || !liveConfigured) return null;
  const path = `${config.gnowebUrl}/${pkgPath.replace(/^gno\.land\//, "")}`;
  return assetId ? `${path}:${assetId}` : path;
}

export function txExplorerUrl(hash: string): string | null {
  if (!config.txExplorerTemplate || !hash) return null;
  return config.txExplorerTemplate.replace("{hash}", encodeURIComponent(hash)).replace("{chainId}", encodeURIComponent(config.chainId));
}
