import { Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  Building2,
  ClipboardList,
  Factory,
  FlaskConical,
  LayoutDashboard,
  Map as MapIcon,
  PackageCheck,
  PlayCircle,
  Settings,
  Share2,
  Truck,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

const NAV: { label: string; icon: LucideIcon; to?: "/" }[] = [
  { label: "Vue générale", icon: LayoutDashboard },
  { label: "Carte", icon: MapIcon, to: "/" },
  { label: "Entreprises", icon: Building2 },
  { label: "Fournisseurs", icon: Factory },
  { label: "Entrepôts", icon: Warehouse },
  { label: "Commandes", icon: ClipboardList },
  { label: "Flotte", icon: Truck },
  { label: "Livraisons", icon: PackageCheck },
  { label: "Réseau commercial", icon: Share2 },
  { label: "Laboratoire Dijkstra", icon: FlaskConical },
  { label: "Laboratoire Bellman-Ford", icon: FlaskConical },
  { label: "Comparateur", icon: ArrowLeftRight },
  { label: "Scénarios", icon: PlayCircle },
  { label: "Paramètres", icon: Settings },
];

function Logo() {
  return (
    <svg viewBox="0 0 64 64" className="size-9 shrink-0" aria-hidden>
      <rect width="64" height="64" rx="14" className="fill-navy-raised" />
      <path d="M16 44 L28 24 L38 36 L48 18" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="stroke-primary-foreground" />
      <circle cx="16" cy="44" r="5" className="fill-primary-foreground" />
      <circle cx="48" cy="18" r="5" className="fill-warning" />
    </svg>
  );
}

export function AppShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="flex h-dvh bg-background text-foreground">
      <aside className="hidden w-60 shrink-0 flex-col bg-navy text-navy-foreground lg:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <Logo />
          <div className="min-w-0">
            <p className="font-display text-base font-bold tracking-tight">SAMA-TRADE</p>
            <p className="truncate text-[11px] text-navy-muted">Supervision logistique</p>
          </div>
        </div>
        <nav aria-label="Navigation principale" className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
          {NAV.map(({ label, icon: Icon, to }) =>
            to ? (
              <Link
                key={label}
                to={to}
                className="flex items-center gap-3 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground"
              >
                <Icon className="size-4 shrink-0" />
                {label}
              </Link>
            ) : (
              <span
                key={label}
                aria-disabled="true"
                title="Module à venir"
                className="flex cursor-default items-center gap-3 rounded-lg px-3 py-2 text-sm text-navy-muted"
              >
                <Icon className="size-4 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{label}</span>
              </span>
            ),
          )}
        </nav>
        <p className="border-t border-navy-raised px-5 py-4 text-[11px] leading-relaxed text-navy-muted">
          Démonstration académique. Entreprises, véhicules, tarifs et commandes sont fictifs.
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 border-b border-border bg-card px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-bold tracking-tight">{title}</h1>
            <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span className="grid size-9 place-items-center rounded-full bg-navy text-xs font-semibold text-navy-foreground" title="Gestionnaire logistique (démo)">
              GL
            </span>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
