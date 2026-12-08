import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardCheck, PenLine, Plus } from "lucide-react";
import { equipmentName, type ServiceRecord } from "@fixtrace/shared";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { AddRecordDialog } from "@/components/Dialogs";
import { RecordTimeline } from "@/components/RecordTimeline";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAsync, useFleet } from "@/lib/hooks";
import { useFixTrace, useTx } from "@/lib/store";

export function MaintenancePage() {
  const { account, client, revision } = useFixTrace();
  const run = useTx();
  const fleet = useFleet();
  const [open, setOpen] = useState(false);
  const authored = useAsync(
    async () => (account ? client.listRecordsByAuthor(account.address) : []),
    [client, account?.address, revision],
  );
  const equipmentById = useAsync(async () => {
    const ids = [...new Set((authored.data ?? []).map((r) => r.equipmentId))];
    const list = await Promise.all(ids.map((id) => client.getEquipment(id)));
    return Object.fromEntries(list.filter(Boolean).map((e) => [e!.id, e!]));
  }, [authored.data, client]);

  const pending = useMemo(
    () =>
      (fleet.data ?? [])
        .map(({ equipment, records }) => ({ equipment, records: records.filter((r) => r.status === "pending") }))
        .filter((g) => g.records.length > 0),
    [fleet.data],
  );
  const pendingCount = pending.reduce((n, g) => n + g.records.length, 0);

  const approve = (r: ServiceRecord) => void run("Approve record", (c) => client.approveRecord(c, r.id), () => `${r.id} approved & co-signed`);
  const reject = (r: ServiceRecord, reason: string) => void run("Reject record", (c) => client.rejectRecord(c, r.id, reason), () => `${r.id} rejected`);

  const mine = [...(authored.data ?? [])].filter((r) => r.kind !== "registration").sort((a, b) => b.createdAt - a.createdAt);

  return (
    <>
      <PageHeader
        title="Maintenance"
        description="Technicians sign records with their wallet; owners co-sign to make them part of the verified history."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus /> Submit record
          </Button>
        }
      />
      {fleet.error && <ErrorState error={fleet.error} onRetry={fleet.reload} />}
      <Tabs defaultValue={pendingCount ? "approvals" : "submitted"}>
        <TabsList>
          <TabsTrigger value="approvals">
            <ClipboardCheck className="size-4" /> Awaiting your approval {pendingCount > 0 && <span className="rounded-full bg-accent px-1.5 text-[11px] font-semibold text-white">{pendingCount}</span>}
          </TabsTrigger>
          <TabsTrigger value="submitted">
            <PenLine className="size-4" /> Signed by you
          </TabsTrigger>
        </TabsList>

        <TabsContent value="approvals" className="space-y-4">
          {fleet.loading && !fleet.data ? (
            <LoadingState />
          ) : pending.length === 0 ? (
            <EmptyState title="Nothing to approve" description="When a technician signs a record for one of your assets, it appears here for your co-signature." />
          ) : (
            pending.map(({ equipment, records }) => (
              <Card key={equipment.id}>
                <CardHeader>
                  <CardTitle>
                    <Link to={`/assets/${equipment.id}`} className="hover:underline">
                      {equipmentName(equipment)}
                    </Link>{" "}
                    <code className="font-mono text-xs font-normal text-muted-foreground">{equipment.id}</code>
                  </CardTitle>
                  <CardDescription>Check the work and reading before co-signing. Flags are computed on-chain at submission.</CardDescription>
                </CardHeader>
                <CardContent>
                  <RecordTimeline equipment={equipment} records={records} canReview onApprove={approve} onReject={reject} />
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="submitted">
          {authored.loading && !authored.data ? (
            <LoadingState />
          ) : mine.length === 0 ? (
            <EmptyState
              title="You haven't signed any records"
              description="Scan the equipment's QR label or enter its passport ID to submit a maintenance, repair, inspection or diagnostic record."
              action={
                <Button onClick={() => setOpen(true)}>
                  <Plus /> Submit record
                </Button>
              }
            />
          ) : (
            <Card>
              <ul className="divide-y">
                {mine.map((r) => {
                  const eq = equipmentById.data?.[r.equipmentId];
                  return (
                    <li key={r.id}>
                      <Link to={`/assets/${r.equipmentId}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{r.title}</div>
                          <div className="truncate text-xs text-muted-foreground">
                            {r.equipmentId}
                            {eq ? ` · ${equipmentName(eq)}` : ""} · {new Date(r.createdAt).toLocaleDateString()}
                            {r.note ? ` · Note: ${r.note}` : ""}
                          </div>
                        </div>
                        <span
                          className={
                            r.status === "approved" ? "text-xs font-medium text-green-700" : r.status === "pending" ? "text-xs font-medium text-amber-700" : "text-xs font-medium text-red-700"
                          }
                        >
                          {r.status === "approved" ? "Owner approved" : r.status === "pending" ? "Awaiting owner" : "Rejected"}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </TabsContent>
      </Tabs>
      <AddRecordDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
