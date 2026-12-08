import { useRef } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Download, Printer } from "lucide-react";
import { CopyButton } from "@/components/common";
import { Button } from "@/components/ui/button";
import { publicBaseUrl } from "@/lib/config";

export function verifyUrl(assetId: string) {
  return `${publicBaseUrl()}/verify/${encodeURIComponent(assetId)}`;
}

function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** QR code linking to the public verification page. Contains only the URL. */
export function PassportQr({ assetId, label }: { assetId: string; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const url = verifyUrl(assetId);

  const svgText = () => {
    const svg = ref.current?.querySelector("svg");
    return svg ? new XMLSerializer().serializeToString(svg) : "";
  };

  const downloadPng = async () => {
    const text = svgText();
    if (!text) return;
    const img = new Image();
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.drawImage(img, 0, 0, 1024, 1024);
    canvas.toBlob((b) => b && download(`fixtrace-${assetId}.png`, b), "image/png");
  };

  return (
    <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
      <div className="print-area mx-auto w-fit rounded-xl border bg-white p-5 text-center">
        <div ref={ref}>
          <QRCodeSVG value={url} size={200} level="M" marginSize={2} title={`Verify ${assetId}`} />
        </div>
        <p className="mt-2 font-mono text-sm font-semibold">{assetId}</p>
        <p className="text-xs text-slate-600">{label}</p>
        <p className="mt-1 text-[10px] text-slate-500">Scan to view the public FIXTRACE passport</p>
      </div>
      <div className="space-y-3 text-sm">
        <p>Anyone who scans this code opens the public passport page. No login or wallet is needed to read it.</p>
        <p className="flex items-center gap-1 break-all rounded-md bg-muted px-3 py-2 font-mono text-xs">
          {url} <CopyButton value={url} label="Copy link" />
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => download(`fixtrace-${assetId}.svg`, new Blob([svgText()], { type: "image/svg+xml" }))}>
            <Download /> SVG
          </Button>
          <Button variant="outline" size="sm" onClick={() => void downloadPng()}>
            <Download /> PNG
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer /> Print label
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          The QR code holds only the link. It does not contain the VIN, serial number or any owner details.
        </p>
      </div>
    </div>
  );
}
