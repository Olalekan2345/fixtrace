import { Suspense, type ReactNode } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { Boxes, FileUp, HelpCircle, LayoutDashboard, LogOut, QrCode, Settings as SettingsIcon, Wallet, Wrench } from "lucide-react";
import { shortAddress } from "@fixtrace/shared";
import { Logo } from "@/components/Logo";
import { LoadingState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { useApp } from "@/lib/app";
import { config } from "@/lib/config";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/app", label: "Dashboard", short: "Home", icon: LayoutDashboard, end: true },
  { to: "/app/assets", label: "Assets", short: "Assets", icon: Boxes },
  { to: "/app/work", label: "Technician queue", short: "Queue", icon: Wrench },
  { to: "/app/import", label: "Import diagnostics", short: "Import", icon: FileUp },
  { to: "/verify", label: "Verify a passport", short: "Verify", icon: QrCode },
];

function ModeSwitch() {
  const { mode, setMode, liveAvailable } = useApp();
  return (
    <div className="inline-flex rounded-lg border bg-card p-0.5 text-xs font-medium" role="group" aria-label="Data source">
      <button
        type="button"
        disabled={!liveAvailable}
        onClick={() => setMode("live")}
        aria-pressed={mode === "live"}
        title={liveAvailable ? `Live: ${config.chainId}` : "No realm configured for this deployment"}
        className={cn("rounded-md px-2.5 py-1 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40", mode === "live" && "bg-primary text-white")}
      >
        Live · {config.chainId}
      </button>
      <button
        type="button"
        onClick={() => setMode("sample")}
        aria-pressed={mode === "sample"}
        className={cn("rounded-md px-2.5 py-1 cursor-pointer", mode === "sample" && "bg-accent text-accent-foreground")}
      >
        Sample
      </button>
    </div>
  );
}

