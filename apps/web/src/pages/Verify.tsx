import { useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { BadgeCheck, ExternalLink, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  EQUIPMENT_TYPE_LABELS,
  computeHealth,
  detectFraud,
  equipmentName,
  formatDate,
  formatUsage,
} from "@fixtrace/shared";
import { AddressLabel, ErrorState, HealthBadge, LoadingState } from "@/components/common";
import { EquipmentVisual } from "@/components/EquipmentVisual";
import { FraudPanel } from "@/components/FraudPanel";
import { Logo } from "@/components/Logo";
import { RecordTimeline } from "@/components/RecordTimeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { usePassport } from "@/lib/hooks";
import { useFixTrace } from "@/lib/store";

/** Public, wallet-free verification page reached by scanning a passport QR. */
export function VerifyPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { client, mode, settings } = useFixTrace();
  const [query, setQuery] = useState(id ?? "");
  const passport = usePassport(id?.toUpperCase());

  const eq = passport.data?.equipment;
  const records = useMemo(() => passport.data?.records ?? [], [passport.data]);
  const fraud = useMemo(() => (eq ? detectFraud(eq, records) : null), [eq, records]);
  const health = useMemo(() => (eq ? computeHealth(eq, records) : null), [eq, records]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = query.trim().toUpperCase();
    if (v) navigate(`/verify/${v}`);
  };

  const verified = records.filter((r) => r.status === "approved");

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-gradient-to-r from-dark via-sidebar to-dark">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 py-5 sm:px-6">
          <Link to="/">
            <Logo tagline />
          </Link>
          <span className="ml-auto rounded-full bg-white/10 px-3 py-1 text-xs text-sidebar-foreground">
            {mode === "gno" ? `Verified against Gno.land · ${settings.gno.chainId}` : "Demo ledger"}
          </span>
        </div>
        <div className="mx-auto max-w-5xl px-4 pb-8 pt-2 sm:px-6">
          <h1 className="text-2xl font-semibold text-white sm:text-3xl">Verify equipment history</h1>
          <p className="mt-1 text-sm text-sidebar-foreground/75">Every record is signed and stored on-chain. No wallet or account needed.</p>
          <form onSubmit={submit} className="mt-5 flex max-w-lg gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Passport ID, e.g. FX-000142" className="h-10 border-0 pl-9 font-mono uppercase" aria-label="Passport ID" />
            </div>
            <Button type="submit" size="lg" className="bg-secondary text-secondary-foreground hover:bg-secondary/90">
              Verify
            </Button>
          </form>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {!id ? (
          <p className="text-center text-sm text-muted-foreground">Scan the QR label on the equipment or enter its passport ID above.</p>
        ) : passport.error ? (
          <ErrorState error={passport.error} onRetry={passport.reload} />
        ) : passport.loading && !passport.data ? (
          <LoadingState label="Fetching on-chain records…" />
        ) : !eq || !fraud || !health ? (
          <Card className="p-8 text-center">
            <ShieldAlert className="mx-auto size-8 text-destructive" />
            <h2 className="mt-3 text-lg font-semibold">No passport found for {id.toUpperCase()}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              This ID is not registered on FIXTRACE. Be cautious: the label may be counterfeit.
            </p>
          </Card>
        ) : (
          <>
            <Card className="overflow-hidden">
              <div
                className={`flex items-center gap-2 px-5 py-2.5 text-sm font-medium ${
                  fraud.level === "alert" ? "bg-destructive-soft text-red-800" : fraud.level === "caution" ? "bg-accent-soft text-amber-900" : "bg-secondary-soft text-green-800"
                }`}
              >
                {fraud.level === "verified" ? <ShieldCheck className="size-4" /> : <ShieldAlert className="size-4" />}
                {fraud.level === "verified"
                  ? "Authentic passport: history verified, no fraud indicators"
                  : fraud.level === "caution"
                    ? "Authentic passport: some entries need attention"
                    : "Authentic passport, but fraud indicators were found. Review carefully."}
              </div>
              <div className="flex flex-col gap-5 p-5 sm:flex-row">
                <EquipmentVisual type={eq.type} size="lg" />
                <div className="min-w-0 flex-1">
                  <code className="font-mono text-xs text-muted-foreground">{eq.id}</code>
                  <h2 className="text-2xl font-semibold tracking-tight">{equipmentName(eq)}</h2>
                  <p className="text-sm text-muted-foreground">
                    {EQUIPMENT_TYPE_LABELS[eq.type]}
                    {eq.specs ? ` · ${eq.specs}` : ""}
                  </p>
                  <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                    <div>
                      <dt className="text-xs text-muted-foreground">Verified {eq.usageUnit === "km" ? "mileage" : "hours"}</dt>
                      <dd className="font-semibold tabular">{formatUsage(eq.odometer, eq.usageUnit)}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Verified records</dt>
                      <dd className="font-semibold tabular">{verified.length}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Owners</dt>
                      <dd className="font-semibold tabular">{eq.ownerHistory.length}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">Condition</dt>
                      <dd>
                        <HealthBadge status={health.status} />
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      {eq.type === "vehicle" || eq.type === "truck" ? "VIN" : "Serial"} <code className="font-mono text-foreground">{eq.serial}</code>
                    </span>
                    <span>Registered {formatDate(eq.registeredAt)}</span>
                    <span>
                      Owner <AddressLabel address={eq.owner} />
                    </span>
                  </div>
                </div>
              </div>
            </Card>

            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader className="flex-row items-center justify-between">
                  <CardTitle className="flex items-center gap-2">
                    <BadgeCheck className="size-4 text-primary" /> Full history
                  </CardTitle>
                  {client.passportUrl(eq.id) && (
                    <a href={client.passportUrl(eq.id)!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                      Raw on-chain record <ExternalLink className="size-3" />
                    </a>
                  )}
                </CardHeader>
                <CardContent>
                  <RecordTimeline equipment={eq} records={records} highlight={fraud.findings.filter((f) => f.severity !== "low").flatMap((f) => f.recordIds)} />
                </CardContent>
              </Card>
              <div className="space-y-6">
                <FraudPanel report={fraud} />
                {health.openFaults.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Open faults</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-1.5">
                      {health.openFaults.map((c) => (
                        <Link key={c} to={`/diagnostics?codes=${c}`} className="rounded bg-dark px-2 py-0.5 font-mono text-xs text-white hover:bg-primary">
                          {c}
                        </Link>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </div>
            </div>
          </>
        )}
      </main>
      <footer className="pb-10 text-center text-xs text-muted-foreground">FIXTRACE · Every machine has a story. Make it verifiable.</footer>
    </div>
  );
}
