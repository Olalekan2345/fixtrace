import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { config } from "@/lib/config";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm leading-relaxed">{children}</CardContent>
    </Card>
  );
}

const code = "rounded bg-muted px-1.5 py-0.5 font-mono text-xs";

export function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Help, privacy and limits</h1>

      <Section title="What FIXTRACE records">
        <p>
          Each vehicle or generator gets a passport on the Gno.land chain <code className={code}>{config.chainId}</code>: an append-only list of events
          (registration, service records, diagnostic codes, owner reviews, corrections, technician grants and ownership transfers). Nothing is edited
          or deleted; mistakes are fixed with a new correction that points at the old entry.
        </p>
        <p>
          Owners register passports and authorise technicians. A technician's record stays <em>awaiting owner review</em> until the owner confirms or
          disputes it. Accepting a transfer revokes every technician grant.
        </p>
      </Section>

      <Section title="What a passport does not prove">
        <ul className="list-disc space-y-1 pl-5">
          <li>It does not establish legal title or replace registration documents.</li>
          <li>It does not certify that equipment is roadworthy or safe to operate.</li>
          <li>It does not prove the true mileage or hours; it records what wallets reported.</li>
          <li>It does not prove that work physically happened. “Owner confirmed” means two parties agree, not that an inspector checked.</li>
          <li>“Evidence matches” means a file is byte-for-byte the one hashed at the time, not that its content is true.</li>
        </ul>
      </Section>

      <Section title="Rule-based flags and diagnostics">
        <p>
          Flags (meter decrease, conflicting dates, future dates, dates before the model year, reused evidence, disputes) come from fixed rules. They
          are prompts to look closer, not findings of fraud.
        </p>
        <p>
          Diagnostic explanations come from a small rule library of generic OBD-II codes and common J1939 SPN/FMI pairs. Unknown and
          manufacturer-specific codes are shown as unknown. Explanations list possible causes and checks; they never declare equipment safe or a repair
          certain. An optional local Ollama paraphrase can reword known explanations (Settings).
        </p>
      </Section>

      <Section title="Privacy">
        <p>Everything on-chain is public and permanent. Never enter names, phone numbers, addresses, number plates, invoices or full VINs.</p>
        <p>
          Evidence files are hashed in your browser; only the SHA-256 digest is stored. A VIN or serial is stored only as a salted commitment; you keep
          the salt in a disclosure card and can share it with a buyer, who checks it on the Verify page.
        </p>
        <p>FIXTRACE never asks for or handles private keys. Signing happens in the Adena wallet.</p>
      </Section>

      <Section title="Diagnostic reports from the gateway">
        <p>
          The FIXTRACE gateway is a small Python 3 script (standard library only) in the project repository. It writes reports in the
          <code className={code}>fixtrace.diagnostic-report/v1</code> format:
        </p>
        <pre className="overflow-x-auto rounded-lg bg-dark p-3 text-xs text-slate-100">
          {`python gateway/fixtrace_gateway.py simulate --profile vehicle \\
  --asset-id FX-XXXXXXXXXX --meter 84210 --out report.json
python gateway/fixtrace_gateway.py validate report.json
python gateway/fixtrace_gateway.py elm327 capture.txt \\
  --asset-id FX-XXXXXXXXXX --meter 84210 --out report.json`}
        </pre>
        <p>
          Simulated reports carry <code className={code}>"simulated": true</code> and are labelled “Simulated data” on every passport. The
          <code className={code}>elm327</code> command converts a saved text capture; it does not talk to an adapter or the vehicle bus.
        </p>
      </Section>

      <Section title="Fees and wallet states">
        <p>
          Writes need a little GNOT for the transaction fee and a storage deposit. On a testnet, get tokens from the{" "}
          <a href={config.faucetUrl} target="_blank" rel="noreferrer" className="underline">
            faucet
          </a>
          . A write shows “Waiting for your approval”, then “Submitted”, and only becomes “Confirmed on-chain” once FIXTRACE reads the new record back
          from the chain. Rejections, a wrong network, missing funds and realm errors are shown as such and nothing is recorded.
        </p>
      </Section>
    </div>
  );
}
