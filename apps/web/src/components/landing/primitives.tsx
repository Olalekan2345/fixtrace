import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { MEDIA, mediaSrc, type MediaName } from "@/lib/media";
import { cn } from "@/lib/utils";

/**
 * Scroll reveals for everything inside `root` marked with data-reveal. The "js-reveal" class is added
 * before first paint, so without JavaScript (or before hydration) all content is simply visible.
 */
export function useReveal(root: RefObject<HTMLElement | null>, deps: unknown[] = []) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    el.classList.add("js-reveal");
    const targets = Array.from(el.querySelectorAll<HTMLElement>("[data-reveal]:not(.in-view)"));
    if (typeof IntersectionObserver === "undefined") {
      targets.forEach((t) => t.classList.add("in-view"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("in-view");
            io.unobserve(e.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
    );
    targets.forEach((t) => io.observe(t));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** A delay for staggered children, as a CSS custom property. */
export const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** Headline lines that rise out of a mask, one after another. */
export function Lines({ lines, base = 0, step = 110 }: { lines: ReactNode[]; base?: number; step?: number }) {
  return (
    <>
      {lines.map((l, i) => (
        <span className="line" key={i}>
          <span style={delay(base + i * step)}>{l}</span>
        </span>
      ))}
    </>
  );
}

/**
 * Local, graded photograph with responsive sources. If the file fails to load the frame keeps a quiet
 * gradient instead of a broken-image icon.
 */
export function Photo({
  name,
  alt,
  sizes,
  className,
  imgClassName,
  priority = false,
  position,
  parallax = false,
}: {
  name: MediaName;
  alt: string;
  sizes: string;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
  position?: string;
  parallax?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const { w, h } = MEDIA[name];
  const { src, srcSet } = mediaSrc(name);
  return (
    <div className={cn("relative overflow-hidden bg-[radial-gradient(120%_90%_at_70%_30%,#1b2427_0%,#0b0f11_60%,#080b0d_100%)]", className)}>
      {!failed && (
        <div className={cn("absolute inset-0", parallax && "parallax")}>
          <img
            src={src}
            srcSet={srcSet}
            sizes={sizes}
            alt={alt}
            width={w}
            height={h}
            loading={priority ? "eager" : "lazy"}
            decoding={priority ? "sync" : "async"}
            fetchPriority={priority ? "high" : "auto"}
            onError={() => setFailed(true)}
            className={cn("size-full object-cover", imgClassName)}
            style={position ? { objectPosition: position } : undefined}
          />
        </div>
      )}
      {failed && <span className="sr-only">{alt}</span>}
    </div>
  );
}

/** Counts up to `value` once visible; shows the final number immediately with reduced motion. */
export function useCountUp(value: number | undefined, ms = 1400) {
  const [shown, setShown] = useState<number | undefined>(value);
  const ref = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (value === undefined) return;
    const instant = value === 0 || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const from = ref.current ?? 0;
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = instant ? 1 : Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else ref.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

export function SectionLabel({ index, children, className }: { index: string; children: ReactNode; className?: string }) {
  return (
    <p className={cn("eyebrow flex items-center gap-4", className)}>
      <span className="font-mono text-[11px] tracking-normal text-jade">{index}</span>
      <span aria-hidden className="h-px w-10 bg-white/20" />
      {children}
    </p>
  );
}
