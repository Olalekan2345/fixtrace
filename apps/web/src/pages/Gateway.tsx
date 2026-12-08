import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, Anchor, Pause, Play, Radio, Stethoscope } from "lucide-react";
import { ObdSimulator, SCENARIOS, summarizeReading, type ObdReading, type Scenario } from "@fixtrace/gateway";
import { equipmentName } from "@fixtrace/shared";
import { PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Select } from "@/components/ui/input";
import { useFleet } from "@/lib/hooks";
import { useFixTrace, useTx } from "@/lib/store";
import { cn } from "@/lib/utils";

type Source = "browser" | "server";
const HISTORY = 60;

function Sparkline({ values, color = "var(--color-primary)", min, max }: { values: number[]; color?: string; min?: number; max?: number }) {
  if (values.length < 2) return <div className="h-10" />;
  const lo = min ?? Math.min(...values);
  const hi = max ?? Math.max(...values);
  const span = hi - lo || 1;
  const pts = values.map((v, i) => `${(i / (HISTORY - 1)) * 100},${36 - ((v - lo) / span) * 32}`).join(" ");
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-10 w-full" aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function Metric({ label, value, unit, values, warn, color, min, max }: { label: string; value: string | number; unit?: string; values: number[]; warn?: boolean; color?: string; min?: number; max?: number }) {
  return (
    <Card className={cn("p-4", warn && "border-destructive/40 bg-destructive-soft/30")}>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className={cn("mt-1 text-xl font-semibold tabular", warn && "text-destructive")}>
        {value}
        {unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{unit}</span>}
      </div>
      <Sparkline values={values} color={warn ? "var(--color-destructive)" : color} min={min} max={max} />
    </Card>
  );
}

