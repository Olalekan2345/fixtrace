import { useState, type ReactNode } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, ExternalLink, Info, Loader2, XCircle } from "lucide-react";
import { formatDateTime, relativeTime, shortAddress, type AnomalyFlag, type ProofLabel } from "@fixtrace/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { txExplorerUrl } from "@/lib/config";
import { PHASE_LABEL, type TxState } from "@/lib/chain/tx";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground" role="status">
      <Loader2 className="size-4 animate-spin" /> {label}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-red-200 bg-destructive-soft/40 px-6 py-10 text-center" role="alert">
      <XCircle className="size-6 text-destructive" />
      <p className="max-w-md text-sm text-red-800">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-12 text-center">
      {icon && <div className="mb-1 text-muted-foreground">{icon}</div>}
      <p className="font-medium">{title}</p>
      {children && <div className="max-w-md text-sm text-muted-foreground">{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "warning" | "danger" | "success"; children: ReactNode; className?: string }) {
  const styles = {
    info: "border-sky-200 bg-sky-50 text-sky-900",
    warning: "border-amber-200 bg-accent-soft text-amber-900",
    danger: "border-red-200 bg-destructive-soft text-red-800",
    success: "border-green-200 bg-secondary-soft text-green-900",
  }[tone];
  const Icon = tone === "danger" ? XCircle : tone === "warning" ? AlertTriangle : tone === "success" ? CheckCircle2 : Info;
  return (
    <div className={cn("flex gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm", styles, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex shrink-0 items-center rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1200);
        });
      }}
      aria-label={label}
      title={label}
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  );
}

export function Address({ value, you, full = false }: { value: string; you?: string | null; full?: boolean }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <code className="truncate font-mono text-xs" title={value}>
        {full ? value : shortAddress(value, 10, 6)}
      </code>
      {you && you === value && <Badge variant="muted">you</Badge>}
      <CopyButton value={value} label="Copy address" />
    </span>
  );
}

export function Time({ unix }: { unix: number }) {
  if (!unix) return <span className="text-muted-foreground">—</span>;
  return (
    <time dateTime={new Date(unix * 1000).toISOString()} title={formatDateTime(unix)}>
      {relativeTime(unix)}
    </time>
  );
}

export function Digest({ value }: { value: string }) {
  if (!value) return <span className="text-muted-foreground">none</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <code className="truncate font-mono text-xs" title={value}>
        {value.slice(0, 12)}…{value.slice(-6)}
      </code>
      <CopyButton value={value} label="Copy digest" />
    </span>
  );
}

const TONE: Record<ProofLabel["tone"], "success" | "muted" | "warning" | "danger"> = {
  positive: "success",
  neutral: "muted",
  warning: "warning",
  negative: "danger",
};

export function ProofBadges({ labels }: { labels: ProofLabel[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {labels.map((l) => (
        <Badge key={l.key + l.text} variant={TONE[l.tone]}>
          {l.text}
        </Badge>
      ))}
    </div>
  );
}

export function AnomalyList({ flags, compact = false }: { flags: AnomalyFlag[]; compact?: boolean }) {
  if (flags.length === 0)
    return compact ? null : <p className="text-sm text-muted-foreground">No rule-based flags for this history.</p>;
  return (
    <ul className="space-y-2">
      {flags.map((f, i) => (
        <li key={f.code + i} className="rounded-lg border border-amber-200 bg-accent-soft/50 px-3 py-2 text-sm">
          <p className="font-medium text-amber-900">{f.title}</p>
          {!compact && <p className="mt-0.5 text-amber-900/80">{f.detail}</p>}
        </li>
      ))}
    </ul>
  );
}

/** Live transaction status. Shows the hash only as "submitted", never as proof. */
export function TxStatus({ state, className }: { state: TxState; className?: string }) {
  if (state.phase === "idle") return null;
  const tone =
    state.phase === "confirmed" ? "success" : state.phase === "rejected" || state.phase === "unconfirmed" || state.phase === "wrong_network" ? "warning" : state.phase === "failed" ? "danger" : "info";
  const explorer = state.hash ? txExplorerUrl(state.hash) : null;
  return (
    <div className={className} aria-live="polite">
      <Notice tone={tone}>
        <p className="flex items-center gap-2 font-medium">
          {(state.phase === "awaiting_signature" || state.phase === "confirming") && <Loader2 className="size-3.5 animate-spin" />}
          {PHASE_LABEL[state.phase]}
        </p>
        {state.message && <p className="mt-0.5">{state.message}</p>}
        {state.hash && (
          <p className="mt-1 flex flex-wrap items-center gap-1 text-xs">
            Tx hash <code className="break-all font-mono">{state.hash}</code>
            {state.height ? <span>· block {state.height}</span> : null}
            {explorer && (
              <a href={explorer} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">
                explorer <ExternalLink className="size-3" />
              </a>
            )}
          </p>
        )}
      </Notice>
    </div>
  );
}

export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="mt-0.5 min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
