import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-9", className)} aria-hidden="true">
      <defs>
        <linearGradient id="fx-shield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22C55E" />
          <stop offset="1" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <path d="M32 3 56 12v18c0 15-10 26-24 31C18 56 8 45 8 30V12z" fill="url(#fx-shield)" />
      <path d="M32 9 50 16v14c0 12-8 21-18 25-10-4-18-13-18-25V16z" fill="#0F172A" />
      <path
        d="M19 36l3-8c.5-1.4 1.8-2 3-2h14c1.2 0 2.5.6 3 2l3 8v6a1.5 1.5 0 0 1-1.5 1.5H44a1.5 1.5 0 0 1-1.5-1.5v-1.5h-21V42A1.5 1.5 0 0 1 20 43.5h-.5A1.5 1.5 0 0 1 18 42v-5z"
        fill="#fff"
      />
      <circle cx="24" cy="37" r="1.8" fill="#0F172A" />
      <circle cx="40" cy="37" r="1.8" fill="#0F172A" />
      <path d="M23.5 32.5l1.6-4h13.8l1.6 4z" fill="#0F172A" />
      <path
        d="M44.5 44.5l5.2 5.2a2 2 0 0 1-2.8 2.8l-5.2-5.2a5.5 5.5 0 0 1-6.8-7.2l3.1 3.1 2.4-.6.6-2.4-3.1-3.1a5.5 5.5 0 0 1 7.2 6.8z"
        fill="#22C55E"
        stroke="#0F172A"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function Logo({ className, tone = "light", tagline = false }: { className?: string; tone?: "light" | "dark"; tagline?: boolean }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <LogoMark />
      <div className="leading-none">
        <div className="text-[19px] font-extrabold italic tracking-tight">
          <span className={tone === "light" ? "text-white" : "text-dark"}>FIX</span>
          <span className="bg-gradient-to-r from-secondary to-primary bg-clip-text text-transparent">TRACE</span>
        </div>
        {tagline && (
          <div className={cn("mt-1 text-[10.5px] font-medium", tone === "light" ? "text-sidebar-foreground/70" : "text-muted-foreground")}>
            Every machine has a story.
          </div>
        )}
      </div>
    </div>
  );
}
