import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowUpRight, Check, CircleDashed, FileDigit, ShieldCheck } from "lucide-react";
import {
  CATEGORY_LABELS,
  SERVICE_TYPE_LABELS,
  detectAnomalies,
  explainCode,
  formatDate,
  formatMeter,
  isAccepted,
  type AnomalyFlag,
  type Asset,
  type ChainEvent,
} from "@fixtrace/shared";
import { sampleReader } from "@/lib/sample";
import { cn } from "@/lib/utils";
import { delay } from "./primitives";

const REVIEW: Record<string, { label: string; tone: string }> = {
  confirmed: { label: "Owner confirmed", tone: "text-jade border-jade/30 bg-jade/[0.08]" },
  pending: { label: "Awaiting owner review", tone: "text-amber border-amber/30 bg-amber/[0.08]" },
  disputed: { label: "Disputed", tone: "text-ember border-ember/30 bg-ember/[0.08]" },
  owner_authored: { label: "Owner recorded", tone: "text-ash border-white/15 bg-white/[0.04]" },
};

function Chip({ className, children }: { className?: string; children: React.ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium", className)}>{children}</span>;
}

/**
 * A real render of the read-only SAMPLE-HILUX passport, from the same sample reader the app uses.
 * Clearly labelled as sample data: nothing here is read from a chain.
 */
export function PassportPreview({ className }: { className?: string }) {
  const [data, setData] = useState<{ asset: Asset; events: ChainEvent[] } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([sampleReader.getAsset("SAMPLE-HILUX"), sampleReader.listEvents("SAMPLE-HILUX", 0, 50)]).then(([asset, page]) => {
      if (live && asset) setData({ asset, events: page.items });
    });
    return () => {
      live = false;
    };
  }, []);

  if (!data) return <div className={cn("h-[540px] rounded-[22px] border border-white/10 bg-ink-2/80", className)} aria-hidden />;
  const { asset, events } = data;
  const accepted = events.filter((e) => isAccepted(e) && e.meter > 0);
  const highest = Math.max(asset.initialMeter, ...accepted.map((e) => e.meter));
  const flags: AnomalyFlag[] = detectAnomalies(asset, events);
  const records = events.filter((e) => e.type === "service" || e.type === "diagnostic").slice(-3).reverse();
  const transfer = events.find((e) => e.type === "transfer_accepted");

  return (
    <div
      className={cn(
        "rounded-[22px] border border-white/10 bg-[#0d1214]/90 p-5 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl sm:p-7",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="eyebrow !text-[10px]">Equipment passport</p>
        <Chip className="border-amber/30 text-amber">Sample data · not on-chain</Chip>
      </div>
      <div className="mt-5 flex items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h3 className="font-display text-[2.4rem] leading-none text-bone">
            {asset.make} {asset.model}
          </h3>
          <p className="mt-2 font-mono text-[11.5px] text-stone">
            {asset.year} · {CATEGORY_LABELS[asset.category]} · {asset.id}
          </p>
        </div>
        <div className="hidden text-right sm:block">
          <p className="text-[11px] text-stone">Status</p>
          <p className="mt-1 flex items-center justify-end gap-1.5 text-[13px] text-bone">
            <span className="size-1.5 rounded-full bg-jade" /> Registered
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-3 gap-4 border-b border-white/10 py-5">
        <div>
          <dt className="text-[11px] text-stone">Registered</dt>
          <dd className="mt-1 text-[13.5px] text-bone">{formatDate(asset.createdAt)}</dd>
        </div>
        <div>
          <dt className="text-[11px] text-stone">Highest accepted reading</dt>
          <dd className="mt-1 text-[13.5px] tabular-nums text-bone">{formatMeter(highest, asset.meterUnit)}</dd>
        </div>
        <div>
          <dt className="text-[11px] text-stone">Owners</dt>
          <dd className="mt-1 text-[13.5px] text-bone">{asset.owners.length}</dd>
        </div>
      </dl>

      <p className="mt-5 text-[11px] uppercase tracking-[0.2em] text-stone">Recent records</p>
      <ul className="mt-3 space-y-2.5">
        {records.map((e, i) => {
          const r = REVIEW[e.reviewState] ?? REVIEW.owner_authored;
          return (
            <li key={e.id} className="reveal flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3" style={delay(200 + i * 120)}>
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-ash">
                {e.type === "diagnostic" ? <FileDigit className="size-4" /> : <ShieldCheck className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] text-bone">
                  {e.type === "diagnostic" ? `Diagnostic scan · ${e.codes.join(", ")}` : SERVICE_TYPE_LABELS[e.serviceType as keyof typeof SERVICE_TYPE_LABELS] ?? "Service"}
                </p>
                <p className="mt-0.5 text-[11.5px] text-stone">
                  {formatDate(e.occurredAt || e.recordedAt)} · {formatMeter(e.meter, asset.meterUnit)} · by {e.authorRole}
                </p>
              </div>
              <Chip className={cn("hidden shrink-0 sm:inline-flex", r.tone)}>{r.label}</Chip>
            </li>
          );
        })}
      </ul>

      {flags[0] && (
        <div className="mt-4 flex gap-2.5 rounded-xl border border-amber/25 bg-amber/[0.06] px-3.5 py-3 text-[12.5px] text-amber">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>
            <span className="text-bone">Rule-based flag:</span> {flags[0].title}
          </span>
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-[12px] text-stone">
        <span>{transfer ? `Ownership transferred ${formatDate(transfer.recordedAt)} · technician access reset` : "One owner since registration"}</span>
        <Link to="/verify/SAMPLE-HILUX" className="link-draw inline-flex items-center gap-1 text-bone">
          Open this passport <ArrowUpRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}

/** The rule library's real explanation of P0401, laid out as a workshop would read it. */
export function DiagnosticPreview({ className }: { className?: string }) {
  const e = explainCode("P0401");
  return (
    <div className={cn("rounded-[22px] border border-white/10 bg-[#0d1214]/95 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] backdrop-blur-xl", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-7">
        <p className="eyebrow !text-[10px]">Diagnostic assistant · example</p>
        <div className="flex gap-2">
          <Chip className="border-white/15 text-ash">Rule-based, not AI</Chip>
          <Chip className="border-amber/30 bg-amber/[0.08] text-amber">
            <span className="pulse-ring size-1.5 rounded-full bg-amber" /> Inspection suggested
          </Chip>
        </div>
      </div>

      <div className="grid gap-6 px-5 py-6 sm:px-7 md:grid-cols-[auto_1fr] md:gap-10">
        <div>
          <p className="font-mono text-[44px] leading-none tracking-tight text-bone sm:text-[56px]">{e.code}</p>
          <p className="mt-3 text-[12px] text-stone">
            {e.protocol} · {e.system}
          </p>
        </div>
        <div>
          <p className="font-display text-[1.75rem] leading-tight text-bone">{e.title}</p>
          <p className="mt-2 text-[14px] leading-relaxed text-ash">{e.meaning}</p>
        </div>
      </div>

      <div className="grid border-t border-white/10 md:grid-cols-2">
        <div className="border-white/10 px-5 py-5 sm:px-7 md:border-r">
          <p className="text-[11px] uppercase tracking-[0.2em] text-stone">Possible causes</p>
          <p className="mt-1 text-[11.5px] text-amber/90">Not confirmed faults. Testing decides.</p>
          <ol className="mt-4 space-y-2.5">
            {e.possibleCauses.map((c, i) => (
              <li key={c} className="reveal flex gap-3 text-[13.5px] text-bone/90" style={delay(120 + i * 90)}>
                <span className="font-mono text-[11px] text-stone">{String(i + 1).padStart(2, "0")}</span>
                {c}
              </li>
            ))}
          </ol>
        </div>
        <div className="px-5 py-5 sm:px-7">
          <p className="text-[11px] uppercase tracking-[0.2em] text-stone">What a technician may check</p>
          <ul className="mt-4 space-y-2.5">
            {e.inspection.map((c, i) => (
              <li key={c} className="reveal flex gap-3 text-[13.5px] text-bone/90" style={delay(220 + i * 90)}>
                <CircleDashed className="mt-0.5 size-4 shrink-0 text-jade" />
                {c}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-4 border-t border-white/10 px-5 py-5 text-[12.5px] sm:px-7 md:grid-cols-[1.2fr_1fr]">
        <div className="flex gap-3 text-ash">
          <FileDigit className="mt-0.5 size-4 shrink-0 text-stone" />
          <span>
            <span className="text-bone">Evidence.</span> The scan report is fingerprinted (SHA-256) in your browser. Only the fingerprint goes on-chain; the
            file stays with you.
          </span>
        </div>
        <ul className="grid grid-cols-1 gap-1.5 text-ash sm:grid-cols-3 md:grid-cols-1">
          {["Meter reading consistent", "Dates consistent", "Evidence not reused"].map((c) => (
            <li key={c} className="flex items-center gap-2">
              <Check className="size-3.5 text-jade" /> {c}
            </li>
          ))}
        </ul>
      </div>
      <p className="border-t border-white/10 px-5 py-3.5 text-[11.5px] leading-relaxed text-stone sm:px-7">{e.uncertainty}</p>
    </div>
  );
}
