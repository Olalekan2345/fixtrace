import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowLeftRight, BadgeCheck, ExternalLink, Plus, Stethoscope } from "lucide-react";
import {
  EQUIPMENT_TYPE_LABELS,
  computeHealth,
  detectFraud,
  equipmentName,
  formatDate,
  formatDateTime,
  formatNumber,
  formatUsage,
} from "@fixtrace/shared";
import { AddressLabel, Donut, EmptyState, ErrorState, LoadingState, healthColor } from "@/components/common";
import { AddRecordDialog, TransferDialog } from "@/components/Dialogs";
import { EquipmentVisual } from "@/components/EquipmentVisual";
import { FraudPanel } from "@/components/FraudPanel";
import { PassportQr } from "@/components/PassportQr";
import { RecordTimeline } from "@/components/RecordTimeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePassport } from "@/lib/hooks";
import { useFixTrace, useTx } from "@/lib/store";

export function PassportPage() {
  const { id = "" } = useParams();
  const passport = usePassport(id.toUpperCase());
  const { account, client } = useFixTrace();
  const run = useTx();
  const navigate = useNavigate();
  const [recordOpen, setRecordOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);

  const eq = passport.data?.equipment;
  const records = useMemo(() => passport.data?.records ?? [], [passport.data]);
  const health = useMemo(() => (eq ? computeHealth(eq, records) : null), [eq, records]);
  const fraud = useMemo(() => (eq ? detectFraud(eq, records) : null), [eq, records]);

  if (passport.error) return <ErrorState error={passport.error} onRetry={passport.reload} />;
  if (passport.loading && !passport.data) return <LoadingState label="Loading passport…" />;
  if (!eq || !health || !fraud)
    return (
      <EmptyState
        title={`No passport found for ${id.toUpperCase()}`}
        description="Check the ID on the equipment's QR label."
        action={
          <Button variant="outline" asChild>
            <Link to="/assets">Back to assets</Link>
          </Button>
        }
      />
    );

  const isOwner = account?.address === eq.owner;
  const flaggedIds = fraud.findings.filter((f) => f.severity !== "low").flatMap((f) => f.recordIds);
  const serviceRecords = records.filter((r) => r.status === "approved" && r.kind !== "registration").length;
  const gnoUrl = client.passportUrl(eq.id);
  const sd = health.serviceDue;

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2">
        <ArrowLeft /> Back
      </Button>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-5 p-5 sm:flex-row">
          <EquipmentVisual type={eq.type} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-semibold uppercase tracking-wider text-primary">Equipment passport</span>
              <code className="font-mono">{eq.id}</code>
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">{equipmentName(eq)}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {EQUIPMENT_TYPE_LABELS[eq.type]}
              {eq.specs ? ` · ${eq.specs}` : ""}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge variant="success">
                <BadgeCheck /> Passport registered
              </Badge>
              {isOwner && <Badge variant="default">You own this</Badge>}
              {fraud.level === "alert" && <Badge variant="danger">Fraud indicators</Badge>}
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-4 border-t pt-4">
              <div>
                <dt className="text-xs text-muted-foreground">{eq.usageUnit === "km" ? "Mileage" : "Engine hours"}</dt>
                <dd className="mt-0.5 font-semibold tabular">{formatUsage(eq.odometer, eq.usageUnit)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Service records</dt>
                <dd className="mt-0.5 font-semibold tabular">{serviceRecords}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Open faults</dt>
                <dd className={`mt-0.5 font-semibold tabular ${health.openFaults.length ? "text-destructive" : ""}`}>{health.openFaults.length}</dd>
              </div>
            </dl>
          </div>
          <div className="flex flex-row flex-wrap gap-2 sm:w-44 sm:flex-col">
            <Button onClick={() => setRecordOpen(true)}>
              <Plus /> {isOwner ? "Add record" : "Submit record"}
            </Button>
            {health.openFaults.length > 0 && (
              <Button variant="secondary" asChild>
                <Link to={`/diagnostics?equipment=${eq.id}&codes=${health.openFaults.join(",")}`}>
                  <Stethoscope /> Diagnose faults
                </Link>
              </Button>
            )}
            {isOwner && (
              <Button variant="outline" onClick={() => setTransferOpen(true)}>
                <ArrowLeftRight /> Transfer
              </Button>
            )}
            {gnoUrl && (
              <Button variant="outline" asChild>
                <a href={gnoUrl} target="_blank" rel="noreferrer">
                  <ExternalLink /> View on Gno.land
                </a>
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardContent className="pt-2">
              <Tabs defaultValue="timeline">
                <TabsList>
                  <TabsTrigger value="timeline">Timeline</TabsTrigger>
                  <TabsTrigger value="diagnostics">Diagnostics</TabsTrigger>
                  <TabsTrigger value="details">Details</TabsTrigger>
                </TabsList>
                <TabsContent value="timeline">
                  <RecordTimeline
                    equipment={eq}
                    records={records}
                    canReview={isOwner}
                    highlight={flaggedIds}
                    onApprove={(r) => void run("Approve record", (c) => client.approveRecord(c, r.id), () => `${r.id} approved & co-signed`)}
                    onReject={(r, reason) => void run("Reject record", (c) => client.rejectRecord(c, r.id, reason), () => `${r.id} rejected`)}
                  />
                </TabsContent>
                <TabsContent value="diagnostics">
                  <DiagnosticsTab eqId={eq.id} openFaults={health.openFaults} records={records.filter((r) => r.dtcs.length > 0)} unit={eq.usageUnit} />
                </TabsContent>
                <TabsContent value="details">
                  <dl className="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                    <Detail label="Passport ID" value={<code className="font-mono">{eq.id}</code>} />
                    <Detail label={eq.type === "vehicle" || eq.type === "truck" ? "VIN" : "Serial"} value={<code className="font-mono">{eq.serial}</code>} />
                    <Detail label="Type" value={EQUIPMENT_TYPE_LABELS[eq.type]} />
                    <Detail label="Year" value={eq.year} />
                    <Detail label="Registered" value={formatDateTime(eq.registeredAt)} />
                    <Detail label="Current owner" value={<AddressLabel address={eq.owner} />} />
                    <Detail label="Total records" value={formatNumber(eq.recordCount)} />
                    <Detail label="Data source" value={client.kind === "gno" ? "Gno.land realm (on-chain)" : "Demo ledger (this browser)"} />
                  </dl>
                  <h4 className="mb-2 mt-6 text-sm font-semibold">Ownership history</h4>
                  <ol className="space-y-2">
                    {[...eq.ownerHistory].reverse().map((h, i) => (
                      <li key={`${h.owner}-${h.since}`} className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                        <AddressLabel address={h.owner} />
                        <span className="text-xs text-muted-foreground">
                          {i === 0 ? "Current · " : ""}since {formatDate(h.since)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Asset health</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <Donut segments={[{ label: "Health", value: health.score, color: healthColor(health.score) }, { label: "Rest", value: 100 - health.score, color: "transparent" }]} size={96} stroke={10}>
                  <span className="text-lg font-semibold tabular">{health.score}%</span>
                </Donut>
                <div className="text-sm">
                  <div className="font-medium capitalize">{health.status.replace("_", " ")}</div>
                  <div className="text-muted-foreground">
                    {health.openFaults.length ? `Open: ${health.openFaults.join(", ")}` : "No open faults"}
                  </div>
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex justify-between text-xs">
                  <span className="text-muted-foreground">Next service</span>
                  <span className={sd.overdue ? "font-medium text-destructive" : sd.due ? "font-medium text-amber-700" : "text-muted-foreground"}>
                    {sd.overdue
                      ? "Overdue"
                      : `${formatUsage(Math.max(0, sd.remainingUsage), eq.usageUnit)} / ${Math.max(0, sd.intervalDays - sd.daysSinceService)} days left`}
                  </span>
                </div>
                <Progress
                  value={Math.max((1 - sd.remainingUsage / sd.intervalUsage) * 100, (sd.daysSinceService / sd.intervalDays) * 100)}
                  indicatorClassName={sd.overdue ? "bg-destructive" : sd.due ? "bg-accent" : "bg-primary"}
                />
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Interval: {formatUsage(sd.intervalUsage, eq.usageUnit)} or {sd.intervalDays} days. Last service {sd.lastServiceAt ? formatDate(sd.lastServiceAt) : "not recorded"}.
                </p>
              </div>
            </CardContent>
          </Card>
          <FraudPanel report={fraud} />
          <PassportQr equipment={eq} />
        </div>
      </div>

      <AddRecordDialog open={recordOpen} onOpenChange={setRecordOpen} equipment={eq} />
      <TransferDialog open={transferOpen} onOpenChange={setTransferOpen} equipment={eq} />
    </div>
  );
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  );
}

function DiagnosticsTab({
  eqId,
  openFaults,
  records,
  unit,
}: {
  eqId: string;
  openFaults: string[];
  records: { id: string; title: string; dtcs: string[]; createdAt: number; odometer: number; kind: string }[];
  unit: "km" | "hours";
}) {
  return (
    <div className="space-y-4">
      <div className="rounded-lg border p-4">
        <div className="text-sm font-medium">Open faults</div>
        {openFaults.length ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {openFaults.map((c) => (
              <Badge key={c} variant="dark" className="font-mono">
                {c}
              </Badge>
            ))}
            <Button size="sm" variant="secondary" className="ml-auto" asChild>
              <Link to={`/diagnostics?equipment=${eqId}&codes=${openFaults.join(",")}`}>
                <Stethoscope /> Analyze with AI
              </Link>
            </Button>
          </div>
        ) : (
          <p className="mt-1 text-sm text-muted-foreground">No open trouble codes. Faults are closed by approved repairs or a clean gateway scan.</p>
        )}
      </div>
      <div>
        <div className="mb-2 text-sm font-medium">Fault history</div>
        {records.length === 0 ? (
          <p className="text-sm text-muted-foreground">No trouble codes have been recorded.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {[...records].sort((a, b) => b.createdAt - a.createdAt).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                <span className="flex-1">{r.title}</span>
                {r.dtcs.map((d) => (
                  <code key={d} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                    {d}
                  </code>
                ))}
                <span className="w-full text-xs text-muted-foreground sm:w-auto">
                  {formatDate(r.createdAt)} · {formatUsage(r.odometer, unit)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
