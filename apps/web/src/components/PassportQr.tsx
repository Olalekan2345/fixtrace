import { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Download, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import type { Equipment } from "@fixtrace/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { publicBaseUrl } from "@/lib/config";
import { useFixTrace } from "@/lib/store";

export function verifyUrl(id: string) {
  return `${publicBaseUrl()}/verify/${encodeURIComponent(id)}`;
}

export function PassportQr({ equipment }: { equipment: Equipment }) {
  const { mode } = useFixTrace();
  const ref = useRef<HTMLDivElement>(null);
  const url = verifyUrl(equipment.id);

  const download = () => {
    const svg = ref.current?.querySelector("svg");
    if (!svg) return;
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `fixtrace-${equipment.id}.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>QR verification</CardTitle>
        <CardDescription>Stick it on the machine. Anyone can scan it to see the verified history, with no wallet needed.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center gap-4">
        <div ref={ref} className="rounded-xl border bg-white p-3">
          <QRCodeSVG value={url} size={164} level="M" fgColor="#0F172A" marginSize={0} title={`FIXTRACE ${equipment.id}`} />
        </div>
        <div className="text-center">
          <div className="font-mono text-sm font-semibold">{equipment.id}</div>
          <div className="mt-0.5 max-w-full break-all text-xs text-muted-foreground">{url}</div>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(url);
              toast.success("Verification link copied");
            }}
          >
            <Copy /> Copy link
          </Button>
          <Button size="sm" variant="outline" onClick={download}>
            <Download /> SVG
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a href={url} target="_blank" rel="noreferrer">
              <ExternalLink /> Open
            </a>
          </Button>
        </div>
        {mode === "demo" && (
          <p className="text-center text-xs text-muted-foreground">
            Demo mode: the link verifies against this browser's demo ledger. Deploy the realm for verification from any device.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
