import { Link } from "react-router-dom";
import { ArrowLeftRight, Boxes, ClipboardCheck, Plus, Wallet } from "lucide-react";
import { assetName, type Asset, type ChainEvent } from "@fixtrace/shared";
import { AssetList } from "@/components/AssetList";
import { EmptyState, ErrorState, LoadingState, Notice, PageHeader } from "@/components/common";
import { WalletControl } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApp, useData } from "@/lib/app";
import { loadAllEvents } from "@/lib/chain/reader";
import { SAMPLE_ADDR } from "@/lib/sample";

/** The address whose data is shown: the wallet in live mode, the sample owner in sample mode. */
export function useViewer(role: "owner" | "technician" = "owner"): string | null {
  const { mode, account } = useApp();
  if (mode === "sample") return role === "owner" ? SAMPLE_ADDR.owner : SAMPLE_ADDR.technician;
  return account?.address ?? null;
}

export function ConnectPrompt({ what }: { what: string }) {
  return (
    <EmptyState icon={<Wallet className="size-6" />} title="Connect your wallet" action={<WalletControl />}>
      Connect Adena to see {what}. Public passports can still be read on the Verify page without a wallet.
    </EmptyState>
  );
}

export function DashboardPage() {
  const { reader, mode } = useApp();
  const me = useViewer();
  const q = useData(
    me
      ? async () => {
          const [owned, tech, incoming] = await Promise.all([reader.listAssetsByOwner(me), reader.listAssetsByTechnician(me), reader.listIncomingTransfers(me)]);
          // Pending technician records on the first owned passports (bounded).
          const pending: { asset: Asset; event: ChainEvent }[] = [];
          for (const a of owned.items.slice(0, 20)) {
            const events = await loadAllEvents(reader, a.id);
            for (const e of events) if (e.reviewState === "pending" && !e.supersededBy) pending.push({ asset: a, event: e });
          }
          return { owned, tech, incoming, pending };
        }
      : null,
    [reader, me],
  );

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={mode === "sample" ? "Viewing the sample owner's passports." : "Your passports, reviews waiting for you and incoming transfers."}
        actions={
          mode === "live" && me ? (
            <Button asChild>
              <Link to="/app/assets/new">
                <Plus /> Register asset
              </Link>
            </Button>
          ) : null
        }
      />
      {!me ? (
        <ConnectPrompt what="your passports" />
      ) : q.loading && !q.data ? (
        <LoadingState />
      ) : q.error ? (
        <ErrorState message={q.error} onRetry={q.reload} />
      ) : q.data ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <section className="space-y-3" aria-labelledby="owned-h">
            <h2 id="owned-h" className="flex items-center gap-2 font-medium">
              <Boxes className="size-4" /> Passports you own ({q.data.owned.total})
            </h2>
            {q.data.owned.items.length ? (
              <AssetList assets={q.data.owned.items} />
            ) : (
              <EmptyState
                title="No passports yet"
                action={
                  mode === "live" ? (
                    <Button asChild>
                      <Link to="/app/assets/new">Register your first asset</Link>
                    </Button>
                  ) : undefined
                }
              >
                Register a vehicle or generator to start its append-only history.
              </EmptyState>
            )}
            {q.data.tech.total > 0 && (
              <>
                <h2 className="pt-3 font-medium">Passports you can service ({q.data.tech.total})</h2>
                <AssetList assets={q.data.tech.items} />
              </>
            )}
          </section>
          <aside className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardCheck className="size-4" /> Awaiting your review ({q.data.pending.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.pending.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No technician records are waiting for you.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {q.data.pending.map(({ asset, event }) => (
                      <li key={event.id}>
                        <Link to={`/app/assets/${asset.id}#${event.id}`} className="block rounded-lg border p-2.5 hover:bg-muted/50">
                          <span className="font-medium">{assetName(asset)}</span>
                          <span className="block text-xs text-muted-foreground">
                            {event.type} · {event.id}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ArrowLeftRight className="size-4" /> Incoming transfers ({q.data.incoming.total})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {q.data.incoming.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nobody has offered you a passport.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {q.data.incoming.items.map((a) => (
                      <li key={a.id}>
                        <Link to={`/app/assets/${a.id}?tab=transfer`} className="block rounded-lg border p-2.5 hover:bg-muted/50">
                          {assetName(a)} <span className="block font-mono text-xs text-muted-foreground">{a.id}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            {mode === "live" && (
              <Notice tone="info">
                Need test GNOT for fees? Use the{" "}
                <a href="https://faucet.gno.land" target="_blank" rel="noreferrer" className="underline">
                  Gno faucet
                </a>
                .
              </Notice>
            )}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
