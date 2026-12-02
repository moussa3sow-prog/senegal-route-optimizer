import { ClientOnly } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, Check, Clock, Navigation as NavIcon, Play, Route as RouteIcon, Search, Trophy } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";

import { AppShell } from "@/components/AppShell";
import type { EdgeDisplay, LayerKey, MapNav, Selection } from "@/components/map/types";
import { EDGES, ENTITIES, HUBS, ORDER, PERTURBATIONS, VEHICLES, hubById } from "@/data/network";
import { computeRoutes, edgeMetrics, eligibleVehicles, fmtCriterion, fmtDuration, fmtFcfa, fmtKm, type Criterion, type RouteOption } from "@/lib/routing";

import { DetailPanel } from "./DetailPanel";
import { NavigationPanel } from "./NavigationPanel";
import { useNavigation } from "./useNavigation";

const LogisticsMap = lazy(() => import("@/components/map/LogisticsMap"));

const CRITERIA: { id: Criterion; label: string }[] = [
  { id: "cost", label: "Coût" },
  { id: "distance", label: "Distance" },
  { id: "duration", label: "Durée" },
];

const LAYERS: { id: LayerKey; label: string; pin: string }[] = [
  { id: "port", label: "Ports", pin: "port" },
  { id: "entrepot", label: "Entrepôts", pin: "entrepot" },
  { id: "centre", label: "Centres de distribution", pin: "centre" },
  { id: "entreprise", label: "Entreprises", pin: "entreprise" },
  { id: "fournisseur", label: "Fournisseurs", pin: "fournisseur" },
  { id: "distributeur", label: "Distributeurs", pin: "distributeur" },
  { id: "vehicule", label: "Véhicules", pin: "vehicule" },
  { id: "reseau", label: "Réseau routier", pin: "port" },
];

const ROUTE_DOT = ["bg-primary", "bg-route-alt-1", "bg-route-alt-2"];

const cityPath = (route: RouteOption) => route.nodes.map((id) => hubById(id)?.city ?? id);
/** Roads of a route: two routes through the same cities differ only by their roads (motorway or national). */
const roadSummary = (route: RouteOption) => {
  const roads = route.edgeIds.map((id) => EDGES.find((e) => e.id === id)?.road ?? id);
  return roads.filter((r, i) => r !== roads[i - 1]).join(" · ");
};
const valueOf = (route: RouteOption, criterion: Criterion) =>
  criterion === "cost" ? route.cost : criterion === "distance" ? route.km : route.minutes;
const fmtValue = fmtCriterion;

const SEARCH_INDEX: { label: string; hint: string; selection: Selection }[] = [
  ...HUBS.map((h) => ({ label: h.name, hint: h.city, selection: { kind: "hub" as const, id: h.id } })),
  ...ENTITIES.map((e) => ({ label: e.name, hint: e.city, selection: { kind: "entity" as const, id: e.id } })),
  ...VEHICLES.map((v) => ({ label: `${v.id} · ${v.type}`, hint: v.plate, selection: { kind: "vehicle" as const, id: v.id } })),
];

function SectionTitle({ children }: { children: string }) {
  return <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{children}</h2>;
}

