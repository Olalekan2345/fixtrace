import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Bot, Loader2, Save, Sparkles } from "lucide-react";
import { checkOllama, diagnose, type DiagnosisResult, type OllamaStatus } from "@fixtrace/ai";
import { equipmentName, formatUsage, parseDtcList } from "@fixtrace/shared";
import { PageHeader } from "@/components/common";
import { AddRecordDialog, type RecordDraft } from "@/components/Dialogs";
import { DiagnosisView } from "@/components/DiagnosisView";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { useFleet } from "@/lib/hooks";
import { useFixTrace } from "@/lib/store";

const EXAMPLES = ["P0401", "P0300, P0302", "P0171, P0300", "P0420", "U0100, U0121", "P2463"];

export function DiagnosticsPage() {
  const { settings } = useFixTrace();
  const [params] = useSearchParams();
  const fleet = useFleet();
  const [codesText, setCodesText] = useState(params.get("codes")?.replace(/,/g, ", ") ?? "");
  const [equipmentId, setEquipmentId] = useState(params.get("equipment") ?? "");
  const [symptoms, setSymptoms] = useState("");
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [ollama, setOllama] = useState<OllamaStatus | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);

  const equipment = useMemo(() => fleet.data?.find((f) => f.equipment.id === equipmentId)?.equipment ?? null, [fleet.data, equipmentId]);
  const codes = parseDtcList(codesText);
  const invalid = codesText.split(/[\s,;]+/).filter((t) => t && !parseDtcList(t).length);

  useEffect(() => {
    if (!settings.useOllama) return setOllama(null);
    void checkOllama({ baseUrl: settings.ollamaUrl, model: settings.ollamaModel }).then(setOllama);
  }, [settings.useOllama, settings.ollamaUrl, settings.ollamaModel]);

  const analyze = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!codes.length) return;
    setBusy(true);
    const useAi = settings.useOllama && !!ollama?.available && ollama.modelInstalled;
    const res = await diagnose(
      codes,
      {
        equipment: equipment ? `${equipmentName(equipment)} (${equipment.specs || equipment.type})` : undefined,
        mileage: equipment ? formatUsage(equipment.odometer, equipment.usageUnit) : undefined,
        symptoms: symptoms || undefined,
      },
      { useOllama: useAi, ollama: { baseUrl: settings.ollamaUrl, model: settings.ollamaModel } },
    );
    if (!useAi) {
      res.fallbackReason = !settings.useOllama
        ? "AI disabled in settings"
        : !ollama?.available
          ? "Ollama not running"
          : `model "${settings.ollamaModel}" not installed`;
    }
    setResult(res);
    setBusy(false);
  };

  // Auto-run when arriving with codes in the URL.
  useEffect(() => {
    if (params.get("codes") && ollama !== null) void analyze();
    else if (params.get("codes") && !settings.useOllama) void analyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ollama]);

  const draft: RecordDraft | undefined = result
    ? {
        equipmentId: equipment?.id ?? equipmentId,
        kind: "diagnostic",
        title: `Diagnostic scan (${result.codes.map((c) => c.code).join(", ")})`,
        description: result.codes.map((c) => `${c.code}: ${c.title}. ${c.statusLabel}.`).join(" ") + (symptoms ? ` Symptoms: ${symptoms}` : ""),
        dtcs: result.codes.map((c) => c.code),
        odometer: equipment?.odometer,
      }
    : undefined;

  return (
    <>
      <PageHeader
        title="AI Diagnostic Assistant"
        description="Interpret trouble codes in plain language and get recommended inspection steps."
        actions={
          <Badge variant={ollama?.available && ollama.modelInstalled ? "success" : "muted"} title={ollama?.error}>
            <Bot />
            {!settings.useOllama
              ? "AI off · rules engine"
              : ollama === null
                ? "Checking Ollama…"
                : ollama.available
                  ? ollama.modelInstalled
                    ? `Ollama · ${settings.ollamaModel}`
                    : `Ollama: pull ${settings.ollamaModel}`
                  : "Ollama offline · rules engine"}
          </Badge>
        }
      />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="h-fit lg:col-span-2">
          <CardHeader>
            <CardTitle>Analyze trouble codes</CardTitle>
            <CardDescription>OBD-II codes from a scan tool, the data gateway or the dashboard light.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={analyze} className="grid gap-4">
              <Field label="Trouble codes" htmlFor="dx-codes" hint={invalid.length ? <span className="text-destructive">Not valid codes: {invalid.join(", ")}</span> : "Separate multiple codes with commas."}>
                <div className="flex gap-2">
                  <Input id="dx-codes" value={codesText} onChange={(e) => setCodesText(e.target.value)} placeholder="Enter DTC (e.g. P0401)" className="font-mono uppercase" />
                  <Button type="submit" disabled={!codes.length || busy}>
                    {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Analyze
                  </Button>
                </div>
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setCodesText(ex)}
                    className="rounded-full border px-2.5 py-0.5 font-mono text-xs text-muted-foreground hover:border-primary/40 hover:text-foreground cursor-pointer"
                  >
                    {ex}
                  </button>
                ))}
              </div>
              <Field label="Equipment (optional context)" htmlFor="dx-eq">
                <Select id="dx-eq" value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)}>
                  <option value="">Not specified</option>
                  {(fleet.data ?? []).map(({ equipment: eq }) => (
                    <option key={eq.id} value={eq.id}>
                      {eq.id} · {equipmentName(eq)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Symptoms (optional)" htmlFor="dx-sym">
                <Textarea id="dx-sym" value={symptoms} onChange={(e) => setSymptoms(e.target.value)} placeholder="e.g. rough idle when cold, black smoke under load" className="min-h-16" />
              </Field>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-3">
          {busy ? (
            <Card className="flex min-h-64 flex-col items-center justify-center gap-3 p-8 text-sm text-muted-foreground">
              <Loader2 className="size-6 animate-spin text-primary" />
              {settings.useOllama && ollama?.available ? `Asking ${settings.ollamaModel} (local)…` : "Interpreting codes…"}
            </Card>
          ) : result ? (
            <div className="space-y-4">
              <DiagnosisView result={result} />
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setSaveOpen(true)}>
                  <Save /> Save to equipment passport
                </Button>
                {equipment && (
                  <Button variant="outline" asChild>
                    <Link to={`/assets/${equipment.id}`}>Open {equipment.id}</Link>
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <Card className="flex min-h-64 flex-col items-center justify-center gap-2 p-8 text-center">
              <Sparkles className="size-6 text-primary" />
              <div className="font-medium">Enter a code to get started</div>
              <p className="max-w-sm text-sm text-muted-foreground">
                Uses a local Ollama model when available (private, free), with a built-in rules engine covering {">"}60 common codes as fallback.
              </p>
            </Card>
          )}
        </div>
      </div>
      <AddRecordDialog open={saveOpen} onOpenChange={setSaveOpen} equipment={equipment} draft={draft} />
    </>
  );
}
