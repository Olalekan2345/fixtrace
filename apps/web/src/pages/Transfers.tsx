import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight } from "lucide-react";
import { equipmentName, formatDateTime, type Equipment } from "@fixtrace/shared";
import { AddressLabel, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { TransferDialog } from "@/components/Dialogs";
import { EquipmentVisual } from "@/components/EquipmentVisual";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAsync, useFleet } from "@/lib/hooks";
import { useFixTrace } from "@/lib/store";

export function TransfersPage() {
  const { account, client, revision } = useFixTrace();
  const fleet = useFleet();
  const [selected, setSelected] = useState<Equipment | null>(null);
  const outgoing = useAsync(
    async () => (account ? (await client.listRecordsByAuthor(account.address)).filter((r) => r.kind === "transfer") : []),
    [client, account?.address, revision],
  );

  const history = useMemo(() => {
    const items: { id: string; equipmentId: string; name: string; at: number; from: string; to: string; direction: "in" | "out" }[] = [];
    for (const { equipment } of fleet.data ?? []) {
      const h = equipment.ownerHistory;
      for (let i = 1; i < h.length; i++) {
        if (h[i].owner === account?.address)
          items.push({ id: `${equipment.id}-${i}`, equipmentId: equipment.id, name: equipmentName(equipment), at: h[i].since, from: h[i - 1].owner, to: h[i].owner, direction: "in" });
      }
    }
    for (const r of outgoing.data ?? []) {
      const to = r.description.split(" to ").pop() ?? "";
      items.push({ id: r.id, equipmentId: r.equipmentId, name: r.equipmentId, at: r.createdAt, from: r.author, to, direction: "out" });
    }
    return items.sort((a, b) => b.at - a.at);
  }, [fleet.data, outgoing.data, account?.address]);

  return (
    <>
      <PageHeader title="Ownership transfers" description="Sell or hand over equipment on-chain. The passport and its full history move with it." />
      {fleet.error && <ErrorState error={fleet.error} onRetry={fleet.reload} />}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Transfer an asset</CardTitle>
            <CardDescription>Only the current owner can transfer. The buyer needs a Gno.land address.</CardDescription>
          </CardHeader>
          <CardContent>
            {fleet.loading && !fleet.data ? (
              <LoadingState />
            ) : !fleet.data?.length ? (
              <p className="text-sm text-muted-foreground">You don't own any equipment.</p>
            ) : (
              <ul className="divide-y">
                {fleet.data.map(({ equipment }) => (
                  <li key={equipment.id} className="flex items-center gap-3 py-2.5">
                    <EquipmentVisual type={equipment.type} size="sm" />
                    <Link to={`/assets/${equipment.id}`} className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{equipmentName(equipment)}</div>
                      <div className="font-mono text-xs text-muted-foreground">{equipment.id}</div>
                    </Link>
                    <Button size="sm" variant="outline" onClick={() => setSelected(equipment)}>
                      <ArrowLeftRight /> Transfer
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Your transfer history</CardTitle>
            <CardDescription>Incoming and outgoing, as recorded on-chain.</CardDescription>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <EmptyState title="No transfers yet" description="Transfers you send or receive appear here." />
            ) : (
              <ul className="space-y-2">
                {history.map((t) => (
                  <li key={t.id} className="rounded-lg border p-3">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {t.direction === "in" ? <ArrowDownLeft className="size-4 text-green-600" /> : <ArrowUpRight className="size-4 text-amber-600" />}
                      <Link to={`/assets/${t.equipmentId}`} className="hover:underline">
                        {t.name}
                      </Link>
                      <span className="ml-auto text-xs font-normal text-muted-foreground">{formatDateTime(t.at)}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      From <AddressLabel address={t.from} /> to <AddressLabel address={t.to} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
      <TransferDialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)} equipment={selected} />
    </>
  );
}
