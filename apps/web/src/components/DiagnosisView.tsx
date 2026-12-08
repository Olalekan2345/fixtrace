import { Bot, CheckCircle2, CircleAlert, Cpu, OctagonAlert, ShieldCheck } from "lucide-react";
import type { CodeDiagnosis, DiagnosisResult, Severity } from "@fixtrace/ai";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const SEVERITY_BADGE: Record<Severity, "muted" | "warning" | "danger"> = {
  low: "muted",
  medium: "warning",
  high: "danger",
  critical: "danger",
};

export function SourceBadge({ result }: { result: DiagnosisResult }) {
  return result.source === "ollama" ? (
    <Badge variant="default" title="Generated locally by Ollama, grounded in the FIXTRACE knowledge base">
      <Bot /> AI · {result.model} (local)
    </Badge>
  ) : (
    <Badge variant="muted" title={result.fallbackReason}>
      <Cpu /> Rules engine{result.fallbackReason ? ` · ${result.fallbackReason}` : ""}
    </Badge>
  );
}

function CodeCard({ d }: { d: CodeDiagnosis }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b bg-muted/40 px-5 py-3">
        <span className="font-mono text-2xl font-bold tracking-tight">{d.code}</span>
        <Badge variant={SEVERITY_BADGE[d.severity]}>{d.statusLabel}</Badge>
        <span className="ml-auto text-xs text-muted-foreground">{d.system}</span>
      </div>
      <CardContent className="space-y-4 pt-4">
        <div>
          <h3 className="font-semibold">{d.title}</h3>
          <p className="mt-1 text-sm leading-relaxed text-foreground/80">{d.summary}</p>
        </div>
        <div
          className={cn(
            "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
            d.safeToOperate ? "bg-secondary-soft text-green-800" : "bg-destructive-soft text-red-700",
          )}
        >
          {d.safeToOperate ? <ShieldCheck className="size-4" /> : <OctagonAlert className="size-4" />}
          {d.safeToOperate ? "Generally safe to operate short-term; schedule an inspection." : "Limit use: repair before continued operation."}
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <h4 className="mb-2 text-sm font-semibold">Recommended next steps</h4>
            <ul className="space-y-1.5">
              {d.steps.map((s, i) => (
                <li key={i} className="flex gap-2 text-sm">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-secondary" /> {s}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4 className="mb-2 text-sm font-semibold">Likely causes</h4>
            <ul className="space-y-1.5">
              {d.causes.map((c, i) => (
                <li key={i} className="flex gap-2 text-sm text-foreground/80">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-muted-foreground/60" /> {c}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function DiagnosisView({ result }: { result: DiagnosisResult }) {
  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">{result.headline}</h2>
        <SourceBadge result={result} />
      </div>
      {result.codes.map((d) => (
        <CodeCard key={d.code} d={d} />
      ))}
      {result.recommendations.length > 0 && (
        <Card className="border-primary/25 bg-primary-soft/30">
          <CardContent className="pt-5">
            <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold">
              <CircleAlert className="size-4 text-primary" /> Overall recommendations
            </h4>
            <ul className="space-y-1.5 text-sm">
              {result.recommendations.map((r, i) => (
                <li key={i}>• {r}</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">
        Guidance only. Always confirm with a qualified technician and the manufacturer's service information.
      </p>
    </div>
  );
}
