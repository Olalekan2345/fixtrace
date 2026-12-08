/** Per-browser preferences. Nothing here is secret or sent anywhere by default. */
import { useSyncExternalStore } from "react";

export interface Prefs {
  /** Explicit opt-in to paraphrase rule-based explanations with a local Ollama model. */
  ollamaEnabled: boolean;
  ollamaUrl: string;
  ollamaModel: string;
}

const KEY = "fixtrace.prefs.v2";
export const DEFAULT_PREFS: Prefs = { ollamaEnabled: false, ollamaUrl: "http://localhost:11434", ollamaModel: "" };

let current: Prefs = load();
const listeners = new Set<() => void>();

function load(): Prefs {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<Prefs>;
    return {
      ollamaEnabled: p.ollamaEnabled === true,
      ollamaUrl: typeof p.ollamaUrl === "string" ? p.ollamaUrl : DEFAULT_PREFS.ollamaUrl,
      ollamaModel: typeof p.ollamaModel === "string" ? p.ollamaModel : "",
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function getPrefs(): Prefs {
  return current;
}

export function setPrefs(patch: Partial<Prefs>) {
  current = { ...current, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // storage unavailable (private mode): keep in memory only
  }
  listeners.forEach((l) => l());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => DEFAULT_PREFS,
  );
}
