import { Link } from "react-router-dom";
import { ArrowRight, ClipboardCheck, FileSearch, KeyRound, QrCode, Stethoscope, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp, useData } from "@/lib/app";
import { config, liveConfigured } from "@/lib/config";

const STEPS = [
  { icon: KeyRound, title: "Owner registers", text: "A vehicle or generator gets a passport owned by the owner's wallet. A VIN or serial can be committed without publishing it." },
  { icon: Wrench, title: "Technicians record", text: "Authorised workshop wallets add service records and diagnostic codes, with a SHA-256 digest of any evidence file." },
  { icon: ClipboardCheck, title: "Owner reviews", text: "Technician records stay “awaiting review” until the owner confirms or disputes them. Nothing is edited, only appended." },
  { icon: QrCode, title: "Anyone verifies", text: "A buyer scans the QR label and reads the full history, the review states and rule-based flags. No login." },
];

function LiveCounts() {
  const { liveReader, chain } = useApp();
  const q = useData(liveReader ? () => liveReader.stats() : null, [liveReader]);
  if (!liveConfigured) return <p className="text-sm text-slate-400">This deployment is not connected to a realm yet; sample passports are available.</p>;
  if (q.error || chain.status === "unreachable") return <p className="text-sm text-slate-400">Live counts unavailable: the RPC did not respond.</p>;
  if (!q.data) return <p className="text-sm text-slate-400">Reading live counts…</p>;
  return (
    <p className="text-sm text-slate-300">
      Read from <code className="font-mono text-xs">{config.chainId}</code> just now: <strong className="text-white">{q.data.assets}</strong> passports,{" "}
      <strong className="text-white">{q.data.events}</strong> recorded events.
    </p>
  );
}

export function LandingPage() {
  return (
    <div className="-mx-4 -my-8 sm:-mx-6">
      <section className="bg-dark px-4 py-16 text-white sm:px-6 lg:py-24">
        <div className="mx-auto max-w-4xl">
          <p className="text-sm font-medium text-secondary">Equipment passports on Gno.land</p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">A maintenance history buyers can check, and nobody can quietly rewrite.</h1>
          <p className="mt-5 max-w-2xl text-lg text-slate-300">
            FIXTRACE keeps an append-only service and diagnostic log for vehicles and generators. Every entry is signed by the owner's or an authorised
            technician's wallet, and every technician entry shows whether the owner confirmed it.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link to="/app">
                Open the app <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10">
              <Link to="/verify">
                <FileSearch /> Verify a passport
              </Link>
            </Button>
          </div>
          <div className="mt-6">
            <LiveCounts />
          </div>
        </div>
      </section>

      <section className="px-4 py-14 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="rounded-xl border bg-card p-5">
                <s.icon className="size-5 text-primary" />
                <p className="mt-3 text-xs font-medium text-muted-foreground">Step {i + 1}</p>
                <p className="font-medium">{s.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-y bg-card px-4 py-14 sm:px-6">
        <div className="mx-auto grid max-w-5xl gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">What a passport shows</h2>
            <ul className="mt-4 space-y-2 text-sm">
              <li>Which wallet submitted each record, and the block it was recorded in.</li>
              <li>Whether the owner confirmed, disputed or has not yet reviewed technician records.</li>
              <li>Whether a file you hold is byte-for-byte the evidence that was hashed.</li>
              <li>Rule-based flags: falling meter readings, conflicting dates, reused evidence, disputes.</li>
              <li>Ownership history, and that technician access was reset at each transfer.</li>
            </ul>
          </div>
          <div>
            <h2 className="text-xl font-semibold tracking-tight">What it does not prove</h2>
            <ul className="mt-4 space-y-2 text-sm text-muted-foreground">
              <li>Legal title, roadworthiness or safety.</li>
              <li>True mileage or engine hours, only what was reported.</li>
              <li>That work physically took place.</li>
              <li>Anything about records kept outside FIXTRACE.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="px-4 py-14 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
              <Stethoscope className="size-5 text-primary" /> Diagnostic codes, explained carefully
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              OBD-II and J1939 codes from scans or gateway reports are explained by a rule library and labelled as such. Unknown and manufacturer-specific
              codes stay unknown. Personal data never goes on-chain: files are hashed in the browser and identifiers are salted commitments.
            </p>
          </div>
          <Button asChild variant="outline">
            <Link to="/verify/SAMPLE-HILUX">See a sample passport</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
