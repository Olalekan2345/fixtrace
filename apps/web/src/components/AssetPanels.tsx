import { useState } from "react";
import { addressSchema, formatDateTime, LIMITS, type Asset, type Permissions } from "@fixtrace/shared";
import { Address, EmptyState, Notice, TxStatus } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { useTx } from "@/lib/app";
import type { Reader } from "@/lib/chain/reader";
import { isBusy } from "@/lib/chain/tx";
import * as W from "@/lib/chain/writes";

export function PermissionsPanel({
  reader,
  asset,
  permissions,
  me,
  canWrite,
}: {
  reader: Reader;
  asset: Asset;
  permissions: Permissions | null;
  me?: string | null;
  canWrite: boolean;
}) {
  const isOwner = !!me && me === asset.owner;
  const grantTx = useTx();
  const revokeTx = useTx();
  const [tech, setTech] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const grants = permissions?.grants ?? [];
  const active = grants.filter((g) => g.active);
  const history = grants.filter((g) => !g.active);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <Card>
        <CardHeader>
          <CardTitle>Authorised technicians</CardTitle>
          <CardDescription>
            Technicians can add service and diagnostic records; each stays “awaiting owner review” until the owner confirms or disputes it. All grants
            are revoked automatically when ownership transfers.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {active.length === 0 && <p className="text-sm text-muted-foreground">No technician has write access.</p>}
          {active.map((g) => (
            <div key={g.technician} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
              <div className="min-w-0 text-sm">
                <Address value={g.technician} you={me} />
                <p className="text-xs text-muted-foreground">Granted {formatDateTime(g.grantedAt)}</p>
              </div>
              {isOwner && canWrite && (
                <Button variant="outline" size="sm" onClick={() => (setRevoking(g.technician), setReason(""), revokeTx.reset())}>
                  Revoke
                </Button>
              )}
              {revoking === g.technician && (
                <form
                  className="grid w-full gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!isBusy(revokeTx.state)) void revokeTx.run(W.revokeTechnician(reader, asset.id, g.technician, reason.trim()));
                  }}
                >
                  <Field label="Reason (optional, public)" htmlFor="rk-reason">
                    <Input id="rk-reason" maxLength={LIMITS.reason} value={reason} onChange={(e) => setReason(e.target.value)} />
                  </Field>
                  <div className="flex gap-2">
                    <Button type="submit" variant="destructive" size="sm" disabled={isBusy(revokeTx.state) || revokeTx.state.phase === "confirmed"}>
                      Sign revocation
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setRevoking(null)} disabled={isBusy(revokeTx.state)}>
                      Cancel
                    </Button>
                  </div>
                  <TxStatus state={revokeTx.state} />
                </form>
              )}
            </div>
          ))}
          {history.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">Past grants ({history.length})</summary>
              <ul className="mt-2 space-y-2">
                {history.map((g, i) => (
                  <li key={g.technician + i} className="rounded-lg border p-3">
                    <Address value={g.technician} you={me} />
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(g.grantedAt)} → {formatDateTime(g.revokedAt)}
                      {g.revokeReason && <> · {g.revokeReason === "ownership_transferred" ? "ended by ownership transfer" : g.revokeReason}</>}
                    </p>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </CardContent>
      </Card>

      {isOwner && canWrite && (
        <Card>
          <CardHeader>
            <CardTitle>Grant access</CardTitle>
            <CardDescription>Paste the technician's Gno address (g1…). Ask them for it; never share private keys.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const r = addressSchema.safeParse(tech.trim());
                if (!r.success) return setError(r.error.issues[0]?.message ?? "Invalid address");
                if (r.data === asset.owner) return setError("The owner already has write access.");
                if (active.some((g) => g.technician === r.data)) return setError("This technician already has access.");
                setError(null);
                if (!isBusy(grantTx.state)) void grantTx.run(W.grantTechnician(reader, asset.id, r.data));
              }}
            >
              <Field label="Technician address" htmlFor="gr-addr">
                <Input id="gr-addr" value={tech} onChange={(e) => (setTech(e.target.value), grantTx.reset())} placeholder="g1…" className="font-mono" autoComplete="off" />
              </Field>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={isBusy(grantTx.state)}>
                Sign grant
              </Button>
              <TxStatus state={grantTx.state} />
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function TransferPanel({ reader, asset, me, canWrite }: { reader: Reader; asset: Asset; me?: string | null; canWrite: boolean }) {
  const isOwner = !!me && me === asset.owner;
  const pending = asset.pendingTransfer;
  const isRecipient = !!me && !!pending && pending.recipient === me;
  const tx = useTx();
  const [to, setTo] = useState("");
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = isBusy(tx.state);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Ownership</CardTitle>
          <CardDescription>A transfer moves control of this passport. It is not a legal title transfer.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <ol className="space-y-2">
            {asset.owners.map((o, i) => (
              <li key={o.owner + o.since} className="flex flex-wrap items-center gap-2">
                <Badge variant={i === asset.owners.length - 1 ? "success" : "muted"}>{i === asset.owners.length - 1 ? "Current" : `Owner ${i + 1}`}</Badge>
                <Address value={o.owner} you={me} />
                <span className="text-xs text-muted-foreground">since {formatDateTime(o.since)}</span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{pending ? "Pending transfer" : "Transfer"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {pending ? (
            <>
              <p className="flex flex-wrap items-center gap-1">
                Offered to <Address value={pending.recipient} you={me} /> on {formatDateTime(pending.proposedAt)}.
              </p>
              {isRecipient && canWrite && (
                <>
                  <Notice tone="info">Accepting makes you the owner. Every technician grant is revoked so you start with a clean permission list.</Notice>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={busy || tx.state.phase === "confirmed"} onClick={() => void tx.run(W.acceptTransfer(reader, asset.id, me!))}>
                      Accept ownership
                    </Button>
                    <Button variant="outline" disabled={busy || tx.state.phase === "confirmed"} onClick={() => void tx.run(W.cancelTransfer(reader, asset.id))}>
                      Decline
                    </Button>
                  </div>
                </>
              )}
              {isOwner && canWrite && (
                <Button variant="outline" disabled={busy || tx.state.phase === "confirmed"} onClick={() => void tx.run(W.cancelTransfer(reader, asset.id))}>
                  Cancel transfer
                </Button>
              )}
            </>
          ) : isOwner && canWrite ? (
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const r = addressSchema.safeParse(to.trim());
                if (!r.success) return setError(r.error.issues[0]?.message ?? "Invalid address");
                if (r.data === asset.owner) return setError("That is already the owner.");
                if (!ack) return setError("Confirm that you understand what transfer does.");
                setError(null);
                if (!busy) void tx.run(W.proposeTransfer(reader, asset.id, r.data));
              }}
            >
              <Field label="Recipient address" htmlFor="tr-to" hint="The recipient must accept from their own wallet.">
                <Input id="tr-to" value={to} onChange={(e) => (setTo(e.target.value), tx.reset())} placeholder="g1…" className="font-mono" autoComplete="off" />
              </Field>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5" />
                I understand that once accepted, I lose control of this passport and all technician grants end.
              </label>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" disabled={busy}>
                Sign transfer offer
              </Button>
            </form>
          ) : (
            <EmptyState title="No pending transfer">Only the owner can offer this passport to another address.</EmptyState>
          )}
          <TxStatus state={tx.state} />
        </CardContent>
      </Card>
    </div>
  );
}
