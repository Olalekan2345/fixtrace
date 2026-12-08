import { useState } from "react";
import { ArrowLeftRight, ClipboardCheck, FileText, KeyRound, PencilLine, ScanLine, Stethoscope, Wrench } from "lucide-react";
import {
  EVENT_TYPE_LABELS,
  formatDate,
  formatDateTime,
  formatMeter,
  proofLabels,
  SERVICE_TYPE_LABELS,
  type AnomalyFlag,
  type Asset,
  type ChainEvent,
  type ServiceType,
} from "@fixtrace/shared";
import { Address, Digest, ProofBadges } from "@/components/common";
import { EvidenceCheck } from "@/components/Evidence";
import { CorrectionDialog, ReviewDialog } from "@/components/RecordDialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Reader } from "@/lib/chain/reader";
import { cn } from "@/lib/utils";

const ICON: Record<string, typeof Wrench> = {
  registered: FileText,
  service: Wrench,
  diagnostic: Stethoscope,
  review: ClipboardCheck,
  correction: PencilLine,
  technician_granted: KeyRound,
  technician_revoked: KeyRound,
  transfer_proposed: ArrowLeftRight,
  transfer_cancelled: ArrowLeftRight,
  transfer_accepted: ArrowLeftRight,
};

function title(e: ChainEvent): string {
  if (e.type === "service" && e.serviceType) return SERVICE_TYPE_LABELS[e.serviceType as ServiceType] ?? "Service";
  if (e.type === "correction") return e.correctionType === "meter_replacement" ? "Meter replacement" : "Corrected record";
  if (e.type === "review") return e.decision === "confirmed" ? "Owner confirmed a record" : "Owner disputed a record";
  if (e.type === "transfer_cancelled" && e.authorRole === "recipient") return "Transfer declined by recipient";
  return EVENT_TYPE_LABELS[e.type];
}

export interface TimelineProps {
  asset: Asset;
  events: ChainEvent[];
  anomalies: AnomalyFlag[];
  reader: Reader;
  sample: boolean;
  me?: string | null;
  canWrite: boolean;
  isOwner: boolean;
}

export function Timeline({ asset, events, anomalies, reader, sample, me, canWrite, isOwner }: TimelineProps) {
  const [review, setReview] = useState<ChainEvent | null>(null);
  const [correct, setCorrect] = useState<ChainEvent | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const flagged = new Map<string, AnomalyFlag[]>();
  for (const f of anomalies) for (const id of f.eventIds) flagged.set(id, [...(flagged.get(id) ?? []), f]);
  const ordered = [...events].sort((a, b) => b.seq - a.seq);

  return (
    <>
      <ol className="relative space-y-3 border-l pl-6" aria-label="Passport history, newest first">
        {ordered.map((e) => {
          const Icon = ICON[e.type] ?? FileText;
          const record = e.type === "service" || e.type === "diagnostic" || e.type === "correction";
          const flags = flagged.get(e.id) ?? [];
          const expanded = open === e.id;
          const canReview = canWrite && isOwner && record && e.authorRole === "technician" && !e.supersededBy;
          const canCorrect = canWrite && record && !e.supersededBy && e.correctionType !== "meter_replacement" && (isOwner || e.author === me);
          return (
            <li key={e.id} id={e.id} className={cn("relative rounded-xl border bg-card p-4", e.supersededBy && "opacity-70")}>
              <span className="absolute -left-[37px] top-4 flex size-6 items-center justify-center rounded-full border bg-card">
                <Icon className="size-3.5 text-primary" />
              </span>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">{title(e)}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Recorded {formatDateTime(e.recordedAt)} · block {e.recordedHeight}
                    {record && e.occurredAt !== e.recordedAt && <> · work dated {formatDate(e.occurredAt)}</>}
                  </p>
                </div>
                <code className="font-mono text-[11px] text-muted-foreground">{e.id}</code>
              </div>

              {e.summary && <p className="mt-2 whitespace-pre-wrap break-words text-sm">{e.summary}</p>}
              {e.type === "review" && (
                <p className="mt-2 text-sm">
                  On <a href={`#${e.refEventId}`} className="font-mono text-xs underline">{e.refEventId}</a>
                  {e.reason && <>: “{e.reason}”</>}
                </p>
              )}
              {e.type === "technician_revoked" && e.reason && <p className="mt-2 text-sm">Reason: {e.reason}</p>}
              {e.correctionType === "supersede" && (
                <p className="mt-2 text-sm">
                  Replaces <a href={`#${e.refEventId}`} className="font-mono text-xs underline">{e.refEventId}</a>
                </p>
              )}

              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                {(record || e.type === "registered") && e.meter > 0 && <span>Meter: {formatMeter(e.meter, asset.meterUnit)}</span>}
                <span className="inline-flex items-center gap-1">
                  By <Address value={e.author} you={me} /> ({e.authorRole})
                </span>
                {e.subject && (
                  <span className="inline-flex items-center gap-1">
                    {e.type.startsWith("transfer") ? (e.type === "transfer_accepted" ? "Previous owner" : "Recipient") : "Technician"} <Address value={e.subject} you={me} />
                  </span>
                )}
              </div>

              {e.codes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {e.codes.map((c) => (
                    <code key={c} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                      {c}
                    </code>
                  ))}
                </div>
              )}

              {record && (
                <div className="mt-3">
                  <ProofBadges labels={proofLabels(e, { sample })} />
                </div>
              )}
              {flags.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {flags.map((f, i) => (
                    <Badge key={f.code + i} variant="warning" title={f.detail}>
                      Flag: {f.title}
                    </Badge>
                  ))}
                </div>
              )}

              {(record || canReview || canCorrect) && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {record && (
                    <Button variant="ghost" size="sm" onClick={() => setOpen(expanded ? null : e.id)} aria-expanded={expanded}>
                      <ScanLine /> Evidence
                    </Button>
                  )}
                  {canReview && (
                    <Button variant="outline" size="sm" onClick={() => setReview(e)}>
                      <ClipboardCheck /> {e.reviewState === "pending" ? "Review" : "Change review"}
                    </Button>
                  )}
                  {canCorrect && (
                    <Button variant="ghost" size="sm" onClick={() => setCorrect(e)}>
                      <PencilLine /> Correct
                    </Button>
                  )}
                </div>
              )}
              {expanded && (
                <div className="mt-3 space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
                  <p className="flex flex-wrap items-center gap-1 text-xs">
                    Recorded digest: <Digest value={e.evidenceHash} />
                  </p>
                  <EvidenceCheck reader={reader} assetId={asset.id} eventId={e.id} recorded={e.evidenceHash} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {review && <ReviewDialog key={review.id} reader={reader} assetId={asset.id} event={review} open onOpenChange={(o) => !o && setReview(null)} />}
      {correct && (
        <CorrectionDialog key={correct.id} reader={reader} asset={asset} target={correct} isOwner={isOwner} open onOpenChange={(o) => !o && setCorrect(null)} />
      )}
    </>
  );
}