export function WalletControl() {
  const { mode, account, connect, disconnect, connecting, adenaDetected, wrongNetwork } = useApp();
  if (mode === "sample") return <span className="hidden text-xs text-muted-foreground sm:inline">Read-only sample</span>;
  if (!account) {
    if (adenaDetected === false)
      return (
        <Button asChild variant="outline" size="sm">
          <a href={config.adenaUrl} target="_blank" rel="noreferrer">
            <Wallet /> Install Adena
          </a>
        </Button>
      );
    return (
      <Button size="sm" onClick={() => void connect()} disabled={connecting || adenaDetected === null}>
        <Wallet /> {connecting ? "Connecting…" : "Connect Adena"}
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-1 rounded-lg border bg-card py-1 pl-2.5 pr-1">
      <span className={cn("size-2 rounded-full", wrongNetwork ? "bg-accent" : "bg-secondary")} aria-hidden />
      <code className="font-mono text-xs" title={`${account.address} on ${account.chainId}`}>
        {shortAddress(account.address, 8, 4)}
      </code>
      <Button variant="ghost" size="icon" className="size-7" onClick={disconnect} aria-label="Forget wallet in this tab" title="Forget wallet in this tab">
        <LogOut className="size-3.5" />
      </Button>
    </div>
  );
}

function Banners() {
  const { mode, liveAvailable, chain, wrongNetwork, account, switchToChain, walletError } = useApp();
  const items: ReactNode[] = [];
  if (mode === "sample")
    items.push(
      <div key="s" className="border-b border-amber-300 bg-accent-soft px-4 py-2 text-sm text-amber-900 sm:px-6">
        <strong>Sample data, not on-chain.</strong> These passports are illustrative and read-only; nothing can be submitted.
        {!liveAvailable && " This deployment has no realm configured, so live mode is unavailable."}
      </div>,
    );
  if (mode === "live" && chain.status === "unreachable")
    items.push(
      <div key="u" className="border-b border-red-200 bg-destructive-soft px-4 py-2 text-sm text-red-800 sm:px-6">
        Cannot reach {config.rpcUrl}. Data shown may be missing until the RPC responds.
      </div>,
    );
  if (mode === "live" && chain.status === "mismatch")
    items.push(
      <div key="m" className="border-b border-red-200 bg-destructive-soft px-4 py-2 text-sm text-red-800 sm:px-6">
        The RPC reports chain “{chain.chainId}”, but this app is configured for “{config.chainId}”.
      </div>,
    );
  if (mode === "live" && wrongNetwork && account)
    items.push(
      <div key="w" className="flex flex-wrap items-center gap-2 border-b border-amber-300 bg-accent-soft px-4 py-2 text-sm text-amber-900 sm:px-6">
        Adena is on “{account.chainId}”. FIXTRACE writes to “{config.chainId}”.
        <Button size="sm" variant="outline" onClick={() => void switchToChain()}>
          Switch network
        </Button>
      </div>,
    );
  if (walletError)
    items.push(
      <div key="e" className="border-b border-red-200 bg-destructive-soft px-4 py-2 text-sm text-red-800 sm:px-6" role="alert">
        {walletError}
      </div>,
    );
  return <>{items}</>;
}

export function AppLayout() {
  return (
    <div className="min-h-screen pb-16 lg:pb-0 lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col bg-gradient-to-b from-sidebar to-[#072220] px-3 py-5 lg:flex">
        <Link to="/" className="mb-7 px-2" aria-label="FIXTRACE home">
          <Logo tagline />
        </Link>
        <nav className="flex flex-col gap-0.5" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive ? "bg-sidebar-accent text-white shadow-[inset_2px_0_0_var(--color-secondary)]" : "text-sidebar-foreground/75 hover:bg-white/5 hover:text-white",
                )
              }
            >
              <Icon className="size-4" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-0.5">
          <NavLink to="/app/settings" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/75 hover:bg-white/5 hover:text-white">
            <SettingsIcon className="size-4" /> Settings
          </NavLink>
          <NavLink to="/help" className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground/75 hover:bg-white/5 hover:text-white">
            <HelpCircle className="size-4" /> Help & limits
          </NavLink>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur-md sm:px-6">
        <Link to="/" className="lg:hidden" aria-label="FIXTRACE home">
          <Logo tone="dark" />
        </Link>
        <div className="hidden sm:block">
          <ModeSwitch />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Link to="/app/settings" className="rounded-md p-2 text-muted-foreground hover:bg-muted lg:hidden" aria-label="Settings">
            <SettingsIcon className="size-4" />
          </Link>
          <WalletControl />
        </div>
      </header>
      <div className="border-b px-4 py-2 sm:hidden">
        <ModeSwitch />
      </div>
      <Banners />
      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <Suspense fallback={<LoadingState />}>
          <Outlet />
        </Suspense>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-card lg:hidden" aria-label="Main (mobile)">
        {NAV.map(({ to, short, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", isActive ? "text-primary" : "text-muted-foreground")}
          >
            <Icon className="size-5" />
            {short}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

export function PublicLayout({ children }: { children?: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <Link to="/" aria-label="FIXTRACE home">
            <Logo tone="dark" />
          </Link>
          <nav className="ml-auto flex items-center gap-1 text-sm">
            <NavLink to="/verify" className={({ isActive }) => cn("rounded-md px-3 py-1.5 hover:bg-muted", isActive && "font-medium text-primary")}>
              Verify
            </NavLink>
            <NavLink to="/help" className={({ isActive }) => cn("hidden rounded-md px-3 py-1.5 hover:bg-muted sm:block", isActive && "font-medium text-primary")}>
              Help
            </NavLink>
            <Button asChild size="sm">
              <Link to="/app">Open app</Link>
            </Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <Suspense fallback={<LoadingState />}>{children ?? <Outlet />}</Suspense>
      </main>
      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        FIXTRACE records who submitted what and when. It does not establish legal title, roadworthiness, true mileage or that work physically occurred.
      </footer>
    </div>
  );
}
