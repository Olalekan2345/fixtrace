import { Link } from "react-router-dom";
import { Wrench } from "lucide-react";
import { assetName, EVENT_TYPE_LABELS, type Asset, type ChainEvent } from "@fixtrace/shared";
import { EmptyState, ErrorState, LoadingState, PageHeader, ProofBadges, Time } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useApp, useData } from "@/lib/app";
import { loadAllEvents } from "@/lib/chain/reader";
import { proofLabels } from "@fixtrace/shared";
import { ConnectPrompt, useViewer } from "./Dashboard";

/** Technician view: passports this wallet may service and the status of its own records. */
export function WorkQueuePage() {
  const { reader, mode } = useApp();
  const me = useViewer("technician");
  const q = useData(
    me
      ? async () => {
          const assets = await reader.listAssetsByTechnician(me);
          const rows: { asset: Asset; mine: ChainEvent[] }[] = [];
          for (const a of assets.items) {
            const events = await loadAllEvents(reader, a.id);
            rows.push({ asset: a, mine: events.filter((e) => e.author === me && (e.type === "service" || e.type === "diagnostic" || e.type === "correction")).reverse() });
          }
          return { total: assets.total, rows };
        }
      : null,
    [reader, me],
  );

  return (
    <div>
      <PageHeader
        title="Technician queue"
        description={
          mode === "sample"
            ? "Viewing as the sample technician."
            : "Passports whose owners authorised this wallet, and the review status of the records you submitted."
        }
      />
      {!me ? (
        <ConnectPrompt what="passports you are authorised to service" />
      ) : q.loading && !q.data ? (
        <LoadingState />
      ) : q.error ? (
        <ErrorState message={q.error} onRetry={q.reload} />
      ) : !q.data?.rows.length ? (
        <EmptyState icon={<Wrench className="size-6" />} title="No authorisations">
          Ask an owner to grant your address on the passport's Permissions tab. Your address is shown in the wallet button.
        </EmptyState>
      ) : (
        <div className="space-y-4">
          {q.data.rows.map(({ asset, mine }) => {
            const pending = mine.filter((e) => e.reviewState === "pending" && !e.supersededBy).length;
            return (
              <Card key={asset.id}>
                <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>{assetName(asset)}</CardTitle>
                    <p className="font-mono text-xs text-muted-foreground">{asset.id}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm">
                      <Link to={`/app/assets/${asset.id}`}>Open passport</Link>
                    </Button>
                    {mode === "live" && (
                      <Button asChild size="sm" variant="outline">
                        <Link to={`/app/import?asset=${asset.id}`}>Import report</Link>
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent>
                  {mine.length === 0 ? (
                    <p className="text-sm text-muted-foreground">You have not submitted records for this passport.</p>
                  ) : (
                    <>
                      <p className="mb-2 text-xs text-muted-foreground">
                        {mine.length} of your records · {pending} awaiting owner review
                      </p>
                      <ul className="space-y-2">
                        {mine.slice(0, 10).map((e) => (
                          <li key={e.id} className="rounded-lg border p-3 text-sm">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-medium">{EVENT_TYPE_LABELS[e.type]}</span>
                              <span className="text-xs text-muted-foreground">
                                <Time unix={e.recordedAt} /> · <code className="font-mono">{e.id}</code>
                              </span>
                            </div>
                            <div className="mt-2">
                              <ProofBadges labels={proofLabels(e, { sample: mode === "sample" })} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
