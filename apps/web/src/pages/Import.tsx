import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FileUp } from "lucide-react";
import { assetName, diagnosticInputSchema, formatMeter, parseDiagnosticReport, ReportError, type ParsedReport } from "@fixtrace/shared";
import { Digest, ErrorState, KeyValue, LoadingState, Notice, PageHeader, TxStatus } from "@/components/common";
import { DtcCard } from "@/components/DtcCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/input";
import { useApp, useData, useTx } from "@/lib/app";
import { isBusy } from "@/lib/chain/tx";
import { submitDiagnostic } from "@/lib/chain/writes";
import { ConnectPrompt, useViewer } from "./Dashboard";

export function ImportPage() {
  const { reader, mode, account, wrongNetwork } = useApp();
  const me = useViewer();
  const [params, setParams] = useSearchParams();
  const assetId = params.get("asset") ?? "";
  const tx = useTx();
  const [parsed, setParsed] = useState<ParsedReport | null>(null);
  const [fileName, setFileName] = useState("");
  const [problem, setProblem] = useState<{ message: string; issues: string[] } | null>(null);
  const [ack, setAck] = useState(false);

  const assets = useData(
    me
      ? async () => {
          const [o, t] = await Promise.all([reader.listAssetsByOwner(me), reader.listAssetsByTechnician(me)]);
          const seen = new Set<string>();
          return [...o.items, ...t.items].filter((a) => !seen.has(a.id) && seen.add(a.id));
        }
      : null,
    [reader, me],
  );
  const asset = assets.data?.find((a) => a.id === assetId) ?? null;
  const busy = isBusy(tx.state);

  if (!me) return (<div><PageHeader title="Import diagnostics" /><ConnectPrompt what="passports you can add diagnostics to" /></div>);
  if (assets.loading && !assets.data) return <LoadingState />;
  if (assets.error) return <ErrorState message={assets.error} onRetry={assets.reload} />;

  const mismatches: string[] = [];
  if (parsed && asset) {
    if (parsed.report.assetId !== asset.id) mismatches.push(`The report names asset “${parsed.report.assetId}”, not ${asset.id}.`);
    if (parsed.report.meter.unit !== asset.meterUnit) mismatches.push(`The report meter unit is ${parsed.report.meter.unit}; this passport uses ${asset.meterUnit}.`);
  }
  const unitError = !!parsed && !!asset && parsed.report.meter.unit !== asset.meterUnit;

  const submit = () => {
    if (!parsed || !asset) return;
    const r = diagnosticInputSchema.safeParse({
      meter: parsed.report.meter.value,
      codes: parsed.report.codes.map((c) => c.code),
      evidenceHash: parsed.digest,
      sourceType: parsed.report.simulated ? "simulated" : "import",
    });
    if (!r.success) return setProblem({ message: r.error.issues[0]?.message ?? "Invalid report", issues: [] });
    void tx.run(submitDiagnostic(reader, asset.id, r.data));
  };

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Import diagnostics"
        description="Load a fixtrace.diagnostic-report/v1 file (JSON or CSV) from the FIXTRACE gateway or another tool. It is checked in your browser; only the codes, the meter reading and the file's SHA-256 go on-chain."
      />
      <Card className="mb-4">
        <CardContent className="grid gap-4 pt-5">
          <Field label="Passport" htmlFor="im-asset">
            <Select id="im-asset" value={assetId} onChange={(e) => (setParams(e.target.value ? { asset: e.target.value } : {}), tx.reset())}>
              <option value="">Choose a passport you own or service…</option>
              {assets.data?.map((a) => (
                <option key={a.id} value={a.id}>
                  {assetName(a)} · {a.id}
                </option>
              ))}
            </Select>
          </Field>
          <div>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-2 text-sm font-medium hover:bg-muted">
              <FileUp className="size-4" /> {fileName ? "Choose another file" : "Choose report file"}
              <input
                type="file"
                accept=".json,.csv,application/json,text/csv"
                className="sr-only"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  setParsed(null);
                  setProblem(null);
                  setAck(false);
                  tx.reset();
                  if (!f) return;
                  setFileName(f.name);
                  try {
                    setParsed(await parseDiagnosticReport(new Uint8Array(await f.arrayBuffer())));
                  } catch (err) {
                    setProblem(err instanceof ReportError ? { message: err.message, issues: err.issues } : { message: (err as Error).message, issues: [] });
                  }
                }}
              />
            </label>
            {fileName && <span className="ml-3 text-sm text-muted-foreground">{fileName}</span>}
          </div>
          <p className="text-xs text-muted-foreground">
            No report yet? Generate a simulated one with <code className="font-mono">python gateway/fixtrace_gateway.py simulate</code> (see the Help page). It will be labelled “Simulated data”.
          </p>
        </CardContent>
      </Card>

      {problem && (
        <Notice tone="danger" className="mb-4">
          <p className="font-medium">{problem.message}</p>
          {problem.issues.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-xs">
              {problem.issues.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
        </Notice>
      )}

      {parsed && (
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              Preview {parsed.report.simulated ? <Badge variant="warning">Simulated data</Badge> : <Badge variant="muted">Imported report</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <KeyValue
              items={[
                ["Format", parsed.format.toUpperCase()],
                ["Size", `${parsed.bytes} bytes`],
                ["Evidence digest (SHA-256)", <Digest key="d" value={parsed.digest} />],
                ["Tool", `${parsed.report.source.tool} ${parsed.report.source.version} (${parsed.report.source.protocol})`],
                ["Report time", parsed.report.generatedAt],
                ["Meter", formatMeter(parsed.report.meter.value, parsed.report.meter.unit)],
                ["Readings", String(parsed.report.readings.length)],
                ["Report asset ID", parsed.report.assetId],
              ]}
            />
            {[...parsed.warnings, ...mismatches].map((w) => (
              <Notice key={w} tone={unitError && w.includes("unit") ? "danger" : "warning"}>
                {w}
              </Notice>
            ))}
            <div className="space-y-3">
              <h3 className="text-sm font-medium">Codes ({parsed.report.codes.length})</h3>
              {parsed.report.codes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No stored codes in this report.</p>
              ) : (
                parsed.report.codes.map((c) => <DtcCard key={c.code} code={c.code} />)
              )}
            </div>
            {mode !== "live" ? (
              <Notice tone="warning">Sample mode is read-only. Switch to live mode to record this report.</Notice>
            ) : !account ? (
              <Notice tone="info">Connect Adena to record this report.</Notice>
            ) : (
              <form
                className="grid gap-3 border-t pt-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!busy) submit();
                }}
              >
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5" />
                  I checked this preview. Record the codes, meter reading and file digest on {asset ? asset.id : "the selected passport"}
                  {parsed.report.simulated ? ", labelled as simulated" : ""}.
                </label>
                <TxStatus state={tx.state} />
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={!asset || !ack || busy || unitError || wrongNetwork || tx.state.phase === "confirmed"}>
                    Sign and record
                  </Button>
                  {tx.state.phase === "confirmed" && asset && (
                    <Button asChild variant="outline">
                      <Link to={`/app/assets/${asset.id}?tab=diagnostics`}>View on passport</Link>
                    </Button>
                  )}
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
