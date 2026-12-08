import { config } from "./config";

/** User-editable settings persisted in localStorage. */
export interface Settings {
  mode: "demo" | "gno";
  gno: { chainId: string; rpcUrl: string; pkgPath: string; webUrl: string };
  useOllama: boolean;
  ollamaUrl: string;
  ollamaModel: string;
  gatewayUrl: string;
}

const KEY = "fixtrace.settings.v1";

export const DEFAULT_SETTINGS: Settings = {
  mode: config.defaultMode,
  gno: {
    chainId: config.gno.chainId,
    rpcUrl: config.gno.rpcUrl,
    pkgPath: config.gno.pkgPath,
    webUrl: config.gno.webUrl,
  },
  useOllama: true,
  ollamaUrl: config.ollama.url,
  ollamaModel: config.ollama.model,
  gatewayUrl: config.gatewayUrl,
};

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const saved = JSON.parse(raw) as Partial<Settings>;
    return { ...DEFAULT_SETTINGS, ...saved, gno: { ...DEFAULT_SETTINGS.gno, ...saved.gno } };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function clearSettings() {
  localStorage.removeItem(KEY);
}
