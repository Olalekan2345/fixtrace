import { useState } from "react";
import { Address, KeyValue, Notice, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { useApp } from "@/lib/app";
import { config, gnowebRealmUrl, liveConfigured } from "@/lib/config";
import { listModels } from "@/lib/ollama";
import { setPrefs, usePrefs } from "@/lib/settings";

export function SettingsPage() {
  const { mode, setMode, chain, account, adenaDetected } = useApp();
  const prefs = usePrefs();
  const [models, setModels] = useState<string[] | null>(null);
  const [modelError, setModelError] = useState("");
  const realmLink = gnowebRealmUrl();

  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Settings" />

      <Card>
        <CardHeader>
          <CardTitle>Network</CardTitle>
          <CardDescription>Set at build time by whoever deployed this site. Shown so you can check what you are signing against.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <KeyValue
            items={[
              ["Chain ID", <code key="c" className="font-mono">{config.chainId}</code>],
              ["RPC", <code key="r" className="break-all font-mono text-xs">{config.rpcUrl}</code>],
              ["Realm", liveConfigured ? <code key="p" className="break-all font-mono text-xs">{config.pkgPath}</code> : "Not configured"],
              [
                "RPC status",
                chain.status === "ok"
                  ? `Reachable · block ${chain.height}`
                  : chain.status === "mismatch"
                    ? `Wrong chain (${chain.chainId})`
                    : chain.status === "unreachable"
                      ? "Unreachable"
                      : liveConfigured
                        ? "Checking…"
                        : "—",
              ],
              ["Wallet", adenaDetected === false ? "Adena not installed" : account ? <Address key="a" value={account.address} /> : "Not connected"],
              ["Wallet network", account?.chainId ?? "—"],
            ]}
          />
          {realmLink && (
            <p className="text-sm">
              Realm source and render:{" "}
              <a href={realmLink} target="_blank" rel="noreferrer" className="text-primary underline">
                {realmLink}
              </a>
            </p>
          )}
          <Field label="Data source" htmlFor="st-mode">
            <Select id="st-mode" value={mode} onChange={(e) => setMode(e.target.value as "live" | "sample")}>
              <option value="live" disabled={!liveConfigured}>
                Live chain ({config.chainId})
              </option>
              <option value="sample">Sample data (read-only, not on-chain)</option>
            </Select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Plain-language paraphrase (optional)</CardTitle>
          <CardDescription>
            Diagnostic explanations come from a fixed rule library and are labelled “Rule-based”. If you run{" "}
            <a href="https://ollama.com" target="_blank" rel="noreferrer" className="underline">
              Ollama
            </a>{" "}
            on your own computer, FIXTRACE can ask it to reword known explanations. Off by default.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={prefs.ollamaEnabled} onChange={(e) => setPrefs({ ollamaEnabled: e.target.checked })} className="mt-0.5" />
            <span>
              Allow this page to send rule-based explanation text (never wallet data, files or unknown codes) to my Ollama server when I press
              “Plain-language paraphrase”.
            </span>
          </label>
          {prefs.ollamaEnabled && (
            <>
              <Field label="Ollama URL" htmlFor="st-ourl" hint="Usually http://localhost:11434. For a site not served from localhost, start Ollama with OLLAMA_ORIGINS set to this site's origin.">
                <Input id="st-ourl" value={prefs.ollamaUrl} onChange={(e) => setPrefs({ ollamaUrl: e.target.value.trim() })} />
              </Field>
              <div className="flex flex-wrap items-end gap-2">
                <Button
                  variant="outline"
                  onClick={async () => {
                    setModelError("");
                    try {
                      setModels(await listModels(prefs.ollamaUrl));
                    } catch (e) {
                      setModels(null);
                      setModelError(`Could not list models: ${(e as Error).message}. Is Ollama running and allowed for this origin?`);
                    }
                  }}
                >
                  Load installed models
                </Button>
                {models && (
                  <Field label="Model" htmlFor="st-model" className="min-w-56">
                    <Select id="st-model" value={prefs.ollamaModel} onChange={(e) => setPrefs({ ollamaModel: e.target.value })}>
                      <option value="">Choose…</option>
                      {models.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
              </div>
              {models && models.length === 0 && <p className="text-sm text-muted-foreground">No models installed. Run “ollama pull &lt;model&gt;” first.</p>}
              {modelError && <p className="text-sm text-destructive">{modelError}</p>}
              {prefs.ollamaModel && <Notice tone="success">Using {prefs.ollamaModel}. Paraphrases are checked and discarded if they add codes, numbers, links or certainty.</Notice>}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
