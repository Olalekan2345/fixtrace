import { AlertOctagon, AlertTriangle, Info, ShieldCheck } from "lucide-react";
import type { FraudReport } from "@fixtrace/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const LEVEL = {
  verified: { label: "Verified history", icon: ShieldCheck, tone: "text-green-700 bg-secondary-soft", ring: "#22C55E" },
  caution: { label: "Review recommended", icon: AlertTriangle, tone: "text-amber-800 bg-accent-soft", ring: "#F59E0B" },
  alert: { label: "Fraud indicators found", icon: AlertOctagon, tone: "text-red-700 bg-destructive-soft", ring: "#DC2626" },
} as const;

export function FraudPanel({ report, className }: { report: FraudReport; className?: string }) {
  const lvl = LEVEL[report.level];
  const Icon = lvl.icon;
  const real = report.findings.filter((f) => f.code !== "PENDING_APPROVAL");
  const info = report.findings.filter((f) => f.code === "PENDING_APPROVAL");
  return (
    <Card className={className}>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle>Fraud detection</CardTitle>
        <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold", lvl.tone)}>
          <Icon className="size-3.5" /> {lvl.label}
        </span>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="text-3xl font-semibold tabular" style={{ color: lvl.ring }}>
            {report.trustScore}
          </div>
          <div className="text-xs leading-tight text-muted-foreground">
            Trust score
            <br />
            out of 100
          </div>
          <div className="ml-auto h-2 flex-1 max-w-48 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${report.trustScore}%`, background: lvl.ring }} />
          </div>
        </div>
        {real.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No odometer rollback, unauthorized entries or conflicting readings detected across the full on-chain history.
          </p>
        ) : (
          <ul className="space-y-2">
            {real.map((f, i) => (
              <li key={i} className="rounded-lg border p-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      f.severity === "high" ? "bg-destructive" : f.severity === "medium" ? "bg-accent" : "bg-muted-foreground/50",
                    )}
                  />
                  {f.title}
                  <span className="ml-auto text-[11px] font-normal uppercase tracking-wide text-muted-foreground">{f.severity}</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{f.detail}</p>
              </li>
            ))}
          </ul>
        )}
        {info.map((f, i) => (
          <p key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
            <Info className="mt-px size-3.5 shrink-0" /> {f.title}. {f.detail}
          </p>
        ))}
      </CardContent>
    </Card>
  );
}
