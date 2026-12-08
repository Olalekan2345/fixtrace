import { useState, type FormEvent, type ReactNode } from "react";
import type { z } from "zod";
import {
  CORRECTION_TYPES,
  correctionInputSchema,
  dateInputToUnix,
  diagnosticInputSchema,
  LIMITS,
  reviewInputSchema,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPES,
  serviceInputSchema,
  unixToDateInput,
  type Asset,
  type ChainEvent,
  type ServiceType,
} from "@fixtrace/shared";
import { EvidencePicker } from "@/components/Evidence";
import { TxStatus } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { useTx } from "@/lib/app";
import type { Reader } from "@/lib/chain/reader";
import { isBusy } from "@/lib/chain/tx";
import * as W from "@/lib/chain/writes";

function firstIssue(r: z.ZodSafeParseResult<unknown>): string | null {
  if (r.success) return null;
  const i = r.error.issues[0];
  return i ? i.message : "Invalid input";
}

/** Dialog shell shared by all write forms. */
export function TxDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel,
  onSubmit,
  tx,
  error,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: ReactNode;
  submitLabel: string;
  onSubmit: () => void;
  tx: ReturnType<typeof useTx>;
  error: string | null;
  children: ReactNode;
}) {
  const busy = isBusy(tx.state);
  const done = tx.state.phase === "confirmed";
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (busy) return;
        if (!o) tx.reset();
        onOpenChange(o);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!busy && !done) onSubmit();
          }}
        >
          <fieldset disabled={busy || done} className="grid gap-4">
            {children}
          </fieldset>
          {error && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
          <TxStatus state={tx.state} />
          <DialogFooter>
            {done ? (
              <Button type="button" onClick={() => (tx.reset(), onOpenChange(false))}>
                Close
              </Button>
            ) : (
              <Button type="submit" disabled={busy}>
                {busy ? "Working…" : submitLabel}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const today = () => unixToDateInput(Math.floor(Date.now() / 1000));
const meterLabel = (a: Asset) => (a.meterUnit === "km" ? "Odometer (km)" : "Engine hours");

export function ServiceDialog({ reader, asset, open, onOpenChange }: { reader: Reader; asset: Asset; open: boolean; onOpenChange: (o: boolean) => void }) {
  const tx = useTx();
  const [form, setForm] = useState({ serviceType: "oil_change" as ServiceType, meter: "", date: today(), summary: "", evidenceHash: "" });
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const input = { serviceType: form.serviceType, meter: Number(form.meter), occurredAt: dateInputToUnix(form.date), summary: form.summary, evidenceHash: form.evidenceHash };
    const r = serviceInputSchema.safeParse(input);
    setError(form.meter === "" ? "Enter the meter reading" : firstIssue(r));
    if (!r.success || form.meter === "") return;
    void tx.run(W.submitService(reader, asset.id, r.data));
  };
  return (
    <TxDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Add service record"
      description="Signed by your wallet and appended to the passport. It cannot be edited later, only corrected by a new record."
      submitLabel="Sign and submit"
      onSubmit={submit}
      tx={tx}
      error={error}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Service type" htmlFor="sv-type">
          <Select id="sv-type" value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value as ServiceType })}>
            {SERVICE_TYPES.map((t) => (
              <option key={t} value={t}>
                {SERVICE_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Date of work" htmlFor="sv-date">
          <Input id="sv-date" type="date" value={form.date} max={today()} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
        </Field>
      </div>
      <Field label={meterLabel(asset)} htmlFor="sv-meter" hint="Whole number, as read at the time of the work.">
        <Input id="sv-meter" inputMode="numeric" value={form.meter} onChange={(e) => setForm({ ...form, meter: e.target.value.replace(/[^\d]/g, "") })} required />
      </Field>
      <Field label="Summary" htmlFor="sv-sum" hint={`${form.summary.length}/${LIMITS.summary}. Describe the work. No names, phone numbers, plates or invoices.`}>
        <Textarea id="sv-sum" maxLength={LIMITS.summary} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required />
      </Field>
      <EvidencePicker value={form.evidenceHash} onChange={(d) => setForm({ ...form, evidenceHash: d })} />
    </TxDialog>
  );
}

export function DiagnosticDialog({ reader, asset, open, onOpenChange }: { reader: Reader; asset: Asset; open: boolean; onOpenChange: (o: boolean) => void }) {
  const tx = useTx();
  const [form, setForm] = useState({ meter: "", codes: "", evidenceHash: "" });
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const codes = [...new Set(form.codes.split(/[\s,;]+/).map((c) => c.trim().toUpperCase()).filter(Boolean))];
    const r = diagnosticInputSchema.safeParse({ meter: Number(form.meter || 0), codes, evidenceHash: form.evidenceHash, sourceType: "manual" });
    setError(firstIssue(r));
    if (r.success) void tx.run(W.submitDiagnostic(reader, asset.id, r.data));
  };
  return (
    <TxDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Record diagnostic codes"
      description="Enter the codes read from the scan tool. To record a report file, use Import diagnostics instead."
      submitLabel="Sign and submit"
      onSubmit={submit}
      tx={tx}
      error={error}
    >
      <Field label="Codes" htmlFor="dg-codes" hint="Comma separated, e.g. P0420, P0171 or SPN110-FMI0. Leave empty to record a scan with no stored codes.">
        <Input id="dg-codes" value={form.codes} onChange={(e) => setForm({ ...form, codes: e.target.value })} autoComplete="off" />
      </Field>
      <Field label={`${meterLabel(asset)} (0 if not read)`} htmlFor="dg-meter">
        <Input id="dg-meter" inputMode="numeric" value={form.meter} onChange={(e) => setForm({ ...form, meter: e.target.value.replace(/[^\d]/g, "") })} />
      </Field>
      <EvidencePicker value={form.evidenceHash} onChange={(d) => setForm({ ...form, evidenceHash: d })} />
    </TxDialog>
  );
}

export function ReviewDialog({ reader, assetId, event, open, onOpenChange }: { reader: Reader; assetId: string; event: ChainEvent; open: boolean; onOpenChange: (o: boolean) => void }) {
  const tx = useTx();
  const [decision, setDecision] = useState<"confirmed" | "disputed">("confirmed");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const r = reviewInputSchema.safeParse({ decision, reason });
    setError(firstIssue(r));
    if (r.success) void tx.run(W.reviewService(reader, assetId, event.id, r.data.decision, r.data.reason, event.latestReviewId));
  };
  return (
    <TxDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Review ${event.id}`}
      description="Your review is appended to the history. A later review can change the effective decision; earlier reviews stay visible."
      submitLabel="Sign review"
      onSubmit={submit}
      tx={tx}
      error={error}
    >
      <div className="grid gap-2" role="radiogroup" aria-label="Decision">
        {(["confirmed", "disputed"] as const).map((d) => (
          <label key={d} className="flex cursor-pointer items-start gap-2 rounded-lg border p-3 text-sm has-[:checked]:border-primary">
            <input type="radio" name="decision" value={d} checked={decision === d} onChange={() => setDecision(d)} className="mt-0.5" />
            <span>
              <span className="font-medium">{d === "confirmed" ? "Confirm" : "Dispute"}</span>
              <span className="block text-muted-foreground">
                {d === "confirmed" ? "The record matches what I know about this work." : "The record is wrong or I have no knowledge of this work."}
              </span>
            </span>
          </label>
        ))}
      </div>
      <Field label={decision === "disputed" ? "Reason (required)" : "Note (optional)"} htmlFor="rv-reason" hint={`${reason.length}/${LIMITS.reason}`}>
        <Textarea id="rv-reason" maxLength={LIMITS.reason} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </TxDialog>
  );
}

export function CorrectionDialog({
  reader,
  asset,
  target,
  isOwner,
  open,
  onOpenChange,
}: {
  reader: Reader;
  asset: Asset;
  target?: ChainEvent;
  isOwner: boolean;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const tx = useTx();
  const [form, setForm] = useState({
    correctionType: (target ? "supersede" : "meter_replacement") as (typeof CORRECTION_TYPES)[number],
    meter: target ? String(target.meter || "") : "",
    summary: target?.summary ?? "",
    evidenceHash: "",
  });
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const r = correctionInputSchema.safeParse({ ...form, meter: Number(form.meter || 0), targetEventId: target?.id ?? "" });
    setError(firstIssue(r));
    if (r.success) void tx.run(W.submitCorrection(reader, asset.id, r.data));
  };
  return (
    <TxDialog
      open={open}
      onOpenChange={onOpenChange}
      title={target ? `Correct ${target.id}` : "Record a meter replacement"}
      description={
        target
          ? "Adds a corrected record that supersedes the original. The original stays visible and is marked superseded."
          : "Use this when the odometer or hour meter was replaced or reset. Later readings are compared from this new baseline."
      }
      submitLabel="Sign correction"
      onSubmit={submit}
      tx={tx}
      error={error}
    >
      {!target && !isOwner && <p className="text-sm text-destructive">Only the owner can record a meter replacement.</p>}
      <Field label={target ? `Corrected ${meterLabel(asset).toLowerCase()}` : `Reading on the new meter`} htmlFor="cr-meter">
        <Input id="cr-meter" inputMode="numeric" value={form.meter} onChange={(e) => setForm({ ...form, meter: e.target.value.replace(/[^\d]/g, "") })} />
      </Field>
      <Field label="Explanation" htmlFor="cr-sum" hint={`${form.summary.length}/${LIMITS.summary}`}>
        <Textarea id="cr-sum" maxLength={LIMITS.summary} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} required />
      </Field>
      <EvidencePicker value={form.evidenceHash} onChange={(d) => setForm({ ...form, evidenceHash: d })} />
    </TxDialog>
  );
}
