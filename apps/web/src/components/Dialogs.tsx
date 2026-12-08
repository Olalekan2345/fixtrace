import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  EQUIPMENT_TYPES,
  EQUIPMENT_TYPE_LABELS,
  LIMITS,
  RECORD_KIND_LABELS,
  SUBMITTABLE_KINDS,
  ValidationError,
  equipmentName,
  isValidAddress,
  parseDtcList,
  validateRecordInput,
  validateRegisterInput,
  type Equipment,
  type EquipmentType,
  type RegisterEquipmentInput,
  type SubmittableKind,
  type UsageUnit,
} from "@fixtrace/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { useFixTrace, useTx } from "@/lib/store";
import { AddressLabel } from "@/components/common";

function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-md bg-destructive-soft px-3 py-2 text-sm text-red-700">{children}</p>;
}

// ---------------------------------------------------------------- register

const EMPTY_EQUIPMENT: RegisterEquipmentInput = {
  type: "vehicle",
  make: "",
  model: "",
  year: new Date().getFullYear(),
  serial: "",
  specs: "",
  usageUnit: "km",
  odometer: 0,
};

export function RegisterEquipmentDialog({
  open,
  onOpenChange,
  onRegistered,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onRegistered?: (id: string) => void;
}) {
  const { client } = useFixTrace();
  const run = useTx();
  const [form, setForm] = useState<RegisterEquipmentInput>(EMPTY_EQUIPMENT);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setForm(EMPTY_EQUIPMENT);
      setError("");
    }
  }, [open]);

  const set = <K extends keyof RegisterEquipmentInput>(k: K, v: RegisterEquipmentInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      validateRegisterInput(form);
    } catch (err) {
      setError(err instanceof ValidationError ? err.message : String(err));
      return;
    }
    setError("");
    setBusy(true);
    const res = await run("Register equipment", (caller) => client.registerEquipment(caller, form), (r) => `Passport ${r.id} created`);
    setBusy(false);
    if (res) {
      onOpenChange(false);
      onRegistered?.(res.id);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Register equipment</DialogTitle>
          <DialogDescription>Creates a tamper-proof digital passport. You become its on-chain owner.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" htmlFor="eq-type">
              <Select
                id="eq-type"
                value={form.type}
                onChange={(e) => {
                  const type = e.target.value as EquipmentType;
                  setForm((f) => ({ ...f, type, usageUnit: type === "vehicle" || type === "truck" ? "km" : "hours" }));
                }}
              >
                {EQUIPMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {EQUIPMENT_TYPE_LABELS[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Usage measured in" htmlFor="eq-unit">
              <Select id="eq-unit" value={form.usageUnit} onChange={(e) => set("usageUnit", e.target.value as UsageUnit)}>
                <option value="km">Kilometres (odometer)</option>
                <option value="hours">Engine hours (hour meter)</option>
              </Select>
            </Field>
            <Field label="Make" htmlFor="eq-make">
              <Input id="eq-make" value={form.make} maxLength={LIMITS.shortText} onChange={(e) => set("make", e.target.value)} placeholder="Toyota" required />
            </Field>
            <Field label="Model" htmlFor="eq-model">
              <Input id="eq-model" value={form.model} maxLength={LIMITS.shortText} onChange={(e) => set("model", e.target.value)} placeholder="Hilux" required />
            </Field>
            <Field label="Year" htmlFor="eq-year">
              <Input id="eq-year" type="number" inputMode="numeric" value={form.year} min={LIMITS.minYear} max={LIMITS.maxYear} onChange={(e) => set("year", Number(e.target.value))} required />
            </Field>
            <Field label={form.usageUnit === "km" ? "Current odometer (km)" : "Current hour meter (h)"} htmlFor="eq-odo">
              <Input id="eq-odo" type="number" inputMode="numeric" min={0} value={form.odometer} onChange={(e) => set("odometer", Math.round(Number(e.target.value)))} required />
            </Field>
          </div>
          <Field label={form.type === "vehicle" || form.type === "truck" ? "VIN" : "Serial number"} htmlFor="eq-serial">
            <Input id="eq-serial" value={form.serial} maxLength={LIMITS.shortText} onChange={(e) => set("serial", e.target.value)} placeholder="MR0HA3CD100123456" className="font-mono" required />
          </Field>
          <Field label="Specs" htmlFor="eq-specs" hint="Engine, configuration, location: anything a buyer should know.">
            <Input id="eq-specs" value={form.specs} maxLength={LIMITS.specs} onChange={(e) => set("specs", e.target.value)} placeholder="2.8L Diesel · Fleet vehicle" />
          </Field>
          <FormError>{error}</FormError>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Registering…" : "Register passport"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- add record

export interface RecordDraft {
  equipmentId?: string;
  kind?: SubmittableKind;
  title?: string;
  description?: string;
  dtcs?: string[];
  odometer?: number;
}

export function AddRecordDialog({
  open,
  onOpenChange,
  equipment,
  draft,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Known equipment; if absent the user types an ID. */
  equipment?: Equipment | null;
  draft?: RecordDraft;
}) {
  const { client, account } = useFixTrace();
  const run = useTx();
  const [equipmentId, setEquipmentId] = useState("");
  const [kind, setKind] = useState<SubmittableKind>("maintenance");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [odometer, setOdometer] = useState(0);
  const [dtcText, setDtcText] = useState("");
  const [target, setTarget] = useState<Equipment | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEquipmentId(equipment?.id ?? draft?.equipmentId ?? "");
    setKind(draft?.kind ?? "maintenance");
    setTitle(draft?.title ?? "");
    setDescription(draft?.description ?? "");
    setOdometer(draft?.odometer ?? equipment?.odometer ?? 0);
    setDtcText((draft?.dtcs ?? []).join(", "));
    setTarget(equipment ?? null);
    setError("");
  }, [open, equipment, draft]);

  // Look up a typed equipment ID.
  useEffect(() => {
    if (!open || equipment) return;
    const id = equipmentId.trim().toUpperCase();
    if (!/^FX-\d{6}$/.test(id)) {
      setTarget(null);
      return;
    }
    let cancelled = false;
    void client.getEquipment(id).then((eq) => {
      if (cancelled) return;
      setTarget(eq);
      if (eq && !draft?.odometer) setOdometer(eq.odometer);
    });
    return () => {
      cancelled = true;
    };
  }, [equipmentId, open, equipment, client, draft?.odometer]);

  const isOwner = !!target && target.owner === account?.address;
  const unit = target?.usageUnit ?? "km";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!target) return setError("Enter a valid, registered equipment ID (e.g. FX-000142)");
    const input = { equipmentId: target.id, kind, title, description, odometer, dtcs: parseDtcList(dtcText) };
    try {
      validateRecordInput(input);
    } catch (err) {
      return setError(err instanceof ValidationError ? err.message : String(err));
    }
    if (odometer > 0 && odometer < target.odometer) {
      const ok = window.confirm(
        `This reading (${odometer}) is lower than the verified ${target.odometer}. It will be permanently flagged as an odometer rollback. Submit anyway?`,
      );
      if (!ok) return;
    }
    setError("");
    setBusy(true);
    const res = await run(isOwner ? "Add record" : "Submit signed record", (caller) => client.addRecord(caller, input), () =>
      isOwner ? "Record added to the passport" : "Record signed: awaiting owner approval",
    );
    setBusy(false);
    if (res) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{isOwner || !target ? "Add maintenance record" : "Submit technician-signed record"}</DialogTitle>
          <DialogDescription>
            {target
              ? isOwner
                ? "You own this equipment, so the record is added immediately as owner-reported."
                : "Your signature is recorded on-chain. The owner must approve it before it joins the verified history."
              : "Records are signed by your wallet and stored on Gno.land."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          {!equipment && (
            <Field
              label="Equipment ID"
              htmlFor="rec-eq"
              hint={
                target ? (
                  <span>
                    {equipmentName(target)} · owner <AddressLabel address={target.owner} />
                  </span>
                ) : equipmentId ? (
                  "No passport found with this ID"
                ) : (
                  "Printed on the equipment's QR label"
                )
              }
            >
              <Input id="rec-eq" value={equipmentId} onChange={(e) => setEquipmentId(e.target.value)} placeholder="FX-000142" className="font-mono uppercase" />
            </Field>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Type" htmlFor="rec-kind">
              <Select id="rec-kind" value={kind} onChange={(e) => setKind(e.target.value as SubmittableKind)}>
                {SUBMITTABLE_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {RECORD_KIND_LABELS[k]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={unit === "km" ? "Odometer (km)" : "Hour meter (h)"} htmlFor="rec-odo" hint={target ? `Verified: ${target.odometer.toLocaleString("en-US")}` : undefined}>
              <Input id="rec-odo" type="number" min={0} inputMode="numeric" value={odometer} onChange={(e) => setOdometer(Math.round(Number(e.target.value)))} />
            </Field>
          </div>
          <Field label="Title" htmlFor="rec-title">
            <Input id="rec-title" value={title} maxLength={LIMITS.title} onChange={(e) => setTitle(e.target.value)} placeholder="Engine oil and filter replacement" required />
          </Field>
          <Field label="Work performed / notes" htmlFor="rec-desc">
            <Textarea id="rec-desc" value={description} maxLength={LIMITS.description} onChange={(e) => setDescription(e.target.value)} placeholder="Parts used, findings, measurements…" />
          </Field>
          <Field
            label="Trouble codes (optional)"
            htmlFor="rec-dtc"
            hint={kind === "repair" || kind === "maintenance" ? "Codes listed on a repair/maintenance record are marked as resolved." : "Codes found during this scan."}
          >
            <Input id="rec-dtc" value={dtcText} onChange={(e) => setDtcText(e.target.value)} placeholder="P0401, P0300" className="font-mono uppercase" />
          </Field>
          <FormError>{error}</FormError>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !target}>
              {busy ? "Signing…" : isOwner ? "Add record" : "Sign & submit"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------- transfer

export function TransferDialog({
  open,
  onOpenChange,
  equipment,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  equipment: Equipment | null;
}) {
  const { client, mode } = useFixTrace();
  const run = useTx();
  const [to, setTo] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setTo("");
      setConfirm("");
    }
  }, [open]);
  if (!equipment) return null;
  const valid = isValidAddress(to);
  const confirmed = confirm.trim().toUpperCase() === equipment.id;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || !confirmed) return;
    setBusy(true);
    const res = await run("Transfer ownership", (caller) => client.transferOwnership(caller, equipment.id, to.trim()), () => `${equipment.id} transferred`);
    setBusy(false);
    if (res) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Transfer {equipment.id}</DialogTitle>
          <DialogDescription>
            Ownership of the {equipmentName(equipment)} moves on-chain to the new owner. The full history travels with the passport. This cannot be undone by you.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <Field
            label="New owner address"
            htmlFor="tr-to"
            hint={mode === "demo" ? "Demo: try Bright Motors, g1saqwjshmwglr8uc6062h0uwd42p84yu5y9lmp4" : "A Gno.land g1… address"}
          >
            <Input id="tr-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="g1…" className="font-mono" aria-invalid={!!to && !valid} />
          </Field>
          {to && !valid && <p className="-mt-2 text-xs text-destructive">That is not a valid g1 address.</p>}
          <Field label={`Type ${equipment.id} to confirm`} htmlFor="tr-confirm">
            <Input id="tr-confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="font-mono uppercase" />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || !confirmed || busy}>
              {busy ? "Transferring…" : "Transfer ownership"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
