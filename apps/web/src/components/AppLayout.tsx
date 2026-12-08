import { Suspense, useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  ArrowLeftRight,
  Boxes,
  Cpu,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Radio,
  Settings as SettingsIcon,
  Stethoscope,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { DEMO_ACCOUNTS, shortAddress } from "@fixtrace/shared";
import { Logo } from "@/components/Logo";
import { LoadingState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { config } from "@/lib/config";
import { useFixTrace, type DemoAccountKey } from "@/lib/store";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/assets", label: "Assets", icon: Boxes },
  { to: "/maintenance", label: "Maintenance", icon: Wrench },
  { to: "/diagnostics", label: "Diagnostics", icon: Stethoscope },
  { to: "/gateway", label: "Data Gateway", icon: Radio },
  { to: "/transfers", label: "Transfers", icon: ArrowLeftRight },
  { to: "/team", label: "Team", icon: Users },
  { to: "/settings", label: "Settings", icon: SettingsIcon },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-sidebar-accent text-white shadow-[inset_2px_0_0_var(--color-secondary)]"
                : "text-sidebar-foreground/75 hover:bg-white/5 hover:text-white",
            )
          }
        >
          <Icon className="size-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

function NetworkPill() {
  const { mode, settings } = useFixTrace();
  return mode === "gno" ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary-hover">
      <span className="size-1.5 rounded-full bg-secondary animate-pulse-dot" />
      Gno.land · {settings.gno.chainId}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-amber-800" title="Data is stored in this browser. Switch to Gno.land in Settings.">
      <Cpu className="size-3" /> Demo ledger
    </span>
  );
}

function AccountControl() {
  const { mode, account, connect, disconnect, connecting, adenaDetected, demoAccountKey, setDemoAccount } = useFixTrace();
  if (mode === "demo") {
    return (
      <label className="flex items-center gap-2 text-sm">
        <span className="hidden text-muted-foreground sm:inline">Acting as</span>
        <select
          value={demoAccountKey}
          onChange={(e) => setDemoAccount(e.target.value as DemoAccountKey)}
          className="h-9 rounded-md border bg-card px-2 text-sm font-medium shadow-xs cursor-pointer"
          aria-label="Demo account"
        >
          {(Object.keys(DEMO_ACCOUNTS) as DemoAccountKey[]).map((k) => (
            <option key={k} value={k}>
              {DEMO_ACCOUNTS[k].name} · {DEMO_ACCOUNTS[k].description}
            </option>
          ))}
        </select>
      </label>
    );
  }
  if (!account) {
    return adenaDetected ? (
      <Button onClick={() => void connect()} disabled={connecting}>
        <Wallet /> {connecting ? "Connecting…" : "Connect Adena"}
      </Button>
    ) : (
      <Button asChild variant="outline">
        <a href={config.adenaUrl} target="_blank" rel="noreferrer">
          <Wallet /> Install Adena
        </a>
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-1 rounded-lg border bg-card py-1 pl-3 pr-1 shadow-xs">
      <span className="size-2 rounded-full bg-secondary" />
      <code className="font-mono text-xs" title={account.address}>
        {shortAddress(account.address, 10, 6)}
      </code>
      <Button variant="ghost" size="icon" className="size-7" onClick={disconnect} title="Disconnect">
        <LogOut className="size-3.5" />
      </Button>
    </div>
  );
}

function Banners() {
  const { gnoMisconfigured, mode, adenaDetected } = useFixTrace();
  if (gnoMisconfigured)
    return (
      <div className="border-b border-amber-200 bg-accent-soft px-6 py-2 text-sm text-amber-900">
        Gno.land mode is selected but no realm path is set, so the demo ledger is in use.{" "}
        <Link to="/settings" className="font-medium underline underline-offset-2">
          Configure the realm
        </Link>
      </div>
    );
  if (mode === "gno" && !adenaDetected)
    return (
      <div className="border-b border-amber-200 bg-accent-soft px-6 py-2 text-sm text-amber-900">
        Reading from Gno.land works without a wallet. To register assets or sign records,{" "}
        <a href={config.adenaUrl} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
          install Adena
        </a>
        .
      </div>
    );
  return null;
}

export function AppLayout() {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);

  const sidebar = (
    <div className="flex h-full flex-col bg-gradient-to-b from-sidebar to-[#072220] px-3 py-5">
      <Link to="/" className="mb-7 px-2">
        <Logo tagline />
      </Link>
      <NavItems onNavigate={() => setOpen(false)} />
      <div className="mt-auto space-y-3 px-1">
        <Link
          to="/verify"
          className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-sidebar-foreground hover:bg-white/10"
        >
          <QrCode className="size-4 text-secondary" />
          <span>
            <span className="block font-medium text-white">Public verification</span>
            <span className="text-xs text-sidebar-foreground/60">No wallet needed</span>
          </span>
        </Link>
        <p className="px-2 text-[11px] text-sidebar-foreground/45">Built on Gno.land · v0.1</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:pl-60">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-dark/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 animate-fade-in">{sidebar}</aside>
          <button className="absolute left-[16.5rem] top-4 rounded-md bg-card p-2 cursor-pointer" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="size-4" />
          </button>
        </div>
      )}
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-md sm:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
          <Menu />
        </Button>
        <NetworkPill />
        <div className="ml-auto">
          <AccountControl />
        </div>
      </header>
      <Banners />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
        <Suspense fallback={<LoadingState />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
