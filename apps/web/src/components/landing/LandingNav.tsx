import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { cn } from "@/lib/utils";

export const SECTIONS = [
  { label: "Platform", hash: "platform" },
  { label: "Equipment", hash: "equipment" },
  { label: "Diagnostics", hash: "diagnostics" },
  { label: "How it works", hash: "how-it-works" },
] as const;

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark className="size-7" />
      <span className="text-[13px] font-semibold tracking-[0.32em] text-bone">FIXTRACE</span>
    </span>
  );
}

function useScrolled(threshold = 24) {
  const [scrolled, setScrolled] = useState(() => typeof window !== "undefined" && window.scrollY > threshold);
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      setScrolled(window.scrollY > threshold);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [threshold]);
  return scrolled;
}

export function LandingNav() {
  const { pathname } = useLocation();
  const scrolled = useScrolled();
  const [open, setOpen] = useState(false);
  const solid = scrolled || pathname !== "/";

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-40 transition-[background-color,border-color,backdrop-filter] duration-500",
        solid ? "border-b border-white/[0.07] bg-ink/80 backdrop-blur-xl" : "border-b border-transparent bg-transparent",
      )}
    >
      <div className="mx-auto flex h-[72px] max-w-[1440px] items-center gap-6 px-5 sm:px-8 lg:px-12">
        <Link to="/" aria-label="FIXTRACE home" className="shrink-0">
          <Wordmark />
        </Link>

        <nav aria-label="Sections" className="mx-auto hidden items-center gap-9 lg:flex">
          {SECTIONS.map((s) => (
            <Link key={s.hash} to={{ pathname: "/", hash: `#${s.hash}` }} className="link-draw pb-0.5 text-[13px] text-bone/75 hover:text-bone">
              {s.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-6 lg:ml-0 lg:flex">
          <Link to="/app" className="link-draw pb-0.5 text-[13px] text-bone/75 hover:text-bone">
            Open app
          </Link>
          <Link
            to="/app/assets/new"
            className="group inline-flex h-10 items-center gap-2 rounded-full bg-bone px-5 text-[13px] font-medium text-ink transition-colors hover:bg-white"
          >
            Get started
            <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen(true)}
          className="ml-auto inline-flex size-10 items-center justify-center rounded-full border border-white/15 text-bone lg:hidden"
          aria-label="Open menu"
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <Menu className="size-[18px]" />
        </button>
        <MobileMenu open={open} onClose={() => setOpen(false)} />
      </div>
    </header>
  );
}

/** Full-screen menu on a native modal <dialog>: inert background, Escape to close, focus kept inside. */
function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      document.documentElement.style.overflow = "hidden";
    } else if (!open && d.open) d.close();
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  const item = "flex items-baseline gap-4 border-b border-white/10 py-4 font-display text-[2.6rem] leading-none text-bone";
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label="Menu"
      className="lp m-0 h-[100dvh] max-h-none w-screen max-w-none bg-ink p-0 text-bone backdrop:bg-ink/70 open:animate-fade-in lg:hidden"
    >
      <div className="flex h-full flex-col px-6 pb-8 pt-5">
        <div className="flex h-[52px] items-center justify-between">
          <Wordmark />
          <button type="button" onClick={onClose} className="inline-flex size-10 items-center justify-center rounded-full border border-white/15" aria-label="Close menu">
            <X className="size-[18px]" />
          </button>
        </div>
        <nav aria-label="Menu sections" className="mt-12 flex flex-col">
          {SECTIONS.map((s, i) => (
            <Link key={s.hash} to={{ pathname: "/", hash: `#${s.hash}` }} onClick={onClose} className={item}>
              <span className="font-mono text-[11px] text-jade">0{i + 1}</span>
              {s.label}
            </Link>
          ))}
          <Link to="/verify" onClick={onClose} className={item}>
            <span className="font-mono text-[11px] text-jade">05</span>
            Verify
          </Link>
        </nav>
        <div className="mt-auto grid gap-3">
          <Link to="/app/assets/new" onClick={onClose} className="inline-flex h-12 items-center justify-center rounded-full bg-bone text-sm font-medium text-ink">
            Get started
          </Link>
          <Link to="/app" onClick={onClose} className="inline-flex h-12 items-center justify-center rounded-full border border-white/20 text-sm text-bone">
            Open app
          </Link>
        </div>
      </div>
    </dialog>
  );
}