export function CartePage() {
  const candidates = useMemo(() => eligibleVehicles(VEHICLES, ORDER.weightT), []);
  const [origin, setOrigin] = useState(ORDER.originId);
  const [destination, setDestination] = useState(ORDER.destinationId);
  const [criterion, setCriterion] = useState<Criterion>("cost");
  const [vehicleId, setVehicleId] = useState(candidates[0]?.id ?? VEHICLES[0]!.id);
  const [active, setActive] = useState<string[]>([]);
  const [picked, setPicked] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [query, setQuery] = useState("");
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    port: true, entrepot: true, centre: true, entreprise: true, fournisseur: true, distributeur: true, vehicule: true, reseau: true,
  });
  const [follow, setFollow] = useState(true);
  const panelRef = useRef<HTMLElement>(null);

  const vehicle = VEHICLES.find((v) => v.id === vehicleId) ?? VEHICLES[0]!;
  const client = ENTITIES.find((e) => e.id === ORDER.clientId);

  const routes = useMemo(
    () => computeRoutes({ origin, destination, criterion, vehicle, active }),
    [origin, destination, criterion, vehicle, active],
  );
  const baseline = useMemo(
    () => computeRoutes({ origin, destination, criterion, vehicle, active: [], k: 1 })[0],
    [origin, destination, criterion, vehicle],
  );
  const best = routes[0];
  const shownIndex = Math.min(picked, Math.max(routes.length - 1, 0));
  const shown = routes[shownIndex];
  const routesKey = routes.map((r) => r.edgeIds.join("-")).join("|");

  useEffect(() => {
    setPicked(0);
  }, [routesKey]);

  const navigation = useNavigation({ destination, criterion, vehicle, active });
  const { nav } = navigation;
  const mapNav = useMemo<MapNav | null>(() => {
    if (!nav) return null;
    const ahead = nav.current ?? navigation.chosen;
    const node = nav.visited[nav.visited.length - 1];
    return {
      nodes: [...nav.visited, ...(ahead?.nodes ?? [])],
      edgeIds: [...nav.legs.map((l) => l.edgeId), ...(ahead?.edgeIds ?? [])],
      doneLegs: nav.legs.length,
      t: nav.phase === "driving" ? nav.t : 0,
      deciding: nav.phase === "decision",
      candidates: navigation.candidates
        .filter((c) => c.total !== null)
        .map((c) => ({ edgeId: c.edgeId, chosen: c.edgeId === navigation.chosen?.edgeId, label: `${hubById(c.to)?.city} par ${c.leg.road} · ${fmtCriterion(c.total ?? 0, criterion)}` })),
      follow,
      label: nav.phase === "decision" ? `${vehicle.id} · calcul en cours` : nav.phase === "arrived" ? `${vehicle.id} · arrivé` : `${vehicle.id} · vers ${hubById(nav.current?.to ?? "")?.city}`,
      viewKey: `${node}:${nav.phase}`,
    };
  }, [nav, navigation.candidates, navigation.chosen, follow, vehicle.id, criterion]);
  const pickCandidate = (edgeId: string) => {
    const candidate = navigation.candidates.find((c) => c.edgeId === edgeId);
    if (candidate) navigation.choose(candidate.edgeId);
  };

  const edgeDisplay = useMemo(() => {
    const out: Record<string, EdgeDisplay> = {};
    for (const edge of EDGES) {
      const m = edgeMetrics(edge, vehicle, active);
      const ends = `${hubById(edge.a)?.city} ⇄ ${hubById(edge.b)?.city}`;
      const note = m.closed ? "Route fermée" : `${fmtKm(m.km)} · ${fmtFcfa(m.cost)} · ${fmtDuration(m.minutes)}`;
      const kinds = m.perturbations.filter((p) => !p.closed).map((p) => p.kind);
      out[edge.id] = {
        closed: m.closed,
        perturbed: m.perturbations.length > 0,
        label: `${ends} · ${edge.road} · ${note}${kinds.length ? ` · ${kinds.join(", ")}` : ""}`,
      };
    }
    return out;
  }, [vehicle, active]);

  const mapRoutes = useMemo(() => routes.map((r) => ({ nodes: r.nodes, edgeIds: r.edgeIds })), [routes]);
  const matches = query.trim().length < 2 ? [] : SEARCH_INDEX.filter((s) => `${s.label} ${s.hint}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6);

  const changed = active.length > 0 && baseline && best && baseline.edgeIds.join() !== best.edgeIds.join();
  const delta = baseline && best ? valueOf(best, criterion) - valueOf(baseline, criterion) : 0;
  const hitPerturbations = baseline ? PERTURBATIONS.filter((p) => active.includes(p.id) && baseline.edgeIds.includes(p.edgeId)) : [];

  const simulationState = !nav ? "Prête au départ" : nav.phase === "arrived" ? "Livraison terminée" : nav.phase === "decision" ? "Calcul au sommet" : nav.paused ? "En pause" : "En livraison";
  const toggle = (id: string) => setActive((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  const selectClass = "mt-1 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm outline-hidden focus-visible:ring-3 focus-visible:ring-ring/40";

  return (
    <AppShell title="Carte logistique" subtitle={`Commande ${ORDER.id} · ${hubById(ORDER.originId)?.name} vers ${hubById(ORDER.destinationId)?.name}`}>
      <main className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <section ref={panelRef} aria-label="Planification de l'itinéraire" className="order-2 min-h-0 w-full flex-1 space-y-6 overflow-y-auto border-border bg-card p-4 sm:p-5 lg:order-1 lg:w-[410px] lg:flex-none lg:border-r">
          <div className="rounded-xl bg-navy p-4 text-navy-foreground">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <p className="truncate font-mono text-sm font-semibold">{ORDER.id}</p>
              <span className="rounded-full bg-navy-raised px-2.5 py-1 text-[11px] font-medium">{simulationState}</span>
            </div>
            <p className="mt-2 text-sm">
              {String(ORDER.weightT).replace(".", ",")} t · {ORDER.product}
            </p>
            <p className="mt-0.5 text-xs text-navy-muted">Client : {client?.name} (fictif)</p>
          </div>

          {nav && (
            <NavigationPanel navigation={navigation} nav={nav} origin={origin} destination={destination} criterion={criterion} vehicleId={vehicle.id} follow={follow} onFollow={setFollow} />
          )}

          {!nav && (<>
          <div className="space-y-3">
            <SectionTitle>Trajet</SectionTitle>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-medium text-muted-foreground">
                Origine
                <select value={origin} onChange={(e) => setOrigin(e.target.value)} className={selectClass}>
                  {HUBS.map((h) => (
                    <option key={h.id} value={h.id}>{h.city} · {h.name}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-muted-foreground">
                Destination
                <select value={destination} onChange={(e) => setDestination(e.target.value)} className={selectClass}>
                  {HUBS.map((h) => (
                    <option key={h.id} value={h.id}>{h.city} · {h.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Critère d'optimisation</p>
              <div role="radiogroup" aria-label="Critère d'optimisation" className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
                {CRITERIA.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={criterion === c.id}
                    onClick={() => setCriterion(c.id)}
                    className={`rounded-md px-2 py-1.5 text-sm font-medium transition-colors ${criterion === c.id ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="block text-xs font-medium text-muted-foreground">
              Véhicule
              <select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className={selectClass}>
                {candidates.map((v, i) => (
                  <option key={v.id} value={v.id}>
                    {v.id} · {v.type} {v.capacityT} t · {v.ratePerKm} FCFA/km{i === 0 ? " · proposé" : ""}
                  </option>
                ))}
                {VEHICLES.filter((v) => !candidates.includes(v)).map((v) => (
                  <option key={v.id} value={v.id} disabled>
                    {v.id} · {v.status !== "Disponible" ? v.status.toLowerCase() : `capacité ${String(v.capacityT).replace(".", ",")} t insuffisante`}
                  </option>
                ))}
              </select>
              <span className="mt-1 block font-normal">Proposé parmi les véhicules disponibles et assez grands, du moins cher au plus cher.</span>
            </label>
          </div>

          <div className="space-y-3">
            <SectionTitle>Itinéraires</SectionTitle>
            {origin === destination && <p className="rounded-lg bg-muted p-3 text-sm">Choisissez une destination différente de l'origine.</p>}
            {origin !== destination && routes.length === 0 && (
              <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning-foreground">Aucun itinéraire accessible avec les routes fermées actuelles.</p>
            )}
            <ol className="space-y-2">
              {routes.map((route, i) => {
                const isShown = i === shownIndex;
                const gap = best ? valueOf(route, criterion) - valueOf(best, criterion) : 0;
                return (
                  <li key={route.edgeIds.join("-")}>
                    <div className={`rounded-xl border transition-colors ${isShown ? "border-primary bg-primary-soft" : "border-border bg-card hover:border-input"}`}>
                      <button type="button" onClick={() => setPicked(i)} aria-pressed={isShown} className="block w-full p-3 text-left">
                        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                          <span className={`size-2.5 rounded-full ${ROUTE_DOT[i] ?? "bg-muted-foreground"}`} />
                          <span className="truncate text-sm font-semibold">Itinéraire {i + 1}</span>
                          {i === 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
                              <Trophy className="size-3" /> Meilleur parcours
                            </span>
                          ) : (
                            <span className="font-mono text-[11px] font-medium text-muted-foreground">+ {fmtValue(gap, criterion)}</span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{cityPath(route).join(" › ")}</p>
                        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground/80">par {roadSummary(route)}</p>
                        <dl className="mt-2.5 grid grid-cols-3 gap-2">
                          {(
                            [
                              ["Coût", fmtFcfa(route.cost), "cost"],
                              ["Distance", fmtKm(route.km), "distance"],
                              ["Durée", fmtDuration(route.minutes), "duration"],
                            ] as const
                          ).map(([label, value, id]) => (
                            <div key={id}>
                              <dt className="text-[11px] text-muted-foreground">{label}</dt>
                              <dd className={`font-mono text-[13px] font-semibold ${criterion === id ? "text-primary" : ""}`}>{value}</dd>
                            </div>
                          ))}
                        </dl>
                      </button>
                      {isShown && (
                        <div className="border-t border-primary/20 p-3">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {route.legs.length} segments · transport {fmtFcfa(route.transport)} + péages {fmtFcfa(route.toll)}
                          </p>
                          <ol className="mt-2 space-y-1.5">
                            {route.legs.map((leg) => (
                              <li key={leg.edgeId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-xs">
                                <span className="min-w-0">
                                  <span className="flex items-center gap-1 font-medium">
                                    <span className="truncate">{hubById(leg.from)?.city}</span>
                                    <ArrowRight className="size-3 shrink-0 text-muted-foreground" />
                                    <span className="truncate">{hubById(leg.to)?.city}</span>
                                  </span>
                                  <span className="text-muted-foreground">
                                    {leg.road} · {fmtKm(leg.km)}
                                    {leg.perturbations.length > 0 && <span className="font-medium text-warning-foreground"> · {leg.perturbations.map((p) => p.kind).join(", ")}</span>}
                                  </span>
                                </span>
                                <span className="font-mono font-medium">{fmtFcfa(leg.cost)}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>

            {best && (
              <div className="rounded-xl border border-border p-3">
                <p className="text-sm font-semibold">Navigation en direct</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  Le camion {vehicle.id} s'arrête à chaque sommet : les calculs s'affichent, vous validez le chemin, puis il roule jusqu'au sommet suivant. Position simulée, sans GPS réel.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelection(null);
                    navigation.start(origin);
                    panelRef.current?.scrollTo({ top: 0 });
                  }}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  <Play className="size-4" /> Démarrer la navigation
                </button>
              </div>
            )}
          </div>
          </>)}

          <div className="space-y-3">
            <SectionTitle>Perturbations du réseau</SectionTitle>
            <ul className="space-y-2">
              {PERTURBATIONS.map((p) => {
                const edge = EDGES.find((e) => e.id === p.edgeId);
                const on = active.includes(p.id);
                return (
                  <li key={p.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border p-3 ${on ? "border-warning bg-warning-soft" : "border-border"}`}>
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {p.kind} · {hubById(edge?.a ?? "")?.city} ⇄ {hubById(edge?.b ?? "")?.city}
                      </p>
                      <p className="text-xs text-muted-foreground">{p.detail}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      aria-label={`${p.kind} ${hubById(edge?.a ?? "")?.city} ${hubById(edge?.b ?? "")?.city}`}
                      onClick={() => toggle(p.id)}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-warning" : "bg-input"}`}
                    >
                      <span className={`absolute top-0.5 size-5 rounded-full bg-card shadow-xs transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
                    </button>
                  </li>
                );
              })}
            </ul>

            {active.length > 0 && baseline && best && (
              <div className="rounded-xl border border-border p-3 text-sm" aria-label="Comparaison avant et après">
                <p className="flex items-center gap-2 font-semibold">
                  {changed ? <AlertTriangle className="size-4 text-warning" /> : <Check className="size-4 text-success" />}
                  {changed ? "Itinéraire recalculé" : "Itinéraire inchangé"}
                </p>
                <dl className="mt-2 space-y-1.5 text-xs">
                  <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] gap-2">
                    <dt className="text-muted-foreground">Avant</dt>
                    <dd className="truncate">{cityPath(baseline).join(" › ")}</dd>
                    <dd className="font-mono font-medium">{fmtValue(valueOf(baseline, criterion), criterion)}</dd>
                  </div>
                  <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] gap-2">
                    <dt className="text-muted-foreground">Après</dt>
                    <dd className="truncate">{cityPath(best).join(" › ")}</dd>
                    <dd className="font-mono font-medium">{fmtValue(valueOf(best, criterion), criterion)}</dd>
                  </div>
                  <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_auto] gap-2">
                    <dt className="text-muted-foreground">Écart</dt>
                    <dd className="truncate text-muted-foreground">
                      {hitPerturbations.length > 0 ? `Touché par : ${hitPerturbations.map((p) => p.kind.toLowerCase()).join(", ")}` : "L'ancien itinéraire n'est pas touché"}
                    </dd>
                    <dd className="font-mono font-semibold text-warning-foreground">{delta >= 0 ? "+ " : "− "}{fmtValue(Math.abs(delta), criterion)}</dd>
                  </div>
                </dl>
              </div>
            )}
          </div>

          <p className="flex gap-2 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
            <RouteIcon className="mt-0.5 size-3.5 shrink-0" />
            <span>
              Le meilleur parcours est calculé par Dijkstra (tas binaire) sur {HUBS.length} sommets et {EDGES.length} liaisons ; les autres itinéraires par l'algorithme de Yen, qui relance Dijkstra. Tracés, distances et durées de base : OpenStreetMap. Tarifs, péages, sites et véhicules sont fictifs.
            </span>
          </p>
        </section>

        <div className="relative isolate order-1 h-[46dvh] shrink-0 lg:order-2 lg:h-auto lg:flex-1">
          <div className="absolute inset-0 z-0">
            <ClientOnly fallback={<MapFallback />}>
              <Suspense fallback={<MapFallback />}>
                <LogisticsMap
                  layers={layers}
                  edges={edgeDisplay}
                  routes={mapRoutes}
                  selectedRoute={shownIndex}
                  origin={origin}
                  destination={destination}
                  selected={selection}
                  onSelect={setSelection}
                  onPickRoute={setPicked}
                  nav={mapNav}
                  onPickCandidate={pickCandidate}
                />
              </Suspense>
            </ClientOnly>
          </div>

          <div className="pointer-events-none absolute left-3 right-3 top-3 z-10 space-y-2 sm:right-[21.5rem]">
            <div className="pointer-events-auto relative w-full max-w-xs">
              <label className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 shadow-panel">
                <Search className="size-4 shrink-0 text-muted-foreground" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Rechercher un site, une entreprise, un camion"
                  aria-label="Rechercher sur la carte"
                  className="min-w-0 flex-1 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground"
                />
              </label>
              {matches.length > 0 && (
                <ul className="absolute inset-x-0 top-full mt-1 overflow-hidden rounded-lg border border-border bg-card shadow-panel">
                  {matches.map((m) => (
                    <li key={`${m.selection.kind}-${m.selection.id}`}>
                      <button type="button" onClick={() => { setSelection(m.selection); setQuery(""); }} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-2 text-left text-sm hover:bg-muted">
                        <span className="truncate">{m.label}</span>
                        <span className="text-xs text-muted-foreground">{m.hint}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="pointer-events-auto flex flex-wrap gap-1.5" role="group" aria-label="Catégories affichées">
              {LAYERS.map((layer) => (
                <button
                  key={layer.id}
                  type="button"
                  aria-pressed={layers[layer.id]}
                  onClick={() => setLayers((l) => ({ ...l, [layer.id]: !l[layer.id] }))}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium shadow-xs transition-colors ${layers[layer.id] ? "border-border bg-card text-foreground" : "border-transparent bg-card/70 text-muted-foreground line-through"}`}
                >
                  {layer.id === "reseau" ? <span className="h-0.5 w-3 rounded-full bg-navy" /> : <span className={`st-pin st-pin--round st-pin--${layer.pin} size-3! border-0! shadow-none!`} />}
                  {layer.label}
                </button>
              ))}
            </div>
          </div>

          {nav && (
            <div className="pointer-events-none absolute bottom-7 left-3 z-10 max-w-[calc(100%-1.5rem)] rounded-xl border border-border bg-card px-4 py-3 shadow-panel">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                <NavIcon className="size-3.5" /> {simulationState}
              </p>
              <p className="mt-1 truncate text-sm font-semibold">
                {nav.phase === "driving" && nav.current
                  ? `${nav.current.leg.road} · ${hubById(nav.current.to)?.city} dans ${fmtKm(nav.current.leg.km * (1 - nav.t))}`
                  : nav.phase === "decision"
                    ? `${hubById(nav.visited[nav.visited.length - 1] ?? "")?.city} : ${navigation.candidates.length} sortie${navigation.candidates.length > 1 ? "s" : ""} comparée${navigation.candidates.length > 1 ? "s" : ""}`
                    : `${hubById(destination)?.name}`}
              </p>
            </div>
          )}
          {!nav && best && (
            <div className="pointer-events-none absolute bottom-7 left-3 z-10 hidden rounded-xl border border-border bg-card px-4 py-3 shadow-panel sm:block">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-success">
                <Trophy className="size-3.5" /> Meilleur parcours
              </p>
              <p className="mt-1 font-mono text-lg font-semibold">{fmtFcfa(best.cost)}</p>
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="size-3" /> {fmtKm(best.km)} · {fmtDuration(best.minutes)} · {best.legs.length} segments
              </p>
            </div>
          )}

          {selection && <DetailPanel selection={selection} onClose={() => setSelection(null)} />}
        </div>
      </main>
    </AppShell>
  );
}

function MapFallback() {
  return <div className="grid h-full w-full place-items-center bg-muted text-sm text-muted-foreground">Chargement de la carte…</div>;
}
