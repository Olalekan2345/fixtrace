import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ExternalLink, QrCode, Search } from "lucide-react";
import { assetName, CATEGORY_LABELS, formatDateTime, formatMeter, normalizeAssetId } from "@fixtrace/shared";
import { Address, AnomalyList, Digest, EmptyState, ErrorState, KeyValue, LoadingState, Notice } from "@/components/common";
import { IdentifierCheck } from "@/components/Evidence";
import { Timeline } from "@/components/Timeline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { gnowebRealmUrl, liveConfigured } from "@/lib/config";
import { useAsset } from "@/lib/useAsset";

function Lookup({ initial = "" }: { initial?: string }) {
  const navigate = useNavigate();
  const [value, setValue] = useState(initial);
  return (
    <form
      className="flex w-full max-w-lg gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (value.trim()) navigate(`/verify/${encodeURIComponent(normalizeAssetId(value))}`);
      }}
    >
      <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Passport ID, e.g. FX-7K3M9Q2W8P" aria-label="Passport ID" className="h-10" />
      <Button type="submit" size="lg">
        <Search /> Verify
      </Button>
    </form>
  );
}

export function VerifyPage() {
  const { id } = useParams();
  if (!id)
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 py-10 text-center">
        <QrCode className="size-10 text-primary" />
        <h1 className="text-2xl font-semibold tracking-tight">Verify an equipment passport</h1>
        <p className="text-muted-foreground">
          Enter the passport ID printed next to the QR code. Anyone can read a passport; no account or wallet is needed.
        </p>
        <Lookup />
        <p className="text-sm text-muted-foreground">
          Want to see what a passport looks like first? Open the{" "}
          <Link to="/verify/SAMPLE-HILUX" className="underline">
            sample vehicle
          </Link>{" "}
          or{" "}
          <Link to="/verify/SAMPLE-GEN-01" className="underline">
            sample generator
          </Link>{" "}
          (illustrative data, not on-chain).
        </p>
        {!liveConfigured && <Notice tone="warning">This deployment is not connected to a FIXTRACE realm, so only sample passports can be shown.</Notice>}
      </div>
    );
  return <VerifyDetail id={id} />;
}

function VerifyDetail({ id }: { id: string }) {
  const q = useAsset(id);
  if (q.problem)
    return (
      <div className="space-y-4">
        <ErrorState message={q.problem} />
        <Lookup initial={id} />
      </div>
    );
  if (q.loading && !q.data) return <LoadingState label="Reading passport…" />;
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data || !q.reader)
    return (
      <div className="space-y-4">
        <EmptyState title="No passport with this ID">
          {id} is not registered on {q.sample ? "the sample set" : "this chain"}. Check the ID for typos.
        </EmptyState>
        <Lookup initial={id} />
      </div>
    );

  const { asset, events, permissions } = q.data;
  const { anomalies, summary } = q.derived!;
  const chainLink = q.sample ? null : gnowebRealmUrl(asset.id);
  const activeTechs = permissions?.grants.filter((g) => g.active).length ?? 0;

  return (
    <div className="space-y-6">
      {q.sample && <Notice tone="warning">Sample passport: illustrative data, not recorded on any chain.</Notice>}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Equipment passport</p>
          <h1 className="text-2xl font-semibold tracking-tight">{assetName(asset)}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
            <code className="font-mono">{asset.id}</code>
            <Badge variant="muted">{CATEGORY_LABELS[asset.category]}</Badge>
            {asset.pendingTransfer && <Badge variant="warning">Transfer pending</Badge>}
          </p>
        </div>
        {chainLink && (
          <Button asChild variant="outline" size="sm">
            <a href={chainLink} target="_blank" rel="noreferrer">
              View realm render <ExternalLink />
            </a>
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <KeyValue
              items={[
                ["Current owner wallet", <Address key="o" value={asset.owner} />],
                ["Owners on record", String(asset.owners.length)],
                ["Registered", `${formatDateTime(asset.createdAt)} at ${formatMeter(asset.initialMeter, asset.meterUnit)}`],
                ["Highest accepted reading", formatMeter(summary.acceptedMeter, asset.meterUnit)],
                ["Accepted service records", String(summary.serviceRecords)],
                ["Awaiting owner review / disputed", `${summary.pendingReviews} / ${summary.disputed}`],
                ["Authorised technicians", String(activeTechs)],
                ["Identifier commitment", asset.identifierCommitment ? <Digest key="c" value={asset.identifierCommitment} /> : "Not recorded"],
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Rule-based flags ({anomalies.length})</CardTitle>
          </CardHeader>
          <CardContent>
            <AnomalyList flags={anomalies} compact />
            {anomalies.length === 0 && <p className="text-sm text-muted-foreground">No flags. That means no rule matched, not that the history is complete or true.</p>}
          </CardContent>
        </Card>
      </div>

      <Notice tone="info">
        A FIXTRACE passport shows which wallets recorded what, and when, and whether the owner confirmed technician records. It does not establish legal
        title, roadworthiness, true mileage, or that any work physically took place.
      </Notice>

      <section aria-labelledby="hist-h" className="space-y-3">
        <h2 id="hist-h" className="text-lg font-semibold">
          History ({events.length} events)
        </h2>
        <Timeline asset={asset} events={events} anomalies={anomalies} reader={q.reader} sample={q.sample} canWrite={false} isOwner={false} />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Check a disclosed VIN or serial number</CardTitle>
        </CardHeader>
        <CardContent>
          <IdentifierCheck commitment={asset.identifierCommitment} />
        </CardContent>
      </Card>
    </div>
  );
}