export function GatewayPage() {
  const { settings, client, account } = useFixTrace();
  const fleet = useFleet();
  const run = useTx();
  const navigate = useNavigate();
  const [source, setSource] = useState<Source>("browser");
  const [scenario, setScenario] = useState<Scenario>("egr_fault");
  const [equipmentId, setEquipmentId] = useState("");
  const [running, setRunning] = useState(false);
  const [history, setHistory] = useState<ObdReading[]>([]);
  const [serverError, setServerError] = useState("");
  const simRef = useRef<ObdSimulator | null>(null);

  const equipment = useMemo(
    () => fleet.data?.find((f) => f.equipment.id === equipmentId)?.equipment ?? fleet.data?.[0]?.equipment ?? null,
    [fleet.data, equipmentId],
  );

  // Browser simulator loop.
  useEffect(() => {
    if (!running || source !== "browser") return;
    simRef.current = new ObdSimulator({
      scenario,
      odometer: equipment?.odometer ?? 84_520,
      usageUnit: equipment?.usageUnit ?? "km",
      seed: Date.now() % 100_000,
      timeScale: 30,
    });
    setHistory([]);
    const timer = setInterval(() => {
      const r = simRef.current!.tick(1);
      setHistory((h) => [...h.slice(-(HISTORY - 1)), r]);
    }, 1000);
    return () => clearInterval(timer);
  }, [running, source, scenario, equipment?.id, equipment?.odometer, equipment?.usageUnit]);

  // Gateway server (SSE).
  useEffect(() => {
    if (!running || source !== "server") return;
    setHistory([]);
    setServerError("");
    const url = new URL("/api/stream", settings.gatewayUrl);
    url.searchParams.set("scenario", scenario);
    url.searchParams.set("odometer", String(equipment?.odometer ?? 84_520));
    url.searchParams.set("unit", equipment?.usageUnit ?? "km");
    url.searchParams.set("timeScale", "30");
    const es = new EventSource(url);
    es.onmessage = (ev) => {
      setServerError("");
      setHistory((h) => [...h.slice(-(HISTORY - 1)), JSON.parse(ev.data) as ObdReading]);
    };
    es.onerror = () => setServerError(`Cannot reach the gateway at ${settings.gatewayUrl}. Start it with "pnpm gateway".`);
    return () => es.close();
  }, [running, source, scenario, settings.gatewayUrl, equipment?.id, equipment?.odometer, equipment?.usageUnit]);

  const latest = history[history.length - 1];
  const series = (k: keyof ObdReading) => history.map((h) => Number(h[k]));
  const isOwnerOrTech = !!account;

  const logOnChain = async () => {
    if (!latest || !equipment) return;
    await run(
      "Log gateway snapshot",
      (caller) =>
        client.logTelemetry(caller, {
          equipmentId: equipment.id,
          odometer: Math.round(latest.odometer),
          dtcs: latest.dtcs,
          summary: summarizeReading(latest),
        }),
      () => `Snapshot anchored to ${equipment.id}`,
    );
  };

  return (
    <>
      <PageHeader
        title="Machine-to-Blockchain Gateway"
        description="Stream CAN/OBD-II data from a real adapter or the simulator, then anchor snapshots on-chain."
        actions={
          running ? (
            <Badge variant="success">
              <span className="size-1.5 rounded-full bg-secondary animate-pulse-dot" /> Live
            </Badge>
          ) : (
            <Badge variant="muted">Stopped</Badge>
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-4">
        <Card className="h-fit lg:col-span-1">
          <CardHeader>
            <CardTitle>Source</CardTitle>
            <CardDescription>Simulated or real ECU data.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Field label="Data source" htmlFor="gw-src" hint={source === "server" ? `SSE from ${settings.gatewayUrl}. For a real vehicle run the gateway with GATEWAY_MODE=elm327.` : "Runs entirely in your browser."}>
              <Select id="gw-src" value={source} onChange={(e) => setSource(e.target.value as Source)}>
                <option value="browser">In-browser simulator</option>
                <option value="server">Gateway server (sim or ELM327)</option>
              </Select>
            </Field>
            <Field label="Scenario" htmlFor="gw-scn" hint={SCENARIOS[scenario].description}>
              <Select id="gw-scn" value={scenario} onChange={(e) => setScenario(e.target.value as Scenario)}>
                {(Object.keys(SCENARIOS) as Scenario[]).map((s) => (
                  <option key={s} value={s}>
                    {SCENARIOS[s].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Equipment" htmlFor="gw-eq">
              <Select id="gw-eq" value={equipment?.id ?? ""} onChange={(e) => setEquipmentId(e.target.value)} disabled={!fleet.data?.length}>
                {!fleet.data?.length && <option value="">No owned equipment</option>}
                {(fleet.data ?? []).map(({ equipment: eq }) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.id} · {equipmentName(eq)}
                  </option>
                ))}
              </Select>
            </Field>
            <Button onClick={() => setRunning((r) => !r)} variant={running ? "outline" : "default"}>
              {running ? <Pause /> : <Play />} {running ? "Stop stream" : "Start stream"}
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-3">
          {serverError && <div className="rounded-lg border border-destructive/30 bg-destructive-soft/50 px-4 py-3 text-sm text-red-700">{serverError}</div>}
          {!latest ? (
            <Card className="flex min-h-72 flex-col items-center justify-center gap-2 p-8 text-center">
              <Radio className="size-6 text-primary" />
              <div className="font-medium">{running ? "Waiting for data…" : "Start the stream to see live readings"}</div>
              <p className="max-w-md text-sm text-muted-foreground">
                The simulator replays a realistic drive cycle and injects the selected fault. Readings start from the equipment's verified odometer.
              </p>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                <Metric label="Engine speed" value={latest.rpm.toLocaleString()} unit="rpm" values={series("rpm")} />
                {latest.usageUnit === "km" && <Metric label="Vehicle speed" value={latest.speed} unit="km/h" values={series("speed")} color="#22C55E" />}
                <Metric label="Coolant temp" value={latest.coolantTemp} unit="°C" values={series("coolantTemp")} warn={latest.coolantTemp >= 105} color="#F59E0B" />
                <Metric label="Engine load" value={latest.engineLoad} unit="%" values={series("engineLoad")} min={0} max={100} />
                <Metric label="Battery" value={latest.batteryVoltage.toFixed(2)} unit="V" values={series("batteryVoltage")} warn={latest.batteryVoltage < 12.2} />
                <Metric label="Air flow (MAF)" value={latest.maf} unit="g/s" values={series("maf")} />
              </div>
              <Card>
                <CardContent className="flex flex-wrap items-center gap-6 pt-5">
                  <div>
                    <div className="text-xs text-muted-foreground">{latest.usageUnit === "km" ? "Odometer" : "Hour meter"}</div>
                    <div className="text-2xl font-semibold tabular">
                      {latest.odometer.toLocaleString("en-US", { maximumFractionDigits: 1 })}
                      <span className="ml-1 text-sm font-normal text-muted-foreground">{latest.usageUnit === "km" ? "km" : "h"}</span>
                    </div>
                  </div>
                  <div className="min-w-48 flex-1">
                    <div className="text-xs text-muted-foreground">Stored trouble codes</div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {latest.dtcs.length ? (
                        latest.dtcs.map((d) => (
                          <Badge key={d} variant="danger" className="font-mono">
                            {d}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-sm text-green-700">None, all systems OK</span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {latest.dtcs.length > 0 && (
                      <Button variant="secondary" onClick={() => navigate(`/diagnostics?codes=${latest.dtcs.join(",")}${equipment ? `&equipment=${equipment.id}` : ""}`)}>
                        <Stethoscope /> Analyze codes
                      </Button>
                    )}
                    <Button onClick={() => void logOnChain()} disabled={!equipment || !isOwnerOrTech}>
                      <Anchor /> Log snapshot on-chain
                    </Button>
                  </div>
                </CardContent>
              </Card>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Activity className="size-3.5" /> {summarizeReading(latest)}
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
