import { ArrowRight, Check, Flag, LocateFixed, Navigation as NavIcon, Pause, Play, RotateCcw, Trophy, X } from "lucide-react";

import { hubById } from "@/data/network";
import { fmtCriterion, fmtDuration, fmtFcfa, fmtKm, type Criterion } from "@/lib/routing";

import { AUTO_DELAY_S, SPEEDS, type Navigation, type NavState } from "./useNavigation";

const CRITERION_NAME: Record<Criterion, string> = { cost: "coût", distance: "distance", duration: "durée" };
const city = (id: string) => hubById(id)?.city ?? id;

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="truncate font-mono text-[13px] font-semibold">{value}</dd>
    </div>
  );
}

export function NavigationPanel(props: {
  navigation: Navigation;
  nav: NavState;
  origin: string;
  destination: string;
  criterion: Criterion;
  vehicleId: string;
  follow: boolean;
  onFollow: (follow: boolean) => void;
}) {
  const { navigation, nav, origin, destination, criterion, vehicleId, follow, onFollow } = props;
  const { candidates, best, chosen, speed, auto } = navigation;
  const node = nav.visited[nav.visited.length - 1] ?? origin;
  const fmt = (value: number) => fmtCriterion(value, criterion);

  const leg = nav.current?.leg;
  const t = nav.phase === "driving" ? nav.t : 0;
  const done = {
    km: nav.legs.reduce((s, l) => s + l.km, 0) + (leg ? leg.km * t : 0),
    cost: nav.legs.reduce((s, l) => s + l.cost, 0) + (leg ? leg.cost * t : 0),
    minutes: nav.legs.reduce((s, l) => s + l.minutes, 0) + (leg ? leg.minutes * t : 0),
  };
  const open = candidates.filter((c) => c.total !== null);
  const runnerUp = open[1];
  const stats = open.reduce((s, c) => ({ e: s.e + c.stats.extractions, r: s.r + c.stats.relaxations }), { e: 0, r: 0 });

  const title =
    nav.phase === "decision" ? `Décision au sommet ${city(node)}` : nav.phase === "driving" ? `En route vers ${city(nav.current?.to ?? "")}` : `Arrivé à ${city(node)}`;

  return (
    <section aria-label="Navigation en direct" className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
            <NavIcon className="size-3.5" /> Navigation en direct
          </p>
          <h2 aria-live="polite" className="mt-1 font-display text-lg font-bold leading-tight tracking-tight">{title}</h2>
        </div>
        <button type="button" onClick={navigation.stop} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted">
          <X className="size-3.5" /> Quitter
        </button>
      </div>

      <ol aria-label="Sommets traversés" className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
        {nav.visited.map((id, i) => (
          <li key={id} className="flex items-center gap-1.5">
            {i > 0 && <ArrowRight className="size-3 text-muted-foreground" />}
            <span className={`rounded-full px-2 py-0.5 font-medium ${i === nav.visited.length - 1 && nav.phase !== "driving" ? "bg-primary text-primary-foreground" : "bg-success-soft text-success"}`}>{city(id)}</span>
          </li>
        ))}
        {nav.phase !== "arrived" && (
          <li className="flex items-center gap-1.5 text-muted-foreground">
            <ArrowRight className="size-3" /> … <Flag className="size-3" /> {city(destination)}
          </li>
        )}
      </ol>

      {nav.phase === "decision" && (
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Pour chaque sortie de {city(node)} : <strong className="text-foreground">segment</strong> + <strong className="text-foreground">reste jusqu'à {city(destination)}</strong> (Dijkstra relancé depuis le voisin, sommets déjà traversés exclus). Critère : {CRITERION_NAME[criterion]}.
          </p>
          {open.length === 0 && <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning-foreground">Aucune sortie possible depuis ce sommet, même en faisant demi-tour.</p>}
          {open.some((c) => c.backtrack) && (
            <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning-foreground">
              Impasse : toutes les sorties vers {city(destination)} sans repasser par un sommet traversé sont fermées. Le camion fait demi-tour : les sommets déjà traversés sont de nouveau autorisés.
            </p>
          )}
          <ul className="space-y-2">
            {candidates.map((c) => {
              const isChosen = chosen?.edgeId === c.edgeId;
              const isBest = best?.edgeId === c.edgeId;
              if (c.total === null || c.remaining === null) {
                return (
                  <li key={c.edgeId} className="rounded-xl border border-dashed border-border p-3 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{city(c.to)}</span> · {c.leg.road} ·{" "}
                    {c.leg.closed ? "route fermée, retirée du graphe" : `aucun chemin vers ${city(destination)} sans repasser par un sommet traversé`}
                  </li>
                );
              }
              return (
                <li key={c.edgeId}>
                  <button
                    type="button"
                    aria-pressed={isChosen}
                    aria-label={`Passer par ${city(c.to)}, total ${fmt(c.total)}`}
                    onClick={() => navigation.choose(c.edgeId)}
                    className={`block w-full rounded-xl border p-3 text-left transition-colors ${isChosen ? "border-primary bg-primary-soft" : "border-border bg-card hover:border-input"}`}
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                      <span className="truncate text-sm font-semibold">
                        {city(node)} → {city(c.to)} <span className="font-normal text-muted-foreground">· {c.leg.road}</span>
                      </span>
                      {isBest ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success">
                          <Trophy className="size-3" /> Choix de Dijkstra
                        </span>
                      ) : (
                        best?.total != null && <span className="font-mono text-[11px] font-medium text-muted-foreground">+ {fmt(c.total - best.total)}</span>
                      )}
                    </div>
                    <dl className="mt-2 grid grid-cols-[1fr_auto_1fr_auto_1fr] items-end gap-1.5">
                      <Stat label="Segment" value={fmt(c.weight)} />
                      <span className="pb-0.5 font-mono text-sm text-muted-foreground">+</span>
                      <Stat label="Reste" value={fmt(c.remaining)} />
                      <span className="pb-0.5 font-mono text-sm text-muted-foreground">=</span>
                      <div className="min-w-0">
                        <dt className="text-[11px] text-muted-foreground">Total</dt>
                        <dd className={`truncate font-mono text-[13px] font-bold ${isBest ? "text-success" : ""}`}>{fmt(c.total)}</dd>
                      </div>
                    </dl>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      {c.nodes.length > 1 ? `Ensuite : ${c.nodes.slice(1).map(city).join(" › ")}` : "Arrivée directe"} · {fmtKm(c.km)} · {fmtDuration(c.minutes)}
                      {c.leg.perturbations.length > 0 && <span className="font-medium text-warning-foreground"> · {c.leg.perturbations.map((p) => p.kind).join(", ")}</span>}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>

          {best && chosen && best.total !== null && chosen.total !== null && (
            <p className="rounded-lg bg-muted p-3 text-xs leading-relaxed">
              {chosen.edgeId !== best.edgeId
                ? `Vous passez par ${city(chosen.to)} : ${fmt(chosen.total - best.total)} de plus que le choix de Dijkstra (${city(best.to)}).`
                : runnerUp?.total != null
                  ? `Dijkstra retient ${city(best.to)} : total le plus faible, ${fmt(runnerUp.total - best.total)} de moins que par ${city(runnerUp.to)}.`
                  : `Une seule sortie mène à ${city(destination)} : ${city(best.to)}.`}{" "}
              <span className="text-muted-foreground">
                Calcul réel : {open.length} exécution{open.length > 1 ? "s" : ""} de Dijkstra, {stats.e} extractions du tas, {stats.r} relaxations.
              </span>
            </p>
          )}

          {chosen && (
            <button type="button" onClick={navigation.go} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              <Play className="size-4" /> Valider et partir vers {city(chosen.to)}
            </button>
          )}
        </div>
      )}

      {nav.phase === "driving" && leg && nav.current && (
        <div className="space-y-3 rounded-xl border border-border p-3">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{leg.road}</p>
              <p className="truncate text-xs text-muted-foreground">
                {city(leg.from)} → {city(leg.to)} · encore {fmtKm(leg.km * (1 - t))}
              </p>
            </div>
            <button type="button" onClick={navigation.togglePause} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              {nav.paused ? <Play className="size-4" /> : <Pause className="size-4" />}
              {nav.paused ? "Reprendre" : "Pause"}
            </button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Progression sur le segment" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(t * 100)}>
            <div className="h-full rounded-full bg-primary" style={{ width: `${t * 100}%` }} />
          </div>
          <dl className="grid grid-cols-3 gap-2">
            <Stat label="Reste à parcourir" value={fmtKm(nav.current.km - leg.km * t)} />
            <Stat label="Temps restant" value={fmtDuration(nav.current.minutes - leg.minutes * t)} />
            <Stat label="Coût restant" value={fmtFcfa(nav.current.cost - leg.cost * t)} />
          </dl>
          <p className="text-[11px] text-muted-foreground">Prochain arrêt : {city(leg.to)}, où le calcul sera refait avec l'état du réseau à ce moment-là.</p>
        </div>
      )}

      {nav.phase === "arrived" && (
        <div className="space-y-3 rounded-xl border border-success bg-success-soft p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-success">
            <Check className="size-4" /> Livraison terminée à {city(node)}
          </p>
          <button type="button" onClick={() => navigation.start(origin)} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-muted">
            <RotateCcw className="size-4" /> Recommencer
          </button>
        </div>
      )}

      <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted p-3" aria-label="Cumul depuis le départ">
        <Stat label="Parcouru" value={fmtKm(done.km)} />
        <Stat label="Temps de route" value={fmtDuration(done.minutes)} />
        <Stat label="Coût cumulé" value={fmtFcfa(done.cost)} />
      </dl>

      {nav.legs.length > 0 && (
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Journal du trajet</p>
          <ol className="mt-2 space-y-1.5">
            {nav.legs.map((l) => (
              <li key={l.edgeId} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-xs">
                <span className="truncate">
                  <span className="font-medium">{city(l.from)} → {city(l.to)}</span>
                  <span className="text-muted-foreground"> · {l.road} · {fmtKm(l.km)}</span>
                </span>
                <span className="font-mono font-medium">{fmtFcfa(l.cost)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="space-y-2.5 border-t border-border pt-4">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
          <p className="text-xs font-medium text-muted-foreground">Vitesse</p>
          <div role="radiogroup" aria-label="Vitesse du camion" className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">
            {SPEEDS.map((s) => (
              <button
                key={s.value}
                type="button"
                role="radio"
                aria-checked={speed === s.value}
                onClick={() => navigation.setSpeed(s.value)}
                className={`rounded-md px-2 py-1.5 text-sm font-medium transition-colors ${speed === s.value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"}`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={auto} onChange={(e) => navigation.setAuto(e.target.checked)} className="size-4 accent-primary" />
          Repartir automatiquement {AUTO_DELAY_S} s après chaque calcul
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={follow} onChange={(e) => onFollow(e.target.checked)} className="size-4 accent-primary" />
          <LocateFixed className="size-3.5 text-muted-foreground" /> La carte suit le camion
        </label>
        <p className="text-[11px] text-muted-foreground">{vehicleId} · position simulée, sans GPS réel.</p>
      </div>
    </section>
  );
}
