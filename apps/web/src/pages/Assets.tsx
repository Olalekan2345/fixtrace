import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Plus, Search } from "lucide-react";
import {
  EQUIPMENT_TYPE_LABELS,
  computeHealth,
  detectFraud,
  equipmentName,
  formatDate,
  formatUsage,
  type HealthStatus,
} from "@fixtrace/shared";
import { EmptyState, ErrorState, HealthBadge, LoadingState, PageHeader } from "@/components/common";
import { RegisterEquipmentDialog } from "@/components/Dialogs";
import { EquipmentVisual } from "@/components/EquipmentVisual";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useFleet } from "@/lib/hooks";
import { cn } from "@/lib/utils";

export function AssetsPage() {
  const fleet = useFleet();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | HealthStatus>("all");
  const [registerOpen, setRegisterOpen] = useState(false);
  const [lookup, setLookup] = useState("");

  const rows = useMemo(() => {
    const now = Date.now();
    return (fleet.data ?? []).map((item) => ({
      ...item,
      health: computeHealth(item.equipment, item.records, now),
      fraud: detectFraud(item.equipment, item.records),
    }));
  }, [fleet.data]);

  const q = query.trim().toLowerCase();
  const filtered = rows.filter(
    ({ equipment: e, health }) =>
      (status === "all" || health.status === status) &&
      (!q || [e.id, e.make, e.model, e.serial, e.specs, String(e.year)].some((v) => v.toLowerCase().includes(q))),
  );

  const onLookup = (e: FormEvent) => {
    e.preventDefault();
    const id = lookup.trim().toUpperCase();
    if (id) navigate(`/assets/${id}`);
  };

  return (
    <>
      <PageHeader
        title="Assets"
        description="Digital equipment passports you own."
        actions={
          <>
            <form onSubmit={onLookup} className="flex gap-2">
              <Input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Open any ID, e.g. FX-000142" className="w-56 font-mono uppercase" aria-label="Open passport by ID" />
              <Button type="submit" variant="outline">
                Open
              </Button>
            </form>
            <Button onClick={() => setRegisterOpen(true)}>
              <Plus /> Register
            </Button>
          </>
        }
      />

      {fleet.error && <ErrorState error={fleet.error} onRetry={fleet.reload} />}
      {fleet.loading && !fleet.data ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No equipment registered"
          description="Register a vehicle, truck, generator or machine to issue its passport."
          action={
            <Button onClick={() => setRegisterOpen(true)}>
              <Plus /> Register equipment
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="flex flex-wrap items-center gap-3 border-b p-4">
            <div className="relative min-w-56 flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search make, model, VIN, ID…" className="pl-9" aria-label="Search assets" />
            </div>
            <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="w-44" aria-label="Filter by health">
              <option value="all">All health states</option>
              <option value="healthy">Healthy</option>
              <option value="needs_service">Needs service</option>
              <option value="critical">Critical</option>
            </Select>
          </div>
          <ul className="divide-y">
            {filtered.map(({ equipment: e, health, fraud }) => (
              <li key={e.id}>
                <Link to={`/assets/${e.id}`} className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-muted/40">
                  <EquipmentVisual type={e.type} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{equipmentName(e)}</span>
                      <code className="font-mono text-xs text-muted-foreground">{e.id}</code>
                      {fraud.level === "alert" && <Badge variant="danger">Fraud alert</Badge>}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                      {EQUIPMENT_TYPE_LABELS[e.type]} · {e.specs || e.serial}
                    </div>
                  </div>
                  <div className="hidden w-28 text-right text-sm tabular md:block">
                    {formatUsage(e.odometer, e.usageUnit)}
                    <div className="text-xs text-muted-foreground">verified</div>
                  </div>
                  <div className="hidden w-32 text-right text-sm lg:block">
                    {health.serviceDue.lastServiceAt ? formatDate(health.serviceDue.lastServiceAt) : "—"}
                    <div className={cn("text-xs", health.serviceDue.overdue ? "text-destructive" : health.serviceDue.due ? "text-amber-700" : "text-muted-foreground")}>
                      {health.serviceDue.overdue ? "service overdue" : health.serviceDue.due ? "service due" : "last service"}
                    </div>
                  </div>
                  <div className="hidden w-20 text-right sm:block">
                    {health.openFaults.length > 0 ? (
                      <span className="text-sm font-medium text-destructive">{health.openFaults.length} fault{health.openFaults.length > 1 ? "s" : ""}</span>
                    ) : (
                      <span className="text-sm text-muted-foreground">No faults</span>
                    )}
                  </div>
                  <div className="w-28 text-right">
                    <HealthBadge status={health.status} />
                    <div className="mt-0.5 text-xs text-muted-foreground tabular">{health.score}/100</div>
                  </div>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
            {filtered.length === 0 && <li className="p-8 text-center text-sm text-muted-foreground">No assets match your filters.</li>}
          </ul>
        </Card>
      )}
      <RegisterEquipmentDialog open={registerOpen} onOpenChange={setRegisterOpen} onRegistered={(id) => navigate(`/assets/${id}`)} />
    </>
  );
}
