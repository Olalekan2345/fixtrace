import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { config, gnowebRealmUrl } from "@/lib/config";
import { Wordmark } from "./LandingNav";

type Item = { label: string; to?: string; hash?: string; href?: string };

function FooterLink({ item }: { item: Item }) {
  const cls = "link-draw text-[13.5px] text-ash hover:text-bone";
  if (item.href)
    return (
      <a href={item.href} target="_blank" rel="noreferrer" className={`${cls} inline-flex items-center gap-1`}>
        {item.label} <ArrowUpRight className="size-3" />
      </a>
    );
  return (
    <Link to={item.hash ? { pathname: "/", hash: `#${item.hash}` } : item.to!} className={cls}>
      {item.label}
    </Link>
  );
}

export function LandingFooter() {
  const realm = gnowebRealmUrl();
  const repo = config.repoUrl;
  const columns: { title: string; items: Item[] }[] = [
    {
      title: "Product",
      items: [
        { label: "Equipment passports", hash: "platform" },
        { label: "Maintenance records", hash: "maintenance" },
        { label: "Diagnostics", hash: "diagnostics" },
        { label: "Verification", to: "/verify" },
      ],
    },
    {
      title: "Use FIXTRACE",
      items: [
        { label: "Register equipment", to: "/app/assets/new" },
        { label: "Technician queue", to: "/app/work" },
        { label: "Import a diagnostic report", to: "/app/import" },
        { label: "Open the app", to: "/app" },
      ],
    },
    {
      title: "About",
      items: [
        { label: "How it works and its limits", to: "/help" },
        ...(repo ? [{ label: "Documentation", href: `${repo}/tree/main/docs` }, { label: "GitHub", href: repo }] : []),
        ...(realm ? [{ label: "Realm on Gno.land", href: realm }] : []),
        { label: "Photo credits", to: "/credits" },
      ],
    },
  ];

  return (
    <footer className="border-t border-white/10 bg-ink">
      <div className="mx-auto max-w-[1440px] px-5 pb-10 pt-16 sm:px-8 lg:px-12 lg:pt-20">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
          <div className="max-w-sm">
            <Wordmark />
            <p className="mt-6 font-display text-[1.9rem] leading-[1.05] text-bone">Every machine has a story. Make it verifiable.</p>
            <p className="mt-5 text-[13px] leading-relaxed text-stone">
              Records are kept by a Gno.land realm on the <span className="text-ash">{config.chainId}</span> testnet. A passport shows who signed what, when,
              and whether the owner agreed. It does not prove legal title, roadworthiness, true mileage or that work physically happened.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-3">
            {columns.map((c) => (
              <div key={c.title}>
                <p className="eyebrow !text-[10px] !text-stone">{c.title}</p>
                <ul className="mt-5 space-y-3">
                  {c.items.map((i) => (
                    <li key={i.label}>
                      <FooterLink item={i} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-16 flex flex-col gap-3 border-t border-white/10 pt-6 text-[12px] text-stone sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} FIXTRACE. Open source under Apache-2.0.</p>
          <p>
            Built on{" "}
            <a href="https://gno.land" target="_blank" rel="noreferrer" className="link-draw text-ash hover:text-bone">
              Gno.land
            </a>
            . Photography from Wikimedia Commons, see{" "}
            <Link to="/credits" className="link-draw text-ash hover:text-bone">
              credits
            </Link>
            .
          </p>
        </div>
      </div>
    </footer>
  );
}
