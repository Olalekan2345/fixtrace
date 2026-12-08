import { useState } from "react";
import { AlertTriangle, HelpCircle, Sparkles } from "lucide-react";
import { explainCode, SAFETY_NOTE } from "@fixtrace/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { paraphrase } from "@/lib/ollama";
import { usePrefs } from "@/lib/settings";

/**
 * One diagnostic code. The explanation comes from the rule library and is
 * labelled "Rule-based". Unknown or manufacturer-specific codes are shown as
 * unknown, never interpreted.
 */
export function DtcCard({ code }: { code: string }) {
  const e = explainCode(code);
  const prefs = usePrefs();
  const [para, setPara] = useState<{ text?: string; reason?: string; busy?: boolean }>({});

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm font-semibold">{e.code}</code>
        <span className="font-medium">{e.title}</span>
        <Badge variant="outline">Rule-based</Badge>
        {e.protocol !== "invalid" && <Badge variant="muted">{e.protocol}</Badge>}
        {e.status === "unknown" && (
          <Badge variant="warning">
            <HelpCircle /> Unknown
          </Badge>
        )}
      </div>
      <p className="mt-2 text-sm">{e.meaning}</p>
      {e.status === "known" && (
        <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Possible causes</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {e.possibleCauses.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">What a technician may check</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {e.inspection.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">{e.uncertainty}</p>
      {e.safetyCritical && (
        <p className="mt-2 flex gap-1.5 text-xs text-amber-800">
          <AlertTriangle className="size-3.5 shrink-0" /> {SAFETY_NOTE}
        </p>
      )}
      {e.status === "known" && prefs.ollamaEnabled && prefs.ollamaModel && (
        <div className="mt-3 border-t pt-3">
          {para.text ? (
            <div>
              <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Sparkles className="size-3.5" /> AI paraphrase (local model {prefs.ollamaModel}) of the rule-based text above. It adds no new facts.
              </p>
              <p className="mt-1 text-sm">{para.text}</p>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={para.busy}
                onClick={async () => {
                  setPara({ busy: true });
                  const r = await paraphrase(e, { url: prefs.ollamaUrl, model: prefs.ollamaModel });
                  setPara(r.ok ? { text: r.text } : { reason: r.reason });
                }}
              >
                <Sparkles /> {para.busy ? "Asking local model…" : "Plain-language paraphrase"}
              </Button>
              {para.reason && <span className="text-xs text-muted-foreground">Paraphrase not shown: {para.reason}. The rule-based text stands.</span>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
