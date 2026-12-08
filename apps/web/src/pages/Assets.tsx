import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { LIMITS, normalizeAssetId } from "@fixtrace/shared";
import { AssetList } from "@/components/AssetList";
import { EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApp, useData } from "@/lib/app";
import { ConnectPrompt, useViewer } from "./Dashboard";

export function AssetsPage() {
  const { reader, mode } = useApp();
  const me = useViewer();
  const navigate = useNavigate();
  const [lookup, setLookup] = useState("");
  const [page, setPage] = useState(0);
  const mine = useData(me ? () => reader.listAssetsByOwner(me, 0, LIMITS.pageSize) : null, [reader, me]);
  const all = useData(() => reader.listAssets(page * LIMITS.pageSize, LIMITS.pageSize), [reader, page]);

  return (
    <div>
      <PageHeader
        title="Assets"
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
      <form
        className="mb-6 flex max-w-md gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (lookup.trim()) navigate(`/app/assets/${normalizeAssetId(lookup)}`);
        }}
      >
        <Input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Open a passport by ID (FX-…)" aria-label="Passport ID" />
        <Button type="submit" variant="outline">
          <Search /> Open
        </Button>
      </form>
      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine">Mine</TabsTrigger>
          <TabsTrigger value="all">All on {mode === "sample" ? "sample set" : "chain"}</TabsTrigger>
        </TabsList>
        <TabsContent value="mine">
          {!me ? (
            <ConnectPrompt what="passports you own" />
          ) : mine.loading && !mine.data ? (
            <LoadingState />
          ) : mine.error ? (
            <ErrorState message={mine.error} onRetry={mine.reload} />
          ) : mine.data?.items.length ? (
            <AssetList assets={mine.data.items} />
          ) : (
            <EmptyState title="You do not own any passports yet" />
          )}
        </TabsContent>
        <TabsContent value="all">
          {all.loading && !all.data ? (
            <LoadingState />
          ) : all.error ? (
            <ErrorState message={all.error} onRetry={all.reload} />
          ) : all.data?.items.length ? (
            <>
              <p className="mb-2 text-xs text-muted-foreground">
                {all.data.total} passports, newest first. All passport data is public.
              </p>
              <AssetList assets={all.data.items} />
              <div className="mt-3 flex gap-2">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <Button variant="outline" size="sm" disabled={(page + 1) * LIMITS.pageSize >= all.data.total} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            </>
          ) : (
            <EmptyState title="No passports registered yet" />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
