import { lazy, Suspense, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowDown, ArrowRight, ArrowUpRight, ClipboardCheck, FileDigit, KeyRound, Link2, ScanLine, ShieldCheck, UserCheck, Wrench } from "lucide-react";
import { Lines, Photo, SectionLabel, delay, useCountUp, useReveal } from "@/components/landing/primitives";
import { useApp, useData } from "@/lib/app";
import { config, gnowebRealmUrl, liveConfigured } from "@/lib/config";
import type { MediaName } from "@/lib/media";
import { cn } from "@/lib/utils";

const WRAP = "mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12";

// Below-the-fold product previews load after the hero.
const PassportPreview = lazy(() => import("@/components/landing/Previews").then((m) => ({ default: m.PassportPreview })));
const DiagnosticPreview = lazy(() => import("@/components/landing/Previews").then((m) => ({ default: m.DiagnosticPreview })));
const PreviewSlot = ({ h }: { h: number }) => <div style={{ minHeight: h }} className="rounded-[22px] border border-white/10 bg-[#0d1214]/90" aria-hidden />;

/** Live counts read from the realm. The wording is checked by the end-to-end tests. */
function LiveCounts() {
  const { liveReader, chain } = useApp();
  const q = useData(liveReader ? () => liveReader.stats() : null, [liveReader]);
  const assets = useCountUp(q.data?.assets);
  const events = useCountUp(q.data?.events);
  if (!liveConfigured) return <p className="text-[12.5px] text-ash">This deployment is not connected to a realm yet; sample passports are available.</p>;
  if (q.error || chain.status === "unreachable") return <p className="text-[12.5px] text-ash">Live counts unavailable: the RPC did not respond.</p>;
  if (!q.data) return <p className="text-[12.5px] text-ash">Reading live counts…</p>;
  return (
    <p className="flex items-center gap-2.5 text-[12.5px] text-ash">
      <span className="pulse-ring size-1.5 shrink-0 rounded-full bg-jade" aria-hidden />
      <span>
        Read from <code className="font-mono text-[11.5px] text-bone">{config.chainId}</code> just now: <strong className="font-medium tabular-nums text-bone">{assets}</strong>{" "}
        passports, <strong className="font-medium tabular-nums text-bone">{events}</strong> recorded events.
      </span>
    </p>
  );
}

function PrimaryCta({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      to={to}
      className={cn(
        "group inline-flex h-12 items-center gap-3 rounded-full bg-bone pl-6 pr-2 text-[14px] font-medium text-ink transition-colors hover:bg-white",
        className,
      )}
    >
      {children}
      <span className="grid size-8 place-items-center rounded-full bg-ink text-bone transition-transform duration-500 group-hover:rotate-[-45deg]">
        <ArrowRight className="size-4" />
      </span>
    </Link>
  );
}

function GhostCta({ to, children }: { to: string; children: React.ReactNode }) {
  return (
    <Link to={to} className="group inline-flex h-12 items-center gap-2 rounded-full border border-white/20 px-6 text-[14px] text-bone transition-colors hover:border-white/50 hover:bg-white/[0.04]">
      {children}
      <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </Link>
  );
}

/* ---------------------------------------------------------------- 01 Hero */
function Hero() {
  return (
    <section id="top" className="relative isolate flex min-h-[100svh] flex-col overflow-hidden" data-reveal>
      <Photo
        name="hero"
        priority
        alt="Rain on the bonnet of a modern car, its LED headlight strip glowing in low light"
        sizes="100vw"
        className="absolute inset-0 -z-10"
        imgClassName="hero-zoom"
        position="64% 50%"
      />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(8,11,13,0.55)_0%,rgba(8,11,13,0)_26%,rgba(8,11,13,0.25)_55%,#080b0d_100%)]" />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(8,11,13,0.85)_0%,rgba(8,11,13,0.35)_45%,rgba(8,11,13,0)_75%)]" />

      <div className={cn(WRAP, "mt-auto pb-10 pt-32 sm:pb-12")}>
        <p className="eyebrow reveal flex items-center gap-4" style={delay(150)}>
          <span aria-hidden className="h-px w-10 bg-jade" /> Intelligent equipment history
        </p>
        <h1 className="display mt-6 text-[clamp(3.9rem,11.5vw,11.5rem)] text-bone">
          <Lines lines={["Know what", <><em>moves</em> you.</>]} base={250} step={140} />
        </h1>
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,34rem)_1fr] lg:items-end">
          <p className="reveal max-w-[34rem] text-[16.5px] leading-relaxed text-ash sm:text-[17.5px]" style={delay(600)}>
            Every vehicle has a history. Every repair tells a story. FIXTRACE brings that history into one intelligent, verifiable equipment passport.
          </p>
          <div className="reveal flex flex-wrap gap-3 lg:justify-end" style={delay(750)}>
            <PrimaryCta to="/#platform">Explore FIXTRACE</PrimaryCta>
            <GhostCta to="/verify">Verify equipment</GhostCta>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className={cn(WRAP, "reveal flex flex-wrap items-center justify-between gap-4 py-5")} style={delay(900)}>
          <LiveCounts />
          <a href="#problem" className="hidden items-center gap-2 text-[12px] uppercase tracking-[0.24em] text-stone transition-colors hover:text-bone sm:inline-flex">
            Scroll <ArrowDown className="size-3.5 motion-safe:animate-bounce" />
          </a>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- 02 Problem */
