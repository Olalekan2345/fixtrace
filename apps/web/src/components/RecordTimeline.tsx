import { useState } from "react";
import {
  ArrowLeftRight,
  BadgeCheck,
  Check,
  ClipboardCheck,
  FileBadge,
  Radio,
  ScanLine,
  ShieldAlert,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  RECORD_KIND_LABELS,
  formatDateTime,
  formatUsage,
  type Equipment,
  type RecordKind,
  type ServiceRecord,
} from "@fixtrace/shared";
import { AddressLabel, RecordStatusBadge } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { useFixTrace } from "@/lib/store";
import { cn } from "@/lib/utils";

const KIND_ICON: Record<RecordKind, LucideIcon> = {
  registration: FileBadge,
  maintenance: Wrench,
  repair: Wrench,
  inspection: ClipboardCheck,
  diagnostic: ScanLine,
  telemetry: Radio,
  transfer: ArrowLeftRight,
};

const FLAG_LABEL: Record<string, string> = {
  ODOMETER_ROLLBACK: "Odometer rollback",
  UNAUTHORIZED_TECHNICIAN: "Unauthorized technician",
};

export function RecordTimeline({
  equipment,
  records,
  canReview = false,
  onApprove,
  onReject,
  highlight = [],
  compact = false,
}: {
  equipment: Equipment;
  records: ServiceRecord[];
  canReview?: boolean;
  onApprove?: (r: ServiceRecord) => void;
  onReject?: (r: ServiceRecord, reason: string) => void;
  highlight?: string[];
  compact?: boolean;
}) {
  const { client } = useFixTrace();
  const [rejecting, setRejecting] = useState<ServiceRecord | null>(null);
  const [reason, setReason] = useState("");
  const sorted = [...records].sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));

  return (
    <>
      <ol className="relative">
        {sorted.map((r, i) => {
          const Icon = KIND_ICON[r.kind];
          const flagged = r.flags.length > 0 && r.status !== "rejected";
          const last = i === sorted.length - 1;
          return (
            <li key={r.id} className={cn("relative flex gap-4 pb-5", last && "pb-0")}>
              {!last && <span className="absolute left-[15px] top-9 bottom-0 w-px bg-border" aria-hidden />}
              <span
                className={cn(
                  "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full ring-4 ring-card",
                  r.status === "rejected"
                    ? "bg-muted text-muted-foreground"
                    : flagged
                      ? "bg-destructive-soft text-destructive"
                      : r.status === "pending"
                        ? "bg-accent-soft text-amber-700"
                        : "bg-secondary-soft text-green-700",
                )}
              >
                <Icon className="size-4" />
              </span>
              <div
                className={cn(
                  "min-w-0 flex-1 rounded-lg border bg-card px-4 py-3",
                  highlight.includes(r.id) && "border-destructive/50 bg-destructive-soft/30",
                  r.status === "rejected" && "opacity-70",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className={cn("font-medium", r.status === "rejected" && "line-through decoration-muted-foreground/60")}>{r.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                      <span>{RECORD_KIND_LABELS[r.kind]}</span>
                      <span aria-hidden>·</span>
                      <span>{formatDateTime(r.createdAt)}</span>
                      {r.odometer > 0 && (
                        <>
                          <span aria-hidden>·</span>
                          <span className="tabular">{formatUsage(r.odometer, equipment.usageUnit)}</span>
                        </>
                      )}
                      <span aria-hidden>·</span>
                      <code className="font-mono">{r.id}</code>
                    </div>
                  </div>
                  <RecordStatusBadge status={r.status} />
                </div>

                {!compact && r.description && <p className="mt-2 text-sm text-foreground/80">{r.description}</p>}

                {(r.dtcs.length > 0 || flagged) && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.dtcs.map((d) => (
                      <Badge key={d} variant="dark" className="font-mono">
                        {d}
                      </Badge>
                    ))}
                    {flagged &&
                      r.flags.map((f) => (
                        <Badge key={f} variant="danger">
                          <ShieldAlert /> {FLAG_LABEL[f] ?? f}
                        </Badge>
                      ))}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    {r.authorRole === "technician" && r.technicianAuthorized ? (
                      <BadgeCheck className="size-3.5 text-primary" />
                    ) : null}
                    {r.authorRole === "technician" ? "Technician-signed" : r.authorRole === "gateway" ? "Gateway-logged" : "Owner-reported"}
                    {" by "}
                    <AddressLabel address={r.author} />
                  </span>
                  {r.status === "approved" && r.authorRole === "technician" && (
                    <span className="inline-flex items-center gap-1 text-green-700">
                      <Check className="size-3.5" /> Owner approved
                    </span>
                  )}
                  {client.kind === "gno" && <span className="text-primary">On-chain · Gno.land</span>}
                </div>
                {r.note && <p className="mt-1.5 text-xs text-red-700">Owner note: {r.note}</p>}

                {canReview && r.status === "pending" && (
                  <div className="mt-3 flex gap-2 border-t pt-3">
                    <Button size="sm" onClick={() => onApprove?.(r)}>
                      <Check /> Approve & co-sign
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setReason("");
                        setRejecting(r);
                      }}
                    >
                      <X /> Reject
                    </Button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject record {rejecting?.id}</DialogTitle>
            <DialogDescription>
              The record stays on-chain for transparency but is excluded from the verified history.
            </DialogDescription>
          </DialogHeader>
          <Field label="Reason" htmlFor="reject-reason">
            <Input id="reject-reason" value={reason} maxLength={120} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Work was never performed" autoFocus />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (rejecting) onReject?.(rejecting, reason);
                setRejecting(null);
              }}
            >
              Reject record
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
