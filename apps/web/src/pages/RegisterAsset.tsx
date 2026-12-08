import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Download, ShieldCheck } from "lucide-react";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  identifierCommitment,
  LIMITS,
  newAssetId,
  normalizeIdentifier,
  randomSaltHex,
  registerInputSchema,
  type Category,
  type MeterUnit,
} from "@fixtrace/shared";
import { Notice, PageHeader, TxStatus } from "@/components/common";
import { WalletControl } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { useApp, useTx } from "@/lib/app";
import { isBusy } from "@/lib/chain/tx";
import { registerAsset } from "@/lib/chain/writes";

interface DisclosureCard {
  assetId: string;
  identifier: string;
  salt: string;
  commitment: string;
}

function downloadCard(card: DisclosureCard) {
  const body = {
    type: "fixtrace.identifier-disclosure/v1",
    note: "Keep this file private. Share it only with someone you want to prove the VIN/serial to. Anyone with it can check the on-chain commitment.",
    assetId: card.assetId,
    identifier: card.identifier,
    salt: card.salt,
    commitment: card.commitment,
    algorithm: 'sha256("fixtrace.idc/v1|" + normalizedIdentifier + "|" + salt)',
  };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(body, null, 2)], { type: "application/json" }));
  a.download = `fixtrace-${card.assetId}-disclosure.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function RegisterAssetPage() {
  const { mode, account, wrongNetwork, liveReader } = useApp();
  const navigate = useNavigate();
  const tx = useTx();
  const assetId = useMemo(() => newAssetId(), []);
  const [form, setForm] = useState({ category: "vehicle" as Category, make: "", model: "", year: "", meterUnit: "km" as MeterUnit, meter: "", identifier: "" });
  const [card, setCard] = useState<DisclosureCard | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = isBusy(tx.state);

  if (mode !== "live" || !liveReader)
    return (
      <div>
        <PageHeader title="Register an asset" />
        <Notice tone="warning">Registration writes to the chain, so it is only available in live mode. Sample mode is read-only.</Notice>
      </div>
    );

  const setCategory = (c: Category) => setForm({ ...form, category: c, meterUnit: c === "generator" ? "hours" : "km" });

  const submit = async () => {
    setError(null);
    let commitment = "";
    if (form.identifier.trim()) {
      const norm = normalizeIdentifier(form.identifier);
      if (!card || card.identifier !== norm) {
        const salt = randomSaltHex(16);
        try {
          const c = await identifierCommitment(norm, salt);
          setCard({ assetId, identifier: norm, salt, commitment: c });
          setSaved(false);
        } catch (e) {
          setError((e as Error).message);
        }
        return; // show the disclosure card step first
      }
      if (!saved) return setError("Download and keep the disclosure card before registering.");
      commitment = card.commitment;
    }
    const input = {
      category: form.category,
      make: form.make,
      model: form.model,
      year: Number(form.year),
      meterUnit: form.meterUnit,
      meter: form.meter === "" ? NaN : Number(form.meter),
      identifierCommitment: commitment,
    };
    const r = registerInputSchema.safeParse(input);
    if (!r.success) return setError(r.error.issues[0]?.message ?? "Check the form");
    const final = await tx.run(registerAsset(liveReader, r.data, assetId));
    if (final.phase === "confirmed") navigate(`/app/assets/${assetId}`);
  };

  return (
    <div className="max-w-2xl">
      <PageHeader title="Register an asset" description="Creates a public passport owned by your wallet. Everything you enter here is public and permanent." />
      {!account && (
        <Notice tone="info" className="mb-4">
          <div className="flex flex-wrap items-center gap-3">
            Connect Adena to sign the registration. <WalletControl />
          </div>
        </Notice>
      )}
      <Card>
        <CardContent className="pt-5">
          <form
            className="grid gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void submit();
            }}
          >
            <fieldset disabled={busy || tx.state.phase === "confirmed"} className="grid gap-5">
              <div className="grid gap-2">
                <span className="text-sm font-medium">Category</span>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Category">
                  {CATEGORIES.map((c) => (
                    <label key={c} className="flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary-soft/40">
                      <input type="radio" name="category" checked={form.category === c} onChange={() => setCategory(c)} />
                      {CATEGORY_LABELS[c]}
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Make" htmlFor="rg-make">
                  <Input id="rg-make" maxLength={LIMITS.makeModel} value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} required />
                </Field>
                <Field label="Model" htmlFor="rg-model">
                  <Input id="rg-model" maxLength={LIMITS.makeModel} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} required />
                </Field>
                <Field label="Model year" htmlFor="rg-year">
                  <Input id="rg-year" inputMode="numeric" maxLength={4} value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value.replace(/[^\d]/g, "") })} required />
                </Field>
                <Field label={form.meterUnit === "km" ? "Current odometer (km)" : "Current engine hours"} htmlFor="rg-meter">
                  <Input id="rg-meter" inputMode="numeric" value={form.meter} onChange={(e) => setForm({ ...form, meter: e.target.value.replace(/[^\d]/g, "") })} required />
                </Field>
              </div>
              <Field label="Meter unit" htmlFor="rg-unit" hint="Cannot be changed later. Readings are only compared within this unit.">
                <Select id="rg-unit" value={form.meterUnit} onChange={(e) => setForm({ ...form, meterUnit: e.target.value as MeterUnit })}>
                  <option value="km">Kilometres</option>
                  <option value="hours">Engine hours</option>
                </Select>
              </Field>
              <Field
                label="VIN or serial number (optional, never published)"
                htmlFor="rg-id"
                hint="Stays in this browser. Only a salted SHA-256 commitment is recorded, so you can later prove the number to a buyer without publishing it."
              >
                <Input id="rg-id" value={form.identifier} onChange={(e) => (setForm({ ...form, identifier: e.target.value }), setCard(null))} autoComplete="off" />
              </Field>
            </fieldset>

            {card && (
              <Card className="border-primary/40 bg-primary-soft/20">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ShieldCheck className="size-4 text-primary" /> Save your disclosure card
                  </CardTitle>
                  <CardDescription>
                    It holds the identifier and the random salt. Without it the commitment can never be checked. FIXTRACE does not keep a copy.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3">
                  <Button type="button" variant="outline" onClick={() => (downloadCard(card), setSaved(true))}>
                    <Download /> Download disclosure card
                  </Button>
                  <label className="flex items-start gap-2 text-sm">
                    <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="mt-0.5" />I have saved the card somewhere private.
                  </label>
                </CardContent>
              </Card>
            )}

            <Notice tone="warning">
              Do not enter names, phone numbers, addresses, number plates or invoice details. Registration needs a small amount of GNOT for the fee and
              storage deposit.
            </Notice>
            <p className="text-xs text-muted-foreground">
              Passport ID: <code className="font-mono">{assetId}</code> (random, chosen in your browser)
            </p>
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            <TxStatus state={tx.state} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={busy || !account || wrongNetwork}>
                {card && !saved ? "Continue" : form.identifier.trim() && !card ? "Next: disclosure card" : "Sign and register"}
              </Button>
              <Button type="button" variant="ghost" asChild>
                <Link to="/app/assets">Cancel</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