const PROBLEMS = [
  { t: "Incomplete maintenance records", d: "Service books go missing, receipts fade and workshops close. Gaps are the norm, not the exception." },
  { t: "Hidden mechanical problems", d: "A clean exterior says nothing about the brake disc, the emissions system or the warning that was cleared last week." },
  { t: "Unverified repair claims", d: "A stamp or an invoice is easy to produce. Who did the work, and did the owner ever agree?" },
  { t: "Unreliable mileage histories", d: "Odometers and hour meters get replaced or rolled back, and the paper trail rarely shows it." },
  { t: "Little trust when buying used", d: "Buyers pay for uncertainty, honest sellers can't prove their care, and good machines sell for less." },
];

function Problem() {
  return (
    <section id="problem" className="scroll-mt-[72px] py-24 sm:py-32 lg:py-40">
      <div className={cn(WRAP, "grid gap-14 lg:grid-cols-12 lg:gap-10")}>
        <figure className="lg:col-span-5" data-reveal>
          <Photo
            name="problem"
            alt="Close-up of a rusted brake disc and caliper"
            sizes="(min-width: 1024px) 38vw, 100vw"
            className="unveil aspect-[4/5] rounded-[4px]"
            parallax
          />
          <figcaption className="reveal mt-4 flex justify-between gap-4 text-[12px] text-stone" style={delay(300)}>
            <span>Fig. 01</span>
            <span className="text-right">The machine remembers. Paperwork often doesn't.</span>
          </figcaption>
        </figure>

        <div className="lg:col-span-6 lg:col-start-7 lg:pt-10" data-reveal>
          <SectionLabel index="01" className="reveal">
            The problem
          </SectionLabel>
          <h2 className="display mt-7 text-[clamp(2.9rem,6.2vw,6rem)]">
            <Lines lines={["What you don't know", <>can <em>cost</em> you.</>]} base={100} />
          </h2>
          <p className="reveal mt-7 max-w-xl text-[16.5px] leading-relaxed text-ash" style={delay(350)}>
            Used vehicles and machinery change hands every day on the strength of a story. Most of that story can't be checked.
          </p>
          <ol className="mt-12 border-t border-white/10">
            {PROBLEMS.map((p, i) => (
              <li key={p.t} className="reveal grid grid-cols-[3.25rem_1fr] gap-x-4 border-b border-white/10 py-6 sm:grid-cols-[4.5rem_1fr_1.15fr]" style={delay(400 + i * 90)}>
                <span className="font-display text-[2.4rem] leading-none text-white/25">{String(i + 1).padStart(2, "0")}</span>
                <p className="self-center text-[17px] text-bone">{p.t}</p>
                <p className="col-start-2 mt-2 text-[14px] leading-relaxed text-ash sm:col-start-3 sm:mt-0 sm:self-center">{p.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- 03 Approach */
const PASSPORT_PARTS = [
  ["Identification", "Make, model, year and a private VIN commitment"],
  ["Registration", "Owned by a wallet, never by an account"],
  ["Service history", "Every record signed by who did the work"],
  ["Diagnostics", "Trouble codes explained by rules, not guesses"],
  ["Ownership", "Transfers on record, access reset each time"],
  ["Verification", "Readable by anyone, by link or QR code"],
];

function Approach() {
  return (
    <section id="platform" className="relative scroll-mt-[72px] border-y border-white/10 bg-ink-2 pb-24 sm:pb-32 lg:pb-40">
      <div className="grid lg:min-h-[86svh] lg:grid-cols-12" data-reveal>
        <div className="relative order-first aspect-[4/3] lg:order-last lg:col-span-7 lg:aspect-auto">
          <Photo
            name="approach"
            alt="Twin round headlamps set into the curved silver body of a sports car"
            sizes="(min-width: 1024px) 58vw, 100vw"
            className="unveil absolute inset-0"
            position="58% 50%"
            parallax
          />
          <div aria-hidden className="absolute inset-0 bg-[linear-gradient(90deg,#111619_0%,rgba(17,22,25,0)_28%)] max-lg:bg-[linear-gradient(0deg,#111619_0%,rgba(17,22,25,0)_35%)]" />
        </div>
        <div className="flex flex-col justify-end px-5 pb-6 pt-10 sm:px-8 lg:col-span-5 lg:px-12 lg:pb-24">
          <SectionLabel index="02" className="reveal">
            The FIXTRACE approach
          </SectionLabel>
          <h2 className="display mt-7 text-[clamp(2.9rem,5.4vw,5.6rem)]">
            <Lines lines={["A better way", <>to understand</>, <><em>every</em> machine.</>]} base={100} />
          </h2>
          <p className="reveal mt-7 max-w-md text-[16.5px] leading-relaxed text-ash" style={delay(420)}>
            Each machine gets an equipment passport: one public history that the owner and the workshops they trust write to, and that nobody can quietly
            rewrite. Corrections are added, never edited in.
          </p>
        </div>
      </div>

      <div className={cn(WRAP, "mt-16 grid gap-14 lg:mt-24 lg:grid-cols-12 lg:gap-10")}>
        <div className="lg:col-span-6" data-reveal>
          <div className="reveal" style={delay(100)}>
            <Suspense fallback={<PreviewSlot h={620} />}>
              <PassportPreview />
            </Suspense>
          </div>
        </div>
        <div className="lg:col-span-5 lg:col-start-8 lg:pt-4" data-reveal>
          <p className="eyebrow reveal">What a passport holds</p>
          <dl className="mt-6 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-1">
            {PASSPORT_PARTS.map(([t, d], i) => (
              <div key={t} className="reveal grid gap-1 border-t border-white/10 py-4 lg:grid-cols-[9.5rem_1fr] lg:gap-6" style={delay(120 + i * 70)}>
                <dt className="text-[14.5px] text-bone">{t}</dt>
                <dd className="text-[13.5px] leading-relaxed text-ash">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- 04 Proof of maintenance */
const LIFECYCLE = [
  { icon: KeyRound, t: "Registered", d: "The owner's wallet creates the passport. A VIN or serial can be bound privately." },
  { icon: UserCheck, t: "Technician authorised", d: "The owner grants a workshop's wallet permission to write. Only granted wallets can." },
  { icon: Wrench, t: "Signed service record", d: "The technician submits the work, signed with their own wallet." },
  { icon: ClipboardCheck, t: "Owner review", d: "The owner confirms the record, or disputes it with a reason that stays visible." },
  { icon: FileDigit, t: "Evidence fingerprint", d: "Invoices and reports are hashed in the browser. Only the fingerprint is stored." },
  { icon: ScanLine, t: "Verifiable history", d: "The history is public. Anyone with the link or QR code can read and check it." },
];

function Maintenance() {
  return (
    <section id="maintenance" className="scroll-mt-[72px] py-24 sm:py-32 lg:py-40">
      <div className={WRAP}>
        <div className="grid gap-10 lg:grid-cols-12 lg:items-end" data-reveal>
          <div className="lg:col-span-7">
            <SectionLabel index="03" className="reveal">
              Proof of maintenance
            </SectionLabel>
            <h2 className="display mt-7 text-[clamp(2.9rem,6.2vw,6.2rem)]">
              <Lines lines={["Every service.", <>A record that <em>lasts.</em></>]} base={100} />
            </h2>
          </div>
          <p className="reveal text-[16.5px] leading-relaxed text-ash lg:col-span-4 lg:col-start-9" style={delay(350)}>
            A service record on FIXTRACE says who did the work, when, at what reading, and whether the owner agreed. It can be corrected, but never erased.
          </p>
        </div>

        <ol className="relative mt-20 grid gap-0 lg:grid-cols-6" data-reveal>
          <span aria-hidden className="absolute left-[15px] top-0 h-full w-px bg-white/10 lg:left-0 lg:top-[15px] lg:h-px lg:w-full" />
          <span
            aria-hidden
            className="meter-fill absolute left-[15px] top-0 h-full w-px origin-top bg-gradient-to-b from-jade to-emerald/0 max-lg:![transform:none] lg:left-0 lg:top-[15px] lg:h-px lg:w-full lg:bg-gradient-to-r"
            style={{ "--v": 1 } as React.CSSProperties}
          />
          {LIFECYCLE.map((s, i) => (
            <li key={s.t} className="reveal relative pb-10 pl-14 lg:pb-0 lg:pl-0 lg:pr-6" style={delay(150 + i * 120)}>
              <span className="absolute left-0 top-0 grid size-[31px] place-items-center rounded-full border border-white/15 bg-ink text-jade lg:static">
                <s.icon className="size-3.5" />
              </span>
              <p className="font-mono text-[11px] text-stone lg:mt-7">{String(i + 1).padStart(2, "0")}</p>
              <p className="mt-2 text-[17px] leading-snug text-bone">{s.t}</p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ash">{s.d}</p>
            </li>
          ))}
        </ol>

        <div className="mt-24 grid gap-10 lg:grid-cols-12 lg:items-center" data-reveal>
          <Photo
            name="service"
            alt="A technician in work gloves adjusting a jack stand under a lifted car"
            sizes="(min-width: 1024px) 50vw, 100vw"
            className="unveil aspect-[16/11] rounded-[4px] lg:col-span-7"
            position="50% 40%"
            parallax
          />
          <div className="lg:col-span-4 lg:col-start-9">
            <p className="reveal font-display text-[clamp(2rem,3.4vw,3rem)] leading-[1.05] text-bone" style={delay(200)}>
              The technician signs. <em className="text-ash">The owner decides.</em>
            </p>
            <p className="reveal mt-6 text-[15px] leading-relaxed text-ash" style={delay(320)}>
              A record from a workshop is shown as awaiting owner review until the owner confirms or disputes it, so a buyer always knows which entries both
              sides stand behind.
            </p>
            <div className="reveal mt-8" style={delay(420)}>
              <GhostCta to="/app/work">Open the technician queue</GhostCta>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- 05 Diagnostics */
function Diagnostics() {
  return (
    <section id="diagnostics" className="relative scroll-mt-[72px] border-y border-white/10 bg-ink-2 py-24 sm:py-32 lg:py-40">
      <div className={cn(WRAP, "grid gap-16 lg:grid-cols-12")}>
        <div className="lg:col-span-5" data-reveal>
          <SectionLabel index="04" className="reveal">
            Intelligent diagnostics
          </SectionLabel>
          <h2 className="display mt-7 text-[clamp(2.9rem,5.4vw,5.4rem)]">
            <Lines lines={["Understand the", <><em>signals</em> behind</>, "the machine."]} base={100} />
          </h2>
          <p className="reveal mt-7 max-w-lg text-[16.5px] leading-relaxed text-ash" style={delay(400)}>
            Import an OBD-II scan or J1939 codes from heavy equipment and get a plain-language reading: what the code means, what might cause it and what to
            check first. Explanations come from a curated rule library. Unknown and manufacturer-specific codes stay unknown rather than guessed.
          </p>
          <Photo
            name="diagnostics"
            alt="An instrument cluster at night with a red vehicle warning display lit"
            sizes="(min-width: 1024px) 34vw, 100vw"
            className="unveil mt-12 aspect-[16/10] rounded-[4px]"
            position="50% 45%"
          />
          <div className="reveal mt-10 flex flex-wrap gap-3" style={delay(300)}>
            <PrimaryCta to="/app/import">Explore diagnostics</PrimaryCta>
          </div>
        </div>
        <div className="lg:col-span-7 lg:pt-6" data-reveal>
          <div className="reveal lg:sticky lg:top-28" style={delay(200)}>
            <Suspense fallback={<PreviewSlot h={760} />}>
              <DiagnosticPreview />
            </Suspense>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- 06 Equipment */
const EQUIPMENT: { name: MediaName; t: string; d: string; alt: string }[] = [
  { name: "passenger", t: "Passenger vehicles", d: "Vehicle passport · km", alt: "Stitched black leather of a steering wheel rim" },
  { name: "truck", t: "Trucks and fleets", d: "Vehicle passport · km", alt: "Muddy tandem rear wheels beneath a tipper truck body" },
  { name: "generator", t: "Generators", d: "Generator passport · engine hours", alt: "Heavy diesel generator sets with large flywheels in an engine room" },
  { name: "industrial", t: "Industrial equipment", d: "Generator or vehicle passport · engine hours", alt: "An industrial diesel engine with its cooling fan on a display stand" },
  { name: "agri", t: "Agricultural machinery", d: "Vehicle passport · engine hours", alt: "Deep-treaded tractor tyre in a green field, a second tractor behind" },
  { name: "moto", t: "Motorcycles", d: "Vehicle passport · km", alt: "Chrome V-twin engine and air cleaner of a cruiser motorcycle" },
];

function Equipment() {
  return (
    <section id="equipment" className="scroll-mt-[72px] py-24 sm:py-32 lg:py-40">
      <div className={cn(WRAP, "grid gap-8 lg:grid-cols-12 lg:items-end")} data-reveal>
        <div className="lg:col-span-7">
          <SectionLabel index="05" className="reveal">
            Built for every machine
          </SectionLabel>
          <h2 className="display mt-7 text-[clamp(2.9rem,6.2vw,6.2rem)]">
            <Lines lines={["One passport.", <><em>Many</em> possibilities.</>]} base={100} />
          </h2>
        </div>
        <p className="reveal text-[15.5px] leading-relaxed text-ash lg:col-span-4 lg:col-start-9" style={delay(350)}>
          Passports come in two kinds today, vehicle and generator, metered in kilometres or engine hours. That covers most machines that need a service
          history.
        </p>
      </div>

      <ul
        className={cn(
          WRAP,
          "mt-14 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto pb-4 [scrollbar-width:none] sm:grid sm:grid-cols-2 sm:overflow-visible sm:pb-0 lg:grid-cols-3 lg:gap-5 [&::-webkit-scrollbar]:hidden",
        )}
        data-reveal
      >
        {EQUIPMENT.map((e, i) => (
          <li key={e.name} className="reveal w-[78%] shrink-0 snap-start sm:w-auto" style={delay(100 + (i % 3) * 110)}>
            <Link
              to="/app/assets/new"
              aria-label={`${e.t}: register a ${e.d.split(" ·")[0].toLowerCase()}`}
              className="group relative block aspect-[4/5] overflow-hidden rounded-[4px]"
            >
              <Photo
                name={e.name}
                alt={e.alt}
                sizes="(min-width: 1024px) 30vw, (min-width: 640px) 48vw, 78vw"
                className="absolute inset-0"
                imgClassName="transition-transform duration-[1400ms] ease-[cubic-bezier(.16,.84,.24,1)] group-hover:scale-[1.06]"
              />
              <span aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,11,13,0)_45%,rgba(8,11,13,0.92)_100%)]" />
              <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 sm:p-6">
                <span>
                  <span className="font-mono text-[11px] text-jade">0{i + 1}</span>
                  <span className="mt-2 block font-display text-[2rem] leading-none text-bone">{e.t}</span>
                  <span className="mt-2 block text-[12.5px] text-ash">{e.d}</span>
                </span>
                <span className="grid size-10 shrink-0 translate-y-1 place-items-center rounded-full border border-white/25 text-bone opacity-0 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:opacity-100">
                  <ArrowUpRight className="size-4" />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------------------------------------------------------- 07 How it works */
const JOURNEYS = [
  {
    role: "Owner",
    t: "Register and stay in control",
    d: "Register equipment, decide which workshops may write, and approve or dispute every record they add.",
    steps: ["Register with your Adena wallet", "Grant or revoke technicians", "Confirm or dispute records"],
    cta: { to: "/app/assets/new", label: "Register equipment" },
  },
  {
    role: "Technician",
    t: "Sign the work you do",
    d: "Submit service records, diagnostic codes and the fingerprint of supporting evidence, signed with your own wallet.",
    steps: ["See the machines you're authorised on", "Add service and diagnostic records", "Attach an evidence fingerprint"],
    cta: { to: "/app/work", label: "Technician queue" },
  },
  {
    role: "Buyer",
    t: "Check before you pay",
    d: "Scan the QR code or open the link to read the full history, without a wallet or an account.",
    steps: ["Open the passport by QR or link", "See which records the owner confirmed", "Check a document against its fingerprint"],
    cta: { to: "/verify", label: "Verify equipment" },
  },
];

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-[72px] border-t border-white/10 py-24 sm:py-32 lg:py-40">
      <div className={WRAP}>
        <div data-reveal>
          <SectionLabel index="06" className="reveal">
            How it works
          </SectionLabel>
          <h2 className="display mt-7 max-w-5xl text-[clamp(2.9rem,6.2vw,6.2rem)]">
            <Lines lines={["From the first record", <>to <em>verified</em> history.</>]} base={100} />
          </h2>
        </div>
        <ol className="mt-16 grid border-t border-white/10 lg:grid-cols-3" data-reveal>
          {JOURNEYS.map((j, i) => (
            <li
              key={j.role}
              className={cn("reveal flex flex-col border-b border-white/10 py-10 lg:border-b-0 lg:px-10 lg:py-12", i > 0 && "lg:border-l", i === 0 && "lg:pl-0")}
              style={delay(150 + i * 130)}
            >
              <div className="flex items-baseline justify-between">
                <p className="eyebrow !text-jade">{j.role}</p>
                <span className="font-display text-[3.2rem] leading-none text-white/15">{i + 1}</span>
              </div>
              <p className="mt-8 font-display text-[2.1rem] leading-[1.05] text-bone">{j.t}</p>
              <p className="mt-4 text-[14.5px] leading-relaxed text-ash">{j.d}</p>
              <ul className="mt-7 space-y-2.5">
                {j.steps.map((s) => (
                  <li key={s} className="flex gap-3 text-[13.5px] text-bone/85">
                    <span aria-hidden className="mt-[9px] h-px w-3.5 shrink-0 bg-jade" />
                    {s}
                  </li>
                ))}
              </ul>
              <Link to={j.cta.to} className="link-draw mt-9 inline-flex w-fit items-center gap-1.5 pb-0.5 text-[14px] text-bone">
                {j.cta.label} <ArrowRight className="size-4" />
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- 08 Trust layer */
const TRUST = [
  { icon: Link2, t: "A Gno.land realm", d: "The rules live in open, public Gno code on the blockchain. The web app is only a window onto it." },
  { icon: KeyRound, t: "Equipment registration", d: "Each passport is created and owned by a wallet. No account or password to lose." },
  { icon: UserCheck, t: "Technician authorisation", d: "The realm checks on every write that the signer is the owner or a granted technician." },
  { icon: ShieldCheck, t: "Signed attestations", d: "Every record carries the wallet that signed it and the block it was recorded in." },
  { icon: ArrowRight, t: "Ownership history", d: "Transfers need the new owner to accept, and every technician grant ends at transfer." },
  { icon: FileDigit, t: "Evidence integrity", d: "Only SHA-256 fingerprints and salted commitments go on-chain. Personal data never does." },
];

function TrustLayer() {
  const realm = gnowebRealmUrl();
  return (
    <section id="trust" className="scroll-mt-[72px] border-t border-white/10 bg-ink-2 py-24 sm:py-32 lg:py-40">
      <div className={cn(WRAP, "grid gap-16 lg:grid-cols-12")}>
        <div className="lg:col-span-4" data-reveal>
          <Photo
            name="trust"
            alt="A V12 engine with a carbon-fibre intake, seen from above"
            sizes="(min-width: 1024px) 30vw, 100vw"
            className="unveil aspect-[4/5] rounded-[4px] lg:sticky lg:top-28"
            parallax
          />
        </div>
        <div className="lg:col-span-7 lg:col-start-6" data-reveal>
          <SectionLabel index="07" className="reveal">
            The trust layer
          </SectionLabel>
          <h2 className="display mt-7 text-[clamp(2.9rem,6vw,6rem)]">
            <Lines lines={["Trust, built into", <>the <em>record.</em></>]} base={100} />
          </h2>
          <p className="reveal mt-7 max-w-2xl text-[16.5px] leading-relaxed text-ash" style={delay(350)}>
            FIXTRACE keeps passports on Gno.land, a public blockchain. You don't need to understand it to use it: what matters is that records can't be
            rewritten after the fact, and anyone can check who signed them.
          </p>
          <ul className="mt-12 grid border-t border-white/10 sm:grid-cols-2">
            {TRUST.map((t, i) => (
              <li key={t.t} className={cn("reveal flex gap-4 border-b border-white/10 py-6 sm:pr-8", i % 2 === 1 && "sm:border-l sm:pl-8 sm:pr-0")} style={delay(380 + i * 70)}>
                <t.icon className="mt-1 size-4 shrink-0 text-jade" />
                <div>
                  <p className="text-[16px] text-bone">{t.t}</p>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-ash">{t.d}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="reveal mt-10 grid gap-6 rounded-[6px] border border-white/10 bg-ink/60 p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7" style={delay(300)}>
            <div>
              <p className="eyebrow !text-[10px]">For developers and partners</p>
              <p className="mt-3 break-all font-mono text-[12.5px] text-bone">{config.pkgPath || "Realm path not configured for this deployment"}</p>
              <p className="mt-2 text-[12.5px] text-stone">Read the realm, its tests and the architecture notes. Everything is open source.</p>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-[13.5px]">
              {realm && (
                <a href={realm} target="_blank" rel="noreferrer" className="link-draw inline-flex items-center gap-1 text-bone">
                  View realm <ArrowUpRight className="size-3.5" />
                </a>
              )}
              {config.repoUrl && (
                <a href={`${config.repoUrl}/blob/main/docs/architecture.md`} target="_blank" rel="noreferrer" className="link-draw inline-flex items-center gap-1 text-bone">
                  Architecture <ArrowUpRight className="size-3.5" />
                </a>
              )}
              <Link to="/help" className="link-draw text-bone">
                Limits
              </Link>
            </div>
          </div>
          <p className="reveal mt-6 text-[12.5px] leading-relaxed text-stone" style={delay(350)}>
            A passport shows who signed what, when, and whether the owner agreed. It is not proof of legal title, roadworthiness, true mileage, or that the work
            physically happened.
          </p>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- 09 Final CTA */
function FinalCta() {
  return (
    <section id="start" className="relative isolate flex min-h-[92svh] scroll-mt-[72px] items-center overflow-hidden py-28" data-reveal>
      <Photo name="final" alt="Long-exposure light trails of traffic on a motorway at night" sizes="100vw" className="absolute inset-0 -z-10" position="60% 50%" parallax />
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(90%_70%_at_50%_50%,rgba(8,11,13,0.35)_0%,rgba(8,11,13,0.85)_70%,#080b0d_100%)]" />
      <div className={cn(WRAP, "text-center")}>
        <p className="eyebrow reveal" style={delay(100)}>
          Start today
        </p>
        <h2 className="display mx-auto mt-7 max-w-6xl text-[clamp(3rem,7.4vw,7.6rem)]">
          <Lines lines={["The next time you", "buy a machine,", <>know its <em>story.</em></>]} base={150} step={130} />
        </h2>
        <p className="reveal mx-auto mt-8 max-w-xl text-[16.5px] leading-relaxed text-ash" style={delay(600)}>
          Start building a more transparent equipment history with FIXTRACE.
        </p>
        <div className="reveal mt-10 flex flex-wrap justify-center gap-3" style={delay(720)}>
          <PrimaryCta to="/app/assets/new">Create equipment passport</PrimaryCta>
          <GhostCta to="/verify">Verify equipment</GhostCta>
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  const root = useRef<HTMLDivElement>(null);
  const { hash, key } = useLocation();
  useReveal(root);

  // Router navigation to /#section doesn't scroll by itself.
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (el) el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [hash, key]);

  useEffect(() => {
    document.title = "FIXTRACE · Every machine has a story. Make it verifiable.";
  }, []);

  return (
    <div ref={root}>
      <Hero />
      <Problem />
      <Approach />
      <Maintenance />
      <Diagnostics />
      <Equipment />
      <HowItWorks />
      <TrustLayer />
      <FinalCta />
    </div>
  );
}
