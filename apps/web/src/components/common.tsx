import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import { DEMO_ACCOUNTS, shortAddress, type HealthStatus, type RecordStatus } from "@fixtrace/shared";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, tone = "default", icon, hint }: { label: string; value: ReactNode; tone?: "default" | "warning" | "danger" | "success"; icon?: ReactNode; hint?: ReactNode }) {
  const toneClass = { default: "text-foreground", warning: "text-accent", danger: "text-destructive", success: "text-primary" }[tone];
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
        {label}
        {icon && <span className="text-muted-foreground/70 [&_svg]:size-4">{icon}</span>}
      </div>
      <div className={cn("mt-2 text-2xl font-semibold tabular", toneClass)}>{value}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </Card>
  );
}

export function HealthBadge({ status }: { status: HealthStatus }) {
  if (status === "healthy") return <Badge variant="success">Healthy</Badge>;
  if (status === "needs_service") return <Badge variant="warning">Needs service</Badge>;
  return <Badge variant="danger">Critical</Badge>;
}

export function RecordStatusBadge({ status }: { status: RecordStatus }) {
  if (status === "approved") return <Badge variant="success">Approved</Badge>;
  if (status === "pending") return <Badge variant="warning">Pending approval</Badge>;
  return <Badge variant="danger">Rejected</Badge>;
}

const DEMO_NAMES: Record<string, string> = Object.fromEntries(Object.values(DEMO_ACCOUNTS).map((a) => [a.address, a.name]));

/** Address with a friendly name when known (demo identities). */
export function AddressLabel({ address, className, full = false }: { address: string; className?: string; full?: boolean }) {
  const name = DEMO_NAMES[address];
  return (
    <span className={cn("inline-flex min-w-0 items-baseline gap-1.5", className)} title={address}>
      {name && <span className="font-medium text-foreground">{name}</span>}
      <code className="truncate font-mono text-xs text-muted-foreground">{full ? address : shortAddress(address)}</code>
    </span>
  );
}

export function EmptyState({ title, description, action, icon }: { title: string; description?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card px-6 py-12 text-center">
      <div className="mb-3 rounded-full bg-muted p-3 text-muted-foreground [&_svg]:size-5">{icon ?? <Inbox />}</div>
      <h3 className="font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive-soft/50 p-4 text-sm">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1">
        <div className="font-medium text-red-800">Could not load data</div>
        <div className="mt-0.5 break-words text-red-700/90">{error.message}</div>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="shrink-0 text-sm font-medium text-red-800 underline-offset-2 hover:underline cursor-pointer">
          Retry
        </button>
      )}
    </div>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" /> {label}
    </div>
  );
}

/** Donut chart for health scores / fleet distribution. */
export function Donut({
  segments,
  size = 132,
  stroke = 14,
  children,
}: {
  segments: { value: number; color: string; label: string }[];
  size?: number;
  stroke?: number;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  let offset = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={segments.map((s) => `${s.label}: ${s.value}`).join(", ")}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-muted)" strokeWidth={stroke} />
        {segments.map((s) => {
          const len = (s.value / total) * c;
          const el = (
            <circle
              key={s.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(0, len - (segments.length > 1 && s.value ? 2 : 0))} ${c}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              className="transition-[stroke-dasharray] duration-700"
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

export function healthColor(score: number) {
  return score >= 80 ? "#22C55E" : score >= 50 ? "#F59E0B" : "#DC2626";
}
