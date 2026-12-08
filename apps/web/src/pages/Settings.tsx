import { useEffect, useState } from "react";
import { CheckCircle2, Cpu, Database, ExternalLink, Loader2, RotateCcw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { checkOllama, type OllamaStatus } from "@fixtrace/ai";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { GnoClient } from "@/lib/chain/gno";
import { resetDemoLedger } from "@/lib/chain/demo";
import { config } from "@/lib/config";
import { DEFAULT_SETTINGS, type Settings } from "@/lib/settings";
import { useFixTrace } from "@/lib/store";
import { cn, errorMessage } from "@/lib/utils";

type Check = { state: "idle" | "busy" | "ok" | "fail"; message?: string };

function CheckResult({ check }: { check: Check }) {
  if (check.state === "idle") return null;
  if (check.state === "busy") return <Loader2 className="size-4 animate-spin text-muted-foreground" />;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm", check.state === "ok" ? "text-green-700" : "text-red-700")}>
      {check.state === "ok" ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />} {check.message}
    </span>
  );
}

export function SettingsPage() {
  const { settings, updateSettings, mode, refresh } = useFixTrace();
  const [draft, setDraft] = useState<Settings>(settings);
  const [gnoCheck, setGnoCheck] = useState<Check>({ state: "idle" });
  const [aiCheck, setAiCheck] = useState<Check>({ state: "idle" });
  const [gwCheck, setGwCheck] = useState<Check>({ state: "idle" });
  useEffect(() => setDraft(settings), [settings]);

  const setGno = (patch: Partial<Settings["gno"]>) => setDraft((d) => ({ ...d, gno: { ...d.gno, ...patch } }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);

  const testGno = async () => {
    setGnoCheck({ state: "busy" });
    try {
      const c = new GnoClient({ ...draft.gno, txExplorer: config.gno.txExplorer, gasFee: config.gno.gasFee, gasWanted: config.gno.gasWanted });
      const stats = JSON.parse(await c.qeval("Stats()")) as { equipment: number; records: number };
      setGnoCheck({ state: "ok", message: `Realm reachable · ${stats.equipment} passports, ${stats.records} records` });
    } catch (e) {
      setGnoCheck({ state: "fail", message: errorMessage(e) });
    }
  };

  const testAi = async () => {
    setAiCheck({ state: "busy" });
    const s: OllamaStatus = await checkOllama({ baseUrl: draft.ollamaUrl, model: draft.ollamaModel });
    if (!s.available) setAiCheck({ state: "fail", message: `Not reachable (${s.error ?? "offline"}). Run "ollama serve".` });
    else if (!s.modelInstalled) setAiCheck({ state: "fail", message: `Running, but run "ollama pull ${draft.ollamaModel}". Installed: ${s.models.join(", ") || "none"}` });
    else setAiCheck({ state: "ok", message: `Ready · ${s.models.length} model(s) installed` });
  };

  const testGateway = async () => {
    setGwCheck({ state: "busy" });
    try {
      const res = await fetch(new URL("/api/health", draft.gatewayUrl));
      const body = (await res.json()) as { mode: string; connected: boolean; error?: string };
      setGwCheck(body.connected ? { state: "ok", message: `Online · ${body.mode} mode` } : { state: "fail", message: body.error ?? "Adapter not connected" });
    } catch {
      setGwCheck({ state: "fail", message: 'Not reachable. Start it with "pnpm gateway".' });
    }
  };

  return (
    <>
      <PageHeader
        title="Settings"
        description="Choose where data lives and configure the AI and gateway services."
        actions={
          <Button
            disabled={!dirty}
            onClick={() => {
              updateSettings(draft);
              toast.success("Settings saved");
            }}
          >
            Save changes
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Data mode</CardTitle>
            <CardDescription>Currently using: {mode === "gno" ? `Gno.land (${settings.gno.chainId})` : "Demo ledger"}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["demo", Cpu, "Demo ledger", "Runs entirely in this browser with a sample fleet and switchable demo identities. Same rules as the realm. Nothing is published."],
                ["gno", Database, "Gno.land", "Reads from the FIXTRACE realm over RPC (public) and signs transactions with your Adena wallet."],
              ] as const
            ).map(([value, Icon, title, desc]) => (
              <button
                key={value}
                onClick={() => setDraft((d) => ({ ...d, mode: value }))}
                className={cn(
                  "flex gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer",
                  draft.mode === value ? "border-primary bg-primary-soft/40 ring-1 ring-primary" : "hover:bg-muted/40",
                )}
              >
                <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{desc}</span>
                </span>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Gno.land network</CardTitle>
            <CardDescription>
              Deploy the realm with <code className="font-mono text-xs">pnpm deploy:contracts</code> and paste the package path below.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label="Realm package path" htmlFor="st-pkg" hint="e.g. gno.land/r/<your-namespace>/fixtrace">
              <Input id="st-pkg" value={draft.gno.pkgPath} onChange={(e) => setGno({ pkgPath: e.target.value })} placeholder="gno.land/r/…/fixtrace" className="font-mono" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Chain ID" htmlFor="st-chain">
                <Input id="st-chain" value={draft.gno.chainId} onChange={(e) => setGno({ chainId: e.target.value })} className="font-mono" />
              </Field>
              <Field label="gnoweb URL" htmlFor="st-web">
                <Input id="st-web" value={draft.gno.webUrl} onChange={(e) => setGno({ webUrl: e.target.value })} className="font-mono" />
              </Field>
            </div>
            <Field label="RPC endpoint" htmlFor="st-rpc">
              <Input id="st-rpc" value={draft.gno.rpcUrl} onChange={(e) => setGno({ rpcUrl: e.target.value })} className="font-mono" />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={() => void testGno()} disabled={!draft.gno.pkgPath}>
                Test connection
              </Button>
              <CheckResult check={gnoCheck} />
            </div>
            <div className="flex flex-wrap gap-3 text-sm">
              <a className="inline-flex items-center gap-1 text-primary hover:underline" href={config.adenaUrl} target="_blank" rel="noreferrer">
                Get Adena <ExternalLink className="size-3" />
              </a>
              <a className="inline-flex items-center gap-1 text-primary hover:underline" href={config.faucetUrl} target="_blank" rel="noreferrer">
                Testnet faucet <ExternalLink className="size-3" />
              </a>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>AI diagnostics (Ollama)</CardTitle>
              <CardDescription>Local and free. When unavailable, the built-in rules engine is used.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={draft.useOllama} onChange={(e) => setDraft((d) => ({ ...d, useOllama: e.target.checked }))} className="size-4 accent-[var(--color-primary)]" />
                Use Ollama when available
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Ollama URL" htmlFor="st-ollama">
                  <Input id="st-ollama" value={draft.ollamaUrl} onChange={(e) => setDraft((d) => ({ ...d, ollamaUrl: e.target.value }))} className="font-mono" />
                </Field>
                <Field label="Model" htmlFor="st-model">
                  <Input id="st-model" value={draft.ollamaModel} onChange={(e) => setDraft((d) => ({ ...d, ollamaModel: e.target.value }))} className="font-mono" />
                </Field>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={() => void testAi()}>
                  Test Ollama
                </Button>
                <CheckResult check={aiCheck} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Data gateway</CardTitle>
              <CardDescription>CAN/OBD-II bridge (simulator or ELM327 adapter).</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Field label="Gateway URL" htmlFor="st-gw">
                <Input id="st-gw" value={draft.gatewayUrl} onChange={(e) => setDraft((d) => ({ ...d, gatewayUrl: e.target.value }))} className="font-mono" />
              </Field>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="outline" onClick={() => void testGateway()}>
                  Test gateway
                </Button>
                <CheckResult check={gwCheck} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Reset</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  resetDemoLedger();
                  refresh();
                  toast.success("Demo ledger reset to the sample fleet");
                }}
              >
                <RotateCcw /> Reset demo data
              </Button>
              <Button variant="ghost" onClick={() => setDraft(DEFAULT_SETTINGS)}>
                Restore default settings
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
