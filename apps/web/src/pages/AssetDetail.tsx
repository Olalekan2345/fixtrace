import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Download, ExternalLink, FileUp, Gauge, Plus, Stethoscope } from "lucide-react";
import { assetName, CATEGORY_LABELS, formatDate, formatDateTime, formatMeter, type ChainEvent } from "@fixtrace/shared";
import { PermissionsPanel, TransferPanel } from "@/components/AssetPanels";
import { Address, AnomalyList, Digest, EmptyState, ErrorState, KeyValue, LoadingState, Notice, PageHeader } from "@/components/common";
import { DtcCard } from "@/components/DtcCard";
import { PassportQr } from "@/components/PassportQr";
import { CorrectionDialog, DiagnosticDialog, ServiceDialog } from "@/components/RecordDialogs";
import { Timeline } from "@/components/Timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApp } from "@/lib/app";
import { gnowebRealmUrl } from "@/lib/config";
import { buildHistoryExport, downloadHistoryExport } from "@/lib/export";
import { SAMPLE_ADDR } from "@/lib/sample";
import { useAsset } from "@/lib/useAsset";

export function AssetDetailPage() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") ?? "history";
  const { account, mode, wrongNetwork } = useApp();
  const q = useAsset(id);
  const [dialog, setDialog] = useState<"service" | "diagnostic" | "meter" | null>(null);

  if (q.problem) return <ErrorState message={q.problem} />;
  if (q.loading && !q.data) return <LoadingState label="Reading passport from chain…" />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data || !q.reader)
    return (
      <EmptyState title="Passport not found" action={<Button asChild variant="outline"><Link to="/app/assets">Back to assets</Link></Button>}>
        No passport with ID {id} exists on {q.sample ? "the sample set" : "this chain"}.
      </EmptyState>
    );

  const { asset, events, permissions } = q.data;
  const reader = q.reader;
  const me = q.sample ? SAMPLE_ADDR.owner : (account?.address ?? null);
  const isOwner = !!me && me === asset.owner;
  const isTech = !!me && !!permissions?.grants.some((g) => g.active && g.technician === me);
  const canWrite = !q.sample && mode === "live" && !!account && !wrongNetwork;
  const diagnostics = events.filter((e: ChainEvent) => e.type === "diagnostic").sort((a, b) => b.seq - a.seq);
  const summary = q.derived!.summary;
  const anomalies = q.derived!.anomalies;
  const chainLink = q.sample ? null : gnowebRealmUrl(asset.id);

  return (
    <div>
      {q.sample && (
        <Notice tone="warning" className="mb-4">
          Sample passport: illustrative data, not on any chain. Viewing as the sample owner; actions are disabled.
        </Notice>
      )}
      <PageHeader
        title={assetName(asset)}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <code className="font-mono">{asset.id}</code>
            <Badge variant="muted">{CATEGORY_LABELS[asset.category]}</Badge>
            {isOwner && <Badge>You own this</Badge>}
            {isTech && <Badge variant="success">You are an authorised technician</Badge>}
          </span>
        }
        actions={
          <>
            {(isOwner || isTech) && canWrite && (
              <>
                <Button onClick={() => setDialog("service")}>
                  <Plus /> Service record
                </Button>
                <Button variant="outline" onClick={() => setDialog("diagnostic")}>
                  <Stethoscope /> Diagnostic codes
                </Button>
                <Button variant="outline" asChild>
                  <Link to={`/app/import?asset=${asset.id}`}>
                    <FileUp /> Import report
                  </Link>
                </Button>
              </>
            )}
            {isOwner && canWrite && (
              <Button variant="ghost" onClick={() => setDialog("meter")}>
                <Gauge /> Meter replaced
              </Button>
            )}
          </>
        }
      />
      {!q.sample && !account && mode === "live" && (
        <Notice tone="info" className="mb-4">
          Reading needs no wallet. Connect Adena to add records if you own this passport or are an authorised technician.
        </Notice>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Highest accepted reading" value={formatMeter(summary.acceptedMeter, asset.meterUnit)} hint="Owner-authored or owner-confirmed records only" />
        <Stat label="Accepted service records" value={String(summary.serviceRecords)} hint={summary.lastServiceAt ? `Latest work dated ${formatDate(summary.lastServiceAt)}` : "None yet"} />
        <Stat label="Awaiting owner review" value={String(summary.pendingReviews)} hint={summary.disputed ? `${summary.disputed} disputed` : "No disputes"} />
        <Stat label="Rule-based flags" value={String(anomalies.length)} hint="Prompts for review, not verdicts" />
      </div>

      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList className="overflow-x-auto">
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="diagnostics">Diagnostics ({diagnostics.length})</TabsTrigger>
          <TabsTrigger value="permissions">Permissions</TabsTrigger>
          <TabsTrigger value="transfer">Transfer</TabsTrigger>
          <TabsTrigger value="passport">QR & details</TabsTrigger>
        </TabsList>

        <TabsContent value="history" className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <Timeline asset={asset} events={events} anomalies={anomalies} reader={reader} sample={q.sample} me={me} canWrite={canWrite} isOwner={isOwner} />
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Rule-based flags</CardTitle>
              </CardHeader>
              <CardContent>
                <AnomalyList flags={anomalies} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>What this history shows</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p>Each entry shows which wallet submitted it, when it was recorded on-chain and whether the owner confirmed it.</p>
                <p>It does not prove legal title, roadworthiness, true mileage or that the work physically happened.</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="diagnostics" className="space-y-6">
          {diagnostics.length === 0 && <EmptyState icon={<Stethoscope className="size-6" />} title="No diagnostic scans recorded" />}
          {diagnostics.map((d) => (
            <section key={d.id} aria-labelledby={`dg-${d.id}`} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={`dg-${d.id}`} className="font-medium">
                  Scan recorded {formatDateTime(d.recordedAt)}
                </h2>
                <code className="font-mono text-xs text-muted-foreground">{d.id}</code>
                {d.source === "simulated" && <Badge variant="warning">Simulated data</Badge>}
                {d.source === "import" && <Badge variant="muted">Imported report</Badge>}
                {d.supersededBy && <Badge variant="warning">Superseded</Badge>}
              </div>
              {d.codes.length === 0 ? (
                <p className="text-sm text-muted-foreground">The scan reported no stored codes.</p>
              ) : (
                <div className="grid gap-3">
                  {d.codes.map((c) => (
                    <DtcCard key={c} code={c} />
                  ))}
                </div>
              )}
            </section>
          ))}
        </TabsContent>

        <TabsContent value="permissions">
          <PermissionsPanel reader={reader} asset={asset} permissions={permissions} me={me} canWrite={canWrite} />
        </TabsContent>

        <TabsContent value="transfer">
          <TransferPanel reader={reader} asset={asset} me={me} canWrite={canWrite} />
        </TabsContent>

        <TabsContent value="passport" className="space-y-6">
          <Card>
            <CardContent className="pt-5">
              <PassportQr assetId={asset.id} label={assetName(asset)} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>On-chain fields</CardTitle>
            </CardHeader>
            <CardContent>
              <KeyValue
                items={[
                  ["Owner", <Address key="o" value={asset.owner} you={me} />],
                  ["Registered", `${formatDateTime(asset.createdAt)} (block ${asset.createdHeight})`],
                  ["Meter unit", asset.meterUnit === "km" ? "Kilometres" : "Engine hours"],
                  ["Initial reading", formatMeter(asset.initialMeter, asset.meterUnit)],
                  ["Identifier commitment", asset.identifierCommitment ? <Digest key="c" value={asset.identifierCommitment} /> : "Not recorded"],
                  ["Events", String(asset.eventCount)],
                  [
                    "On-chain view",
                    chainLink ? (
                      <a key="l" href={chainLink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary underline">
                        Realm render <ExternalLink className="size-3" />
                      </a>
                    ) : (
                      "—"
                    ),
                  ],
                ]}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Keep a copy</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                Download this passport's full history as JSON, exactly as read{q.sample ? " from the sample set" : " from the chain"}. Keep it with your evidence files:
                test networks can be reset. The copy is not signed and is not proof by itself.
              </p>
              <Button variant="outline" onClick={() => downloadHistoryExport(buildHistoryExport(asset, events, permissions ?? null, q.sample))}>
                <Download /> Download history (JSON)
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {dialog === "service" && <ServiceDialog reader={reader} asset={asset} open onOpenChange={(o) => !o && setDialog(null)} />}
      {dialog === "diagnostic" && <DiagnosticDialog reader={reader} asset={asset} open onOpenChange={(o) => !o && setDialog(null)} />}
      {dialog === "meter" && <CorrectionDialog reader={reader} asset={asset} isOwner={isOwner} open onOpenChange={(o) => !o && setDialog(null)} />}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
