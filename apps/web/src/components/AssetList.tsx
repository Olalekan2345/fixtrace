import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { assetName, CATEGORY_LABELS, formatMeter, type Asset } from "@fixtrace/shared";
import { Time } from "@/components/common";
import { Badge } from "@/components/ui/badge";

export function AssetList({ assets, basePath = "/app/assets" }: { assets: Asset[]; basePath?: string }) {
  return (
    <ul className="divide-y rounded-xl border bg-card">
      {assets.map((a) => (
        <li key={a.id}>
          <Link to={`${basePath}/${a.id}`} className="flex items-center gap-4 px-4 py-3 hover:bg-muted/50">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{assetName(a)}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <code className="font-mono">{a.id}</code>
                <Badge variant="muted">{CATEGORY_LABELS[a.category]}</Badge>
                <span>Registered at {formatMeter(a.initialMeter, a.meterUnit)}</span>
                <span>
                  <Time unix={a.createdAt} />
                </span>
                <span>{a.eventCount} events</span>
                {a.pendingTransfer && <Badge variant="warning">Transfer pending</Badge>}
              </p>
            </div>
            <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
