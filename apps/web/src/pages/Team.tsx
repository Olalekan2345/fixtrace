import { useState, type FormEvent } from "react";
import { ShieldCheck, UserMinus, UserPlus } from "lucide-react";
import { DEMO_ACCOUNTS, formatDate, isValidAddress } from "@fixtrace/shared";
import { AddressLabel, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/input";
import { useAsync } from "@/lib/hooks";
import { useFixTrace, useTx } from "@/lib/store";

export function TeamPage() {
  const { account, client, revision, mode } = useFixTrace();
  const run = useTx();
  const [address, setAddress] = useState("");
  const [name, setName] = useState("");
  const techs = useAsync(async () => (account ? client.listTechnicians(account.address) : []), [client, account?.address, revision]);
  const employers = useAsync(async () => (account ? client.listEmployers(account.address) : []), [client, account?.address, revision]);

  const valid = isValidAddress(address);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || !name.trim()) return;
    const res = await run("Authorize technician", (c) => client.authorizeTechnician(c, address.trim(), name.trim()), () => `${name.trim()} authorized`);
    if (res) {
      setAddress("");
      setName("");
    }
  };

  return (
    <>
      <PageHeader title="Team & technicians" description="Authorized technicians' records are trusted; anyone else's are flagged for review." />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="h-fit lg:col-span-2">
          <CardHeader>
            <CardTitle>Authorize a technician</CardTitle>
            <CardDescription>Applies to all equipment you own. Stored on-chain.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="grid gap-4">
              <Field label="Workshop or technician name" htmlFor="tm-name">
                <Input id="tm-name" value={name} maxLength={64} onChange={(e) => setName(e.target.value)} placeholder="AutoCare Workshop" />
              </Field>
              <Field label="Gno.land address" htmlFor="tm-addr" hint={mode === "demo" ? `Demo: QuickFix Garage is ${DEMO_ACCOUNTS.rogue.address}` : undefined}>
                <Input id="tm-addr" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="g1…" className="font-mono" aria-invalid={!!address && !valid} />
              </Field>
              {address && !valid && <p className="-mt-2 text-xs text-destructive">That is not a valid g1 address.</p>}
              <Button type="submit" disabled={!valid || !name.trim()}>
                <UserPlus /> Authorize
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-3">
          <Card>
            <CardHeader>
              <CardTitle>Your technicians</CardTitle>
            </CardHeader>
            <CardContent>
              {techs.error && <ErrorState error={techs.error} onRetry={techs.reload} />}
              {techs.loading && !techs.data ? (
                <LoadingState />
              ) : !techs.data?.length ? (
                <EmptyState title="No technicians yet" description="Authorize the workshops you trust so their signed records carry full weight." />
              ) : (
                <ul className="divide-y">
                  {techs.data.map((t) => (
                    <li key={t.address} className="flex flex-wrap items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 font-medium">
                          {t.name}
                          {t.active ? <Badge variant="success">Active</Badge> : <Badge variant="muted">Revoked</Badge>}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          <AddressLabel address={t.address} full /> · since {formatDate(t.authorizedAt)}
                        </div>
                      </div>
                      {t.active ? (
                        <Button size="sm" variant="outline" onClick={() => void run("Revoke technician", (c) => client.revokeTechnician(c, t.address), () => `${t.name} revoked`)}>
                          <UserMinus /> Revoke
                        </Button>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => void run("Re-authorize technician", (c) => client.authorizeTechnician(c, t.address, t.name), () => `${t.name} re-authorized`)}>
                          Re-authorize
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Owners who trust you</CardTitle>
              <CardDescription>If you're a technician: fleets that have authorized your address.</CardDescription>
            </CardHeader>
            <CardContent>
              {!employers.data?.length ? (
                <p className="text-sm text-muted-foreground">No owner has authorized this address yet.</p>
              ) : (
                <ul className="space-y-2">
                  {employers.data.map((t) => (
                    <li key={t.owner} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                      <ShieldCheck className="size-4 text-primary" />
                      <AddressLabel address={t.owner} />
                      <span className="ml-auto text-xs text-muted-foreground">as "{t.name}" · {formatDate(t.authorizedAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
