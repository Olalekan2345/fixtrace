import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, Boxes, CalendarClock, ClipboardCheck, Plus, ShieldCheck, Wrench } from "lucide-react";
import {
  computeHealth,
  detectFraud,
  equipmentName,
  relativeTime,
  summarizeFleet,
  type ServiceRecord,
} from "@fixtrace/shared";
import { Donut, EmptyState, ErrorState, HealthBadge, LoadingState, PageHeader, StatCard, healthColor } from "@/components/common";
import { RegisterEquipmentDialog } from "@/components/Dialogs";
import { EquipmentVisual } from "@/components/EquipmentVisual";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAsync, useFleet } from "@/lib/hooks";
import { useFixTrace } from "@/lib/store";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

export function DashboardPage() {
  const { account, mode, connect, client, revision } = useFixTrace();
  const fleet = useFleet();
  const navigate = useNavigate();
  const [registerOpen, setRegisterOpen] = useState(false);
  const authored = useAsync(
    async () => (account ? client.listRecordsByAuthor(account.address) : []),
    [client, account?.address, revision],
  );

  const data = fleet.data ?? [];
  const now = Date.now();
  const summary = useMemo(() => summarizeFleet(data, now), [data, now]);
  const enriched = useMemo(
    () =>
      data.map((item) => ({
        ...item,
        health: computeHealth(item.equipment, item.records, now),
        fraud: detectFraud(item.equipment, item.records),
      })),
    [data, now],
  );
  const recent = useMemo(() => {
    const all: (ServiceRecord & { name: string })[] = [];
    for (const { equipment, records } of data) for (const r of records) all.push({ ...r, name: equipmentName(equipment) });
    return all.sort((a, b) => b.createdAt - a.createdAt).slice(0, 6);
  }, [data]);
  const attention = enriched
    .filter((e) => e.health.status !== "healthy" || e.fraud.level === "alert")
    .sort((a, b) => a.health.score - b.health.score)
    .slice(0, 5);
  const pending = enriched.reduce((n, e) => n + e.health.pendingApprovals, 0);

  if (!account) {
    return (
      <>
        <PageHeader title="Dashboard" description="Connect your Adena wallet to see the equipment you own." />
        <EmptyState
          title="Wallet not connected"
          description="Reading passports is public. Registering equipment and signing records requires a Gno.land account in Adena."
          action={
            <div className="flex gap-2">
              <Button onClick={() => void connect()}>Connect Adena</Button>
              <Button variant="outline" asChild>
                <Link to="/verify">Verify an asset</Link>
              </Button>
            </div>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        description={`${greeting()}, ${account.source === "demo" ? account.label : "welcome back"}. Here's your fleet overview.`}
        actions={
          <Button onClick={() => setRegisterOpen(true)}>
            <Plus /> Register equipment
          </Button>
        }
      />
      {fleet.error && <ErrorState error={fleet.error} onRetry={fleet.reload} />}
      {fleet.loading && !fleet.data ? (
        <LoadingState label={mode === "gno" ? "Reading your fleet from Gno.land…" : "Loading fleet…"} />
      ) : data.length === 0 ? (
        <TechnicianOrEmpty authored={authored.data ?? []} onRegister={() => setRegisterOpen(true)} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Total assets" value={summary.total} icon={<Boxes />} />
            <StatCard label="Service due" value={summary.serviceDue} tone={summary.serviceDue ? "warning" : "default"} icon={<CalendarClock />} />
            <StatCard label="Open faults" value={summary.openFaults} tone={summary.openFaults ? "danger" : "default"} icon={<AlertTriangle />} />
            <StatCard label="Verified records" value={summary.verifiedRecords} tone="success" icon={<ShieldCheck />} />
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Asset health</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-6">
                <Donut
                  segments={[
                    { label: "Healthy", value: summary.byStatus.healthy, color: "#22C55E" },
                    { label: "Needs service", value: summary.byStatus.needs_service, color: "#F59E0B" },
                    { label: "Critical", value: summary.byStatus.critical, color: "#DC2626" },
                  ]}
                >
                  <span className="text-2xl font-semibold tabular" style={{ color: healthColor(summary.averageHealth) }}>
                    {summary.averageHealth}%
                  </span>
                  <span className="text-xs text-muted-foreground">avg. health</span>
                </Donut>
                <ul className="space-y-2 text-sm">
                  {[
                    ["Healthy", summary.byStatus.healthy, "bg-secondary"],
                    ["Needs service", summary.byStatus.needs_service, "bg-accent"],
                    ["Critical", summary.byStatus.critical, "bg-destructive"],
                  ].map(([label, n, color]) => (
                    <li key={label as string} className="flex items-center gap-2">
                      <span className={`size-2.5 rounded-full ${color}`} />
                      <span className="text-muted-foreground">{label}</span>
                      <span className="font-semibold tabular">({n})</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>Recent activity</CardTitle>
                {pending > 0 && (
                  <Button size="sm" variant="secondary" asChild>
                    <Link to="/maintenance">
                      <ClipboardCheck /> {pending} awaiting approval
                    </Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                <ul className="divide-y">
                  {recent.map((r) => (
                    <li key={r.id}>
                      <Link to={`/assets/${r.equipmentId}`} className="flex items-center gap-3 py-2.5 hover:bg-muted/40 -mx-2 px-2 rounded-md">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-hover">
                          <Wrench className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{r.title}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {r.equipmentId} · {r.name} · {relativeTime(r.createdAt)}
                          </span>
                        </span>
                        {r.status === "pending" && <span className="text-xs font-medium text-amber-700">Pending</span>}
                        {r.flags.length > 0 && r.status !== "rejected" && <AlertTriangle className="size-4 text-destructive" />}
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Needs attention</CardTitle>
              <Button size="sm" variant="ghost" asChild>
                <Link to="/assets">
                  All assets <ArrowRight />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {attention.length === 0 ? (
                <p className="text-sm text-muted-foreground">Every asset is healthy and up to date. 🎉</p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {attention.map(({ equipment, health, fraud }) => (
                    <li key={equipment.id}>
                      <button
                        onClick={() => navigate(`/assets/${equipment.id}`)}
                        className="flex w-full items-center gap-3 rounded-lg border p-3 text-left transition-colors hover:border-primary/40 hover:bg-muted/30 cursor-pointer"
                      >
                        <EquipmentVisual type={equipment.type} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{equipmentName(equipment)}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[
                              fraud.level === "alert" && "Fraud indicators",
                              health.openFaults.length > 0 && `Faults: ${health.openFaults.join(", ")}`,
                              health.serviceDue.overdue ? "Service overdue" : health.serviceDue.due ? "Service due soon" : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </span>
                        <HealthBadge status={health.status} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
      <RegisterEquipmentDialog open={registerOpen} onOpenChange={setRegisterOpen} onRegistered={(id) => navigate(`/assets/${id}`)} />
    </>
  );
}

function TechnicianOrEmpty({ authored, onRegister }: { authored: ServiceRecord[]; onRegister: () => void }) {
  if (authored.length === 0)
    return (
      <EmptyState
        icon={<Boxes />}
        title="No equipment yet"
        description="Register your first vehicle, generator or machine to create its tamper-proof digital passport."
        action={
          <Button onClick={onRegister}>
            <Plus /> Register equipment
          </Button>
        }
      />
    );
  const sorted = [...authored].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="grid grid-cols-2 gap-4 lg:col-span-3 lg:grid-cols-4">
        <StatCard label="Records signed" value={authored.length} />
        <StatCard label="Approved" value={authored.filter((r) => r.status === "approved").length} tone="success" />
        <StatCard label="Pending" value={authored.filter((r) => r.status === "pending").length} tone="warning" />
        <StatCard label="Rejected" value={authored.filter((r) => r.status === "rejected").length} tone="danger" />
      </div>
      <Card className="lg:col-span-3">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Your signed work</CardTitle>
          <Button size="sm" asChild>
            <Link to="/maintenance">Submit a record</Link>
          </Button>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {sorted.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5">
                <Link to={`/assets/${r.equipmentId}`} className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{r.title}</span>
                  <span className="block text-xs text-muted-foreground">
                    {r.equipmentId} · {relativeTime(r.createdAt)}
                  </span>
                </Link>
                <span className="text-xs capitalize text-muted-foreground">{r.status}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            You do not own any equipment. As a technician, owners authorize you on their Team page; your records are then co-signed by them.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
